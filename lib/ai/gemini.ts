import "server-only";
import OpenAI from "openai";
import type { ChatCompletionFunctionTool } from "openai/resources/chat/completions";
import type { z } from "zod";
import type {
  ChatCompletionContentPart,
  ChatCompletionCreateParamsNonStreaming,
  ChatCompletionMessageParam,
} from "openai/resources/chat/completions";

/**
 * Gemini (Google) via its OpenAI-compatible endpoint. Server-only: the key never reaches the browser.
 *
 * Env:
 *   GEMINI_API_KEY          required
 *   GEMINI_BASE_URL         default https://generativelanguage.googleapis.com/v1beta/openai/
 *   GEMINI_MODEL            default gemini-3.8-flash
 *   GEMINI_TEMPERATURE      default 0.2
 *   GEMINI_VISION           default true (set false to disable image input)
 */

const DEFAULT_BASE_URL = "https://generativelanguage.googleapis.com/v1beta/openai/";
const DEFAULT_MODEL = "gemini-3.1-flash-lite";
const FALLBACK_MODELS = ["gemini-3.1-flash-lite", "gemini-3.8-flash"];

export type GeminiConfig = {
  apiKey: string;
  baseURL: string;
  model: string;
  temperature: number;
};

export function geminiConfig(): GeminiConfig {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error("GEMINI_API_KEY is not set");
  return {
    apiKey,
    baseURL: (process.env.GEMINI_BASE_URL || DEFAULT_BASE_URL).replace(/\/+$/, ""),
    model: process.env.GEMINI_MODEL || DEFAULT_MODEL,
    temperature: Number(process.env.GEMINI_TEMPERATURE ?? "0.2") || 0.2,
  };
}

let client: OpenAI | null = null;

export function gemini() {
  if (!client) {
    const { apiKey, baseURL } = geminiConfig();
    client = new OpenAI({ apiKey, baseURL, timeout: 120_000, maxRetries: 2 });
  }
  return client;
}

export function isGemini(model: string) {
  return /^gemini/i.test(model);
}

/** Pulls the JSON object out of a model reply (tolerates code fences / stray prose). */
export function extractJson(content: string): unknown {
  const cleaned = content.replace(/```(?:json)?/gi, "").trim();
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start === -1 || end <= start) throw new Error("No JSON object found in the reply");
  return JSON.parse(cleaned.slice(start, end + 1));
}

/**
 * One Gemini call that must return JSON matching `schema`. Invalid JSON is retried once with the
 * validation error; a second failure returns null (the caller skips that item).
 * API errors (auth, rate limit, abort) are thrown.
 */
export async function geminiJson<S extends z.ZodType>(
  schema: S,
  system: string,
  user: string,
  { signal, maxTokens = 8_000 }: { signal?: AbortSignal; maxTokens?: number } = {}
): Promise<z.infer<S> | null> {
  const { model: primaryModel, temperature } = geminiConfig();
  const modelsToTry = [primaryModel, ...FALLBACK_MODELS.filter((m) => m !== primaryModel)];
  const messages: ChatCompletionMessageParam[] = [
    { role: "system", content: system },
    { role: "user", content: user },
  ];

  for (const model of modelsToTry) {
    try {
      for (let attempt = 0; attempt < 2; attempt++) {
        const params: ChatCompletionCreateParamsNonStreaming = { model, messages, max_tokens: maxTokens, temperature };
        const res = await gemini().chat.completions.create(params, { signal });
        const message = res.choices[0]?.message;
        const content = message?.content ?? "";

        let error: string;
        try {
          const parsed = schema.safeParse(extractJson(content));
          if (parsed.success) return parsed.data;
          error = zIssues(parsed.error);
        } catch (err) {
          error = (err as Error).message;
        }

        if (attempt === 0) {
          console.warn(`[geminiJson:${model}] invalid JSON, retrying once:`, error);
          if (message) messages.push(message as ChatCompletionMessageParam);
          messages.push({
            role: "user",
            content: `Your reply was not valid JSON for the required shape (${error}). Reply again with ONLY the corrected JSON object.`,
          });
        } else {
          console.warn(`[geminiJson:${model}] invalid JSON twice, skipping:`, error);
        }
      }
      return null;
    } catch (apiErr) {
      if (signal?.aborted) throw apiErr;
      const errMsg = (apiErr as Error)?.message || String(apiErr);
      const isRecoverable = /404|503|NOT_FOUND|UNAVAILABLE|high demand|no longer available/i.test(errMsg);
      if (isRecoverable && model !== modelsToTry[modelsToTry.length - 1]) {
        console.warn(`[geminiJson] Model ${model} returned recoverable error (${errMsg.slice(0, 80)}…), falling back to alternative model…`);
        continue;
      }
      throw apiErr;
    }
  }
  return null;
}

function zIssues(err: z.ZodError) {
  return err.issues
    .slice(0, 5)
    .map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`)
    .join("; ");
}

/* ---------- Vision ---------- */

let visionDisabled = process.env.GEMINI_VISION === "false";

export function visionEnabled() {
  return !visionDisabled;
}

/** True when an API error means "this model doesn't take image input". Disables vision. */
export function handleVisionError(err: unknown) {
  const e = err as { status?: number; message?: string };
  if (e?.status === 400 && /image|vision|multimodal|image_url|content type|unsupported/i.test(e.message ?? "")) {
    console.warn("[gemini] model rejected image input — falling back to page text:", e.message);
    visionDisabled = true;
    return true;
  }
  return false;
}

export function imagePart(image: { image: string; mime: string }): ChatCompletionContentPart {
  return { type: "image_url", image_url: { url: `data:${image.mime};base64,${image.image}` } };
}

/** One JSON answer about a screenshot (+ optional page text). Returns null if the reply is unusable. */
export async function geminiLookJson<S extends z.ZodType>(
  schema: S,
  system: string,
  text: string,
  image: { image: string; mime: string } | null,
  { signal }: { signal?: AbortSignal } = {}
): Promise<z.infer<S> | null> {
  const { model: primaryModel, temperature } = geminiConfig();
  const modelsToTry = [primaryModel, ...FALLBACK_MODELS.filter((m) => m !== primaryModel)];
  const withImage = !!image && visionEnabled();

  for (const model of modelsToTry) {
    const params: ChatCompletionCreateParamsNonStreaming = {
      model,
      max_tokens: 2_000,
      temperature,
      messages: [
        { role: "system", content: system },
        { role: "user", content: withImage ? [{ type: "text", text }, imagePart(image!)] : text },
      ],
    };
    try {
      const res = await gemini().chat.completions.create(params, { signal });
      const parsed = schema.safeParse(extractJson(res.choices[0]?.message?.content ?? ""));
      return parsed.success ? parsed.data : null;
    } catch (err) {
      if (withImage && handleVisionError(err)) return geminiLookJson(schema, system, text, null, { signal });
      const errMsg = (err as Error)?.message || String(err);
      const isRecoverable = /404|503|NOT_FOUND|UNAVAILABLE|high demand|no longer available/i.test(errMsg);
      if (isRecoverable && model !== modelsToTry[modelsToTry.length - 1]) {
        console.warn(`[geminiLookJson] Model ${model} failed (${errMsg.slice(0, 80)}…), retrying with fallback…`);
        continue;
      }
      throw err;
    }
  }
  return null;
}

/* ---------- Official tools ---------- */

/** Gemini has no Kimi-style "official tools" / Formula API. Returns an empty set. */
export type OfficialTools = { tools: ChatCompletionFunctionTool[]; routes: Map<string, string> };

let officialCache: Promise<OfficialTools> | null = null;

export function loadOfficialTools(..._args: unknown[]): Promise<OfficialTools> {
  void _args;
  if (!officialCache) {
    officialCache = Promise.resolve({ tools: [], routes: new Map() });
  }
  return officialCache;
}

export async function callOfficialTool(..._args: unknown[]): Promise<string> {
  void _args;
  throw new Error("Gemini does not support official tools.");
}
