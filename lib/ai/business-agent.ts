import "server-only";
import type {
  ChatCompletionCreateParamsNonStreaming,
  ChatCompletionFunctionTool,
  ChatCompletionMessageParam,
} from "openai/resources/chat/completions";
import { businessProfileSchema, type BusinessProfile } from "@/lib/business-schema";
import { analyzeSteps, type BusinessInput } from "@/lib/analyze-business";
import type { CrawledPage } from "@/db/schema";
import { callOfficialTool, gemini, geminiConfig, loadOfficialTools } from "@/lib/ai/gemini";
import { fetchPage, isOnSite, type FetchedPage } from "@/lib/ai/crawler";

const MAX_STEPS = 8;
const MAX_PAGES = 6;
/** Below this much readable text we treat the site as JS-only and lean on the user's description. */
const MIN_USEFUL_CHARS = 600;

export type AgentProgress =
  | { type: "step"; index: number; label: string; detail?: string; url?: string }
  | { type: "page_crawled"; url: string; title: string; chars: number; ok: boolean; error?: string };

export type AgentResult = {
  profile: BusinessProfile;
  pages: CrawledPage[];
  usedDescriptionFallback: boolean;
};

const OWN_TOOLS: ChatCompletionFunctionTool[] = [
  {
    type: "function",
    function: {
      name: "fetch_page",
      description:
        "Fetch a page on the business's website. Returns its title, clean readable text (scripts/styles/nav removed, max ~15k chars) and internal links. Counts toward the page budget.",
      parameters: {
        type: "object",
        properties: { url: { type: "string", description: "Absolute URL on the business's own domain" } },
        required: ["url"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "list_links",
      description:
        "List the same-domain links found on a page (URL + anchor text), to decide which pages are worth reading. Does not count toward the page budget if the page was already fetched.",
      parameters: {
        type: "object",
        properties: { url: { type: "string", description: "Absolute URL on the business's own domain" } },
        required: ["url"],
      },
    },
  },
];

const SYSTEM_PROMPT = `You are RadarOps, a research agent that profiles a business from its website so a lead-generation system can later find buyers on X, LinkedIn and Reddit.

How to work:
- You start with the homepage. Pick the pages that matter most — typically pricing, features/product, about, customers/case studies, and a blog index — and read them with fetch_page. Use list_links only when you need more navigation options.
- You may read at most ${MAX_PAGES} pages in total (the homepage counts). Prefer fewer, higher-value pages. Fetch several pages in parallel in one turn when you can.
- Only fetch URLs on the business's own domain.
- If a page fails or the site has very little readable text (JavaScript-only site), use the official "fetch" tool if available, otherwise rely on the user's description. Never invent facts that contradict the site; it is fine to infer audience, pain points and keywords.
- If a web search tool is available, you may use it once to find real competitors.

Writing rules (very important — these fields feed lead search):
- "keywords": 10–25 buying-intent phrases written exactly the way real people post online when they need this product, e.g. "any good alternative to Hubspot?", "how do I find leads on reddit", "looking for a tool to automate cold email". Lowercase, conversational, no marketing slogans, no hashtags.
- "idealCustomerProfile.painPoints": 4–10 first-person or conversational complaints a buyer would actually write, e.g. "spending hours manually searching for leads", "our cold emails keep landing in spam".
- "targetAudience": concrete segments (e.g. "B2B SaaS founders", "e-commerce store owners"), not vague words like "businesses".
- "competitors": real company/product names only. Empty array if unknown.
- "socialLinks": only URLs you actually saw on the site; otherwise null.
- "logoUrl": an absolute image URL seen on the site (logo, og:image or apple-touch-icon), otherwise null.

When you are done researching, reply with ONLY a JSON object (no markdown fences, no commentary) with exactly this shape:
{
  "name": string,
  "website": string,
  "tagline": string,
  "summary": string (2–4 sentences: what they sell, to whom, and why it's different),
  "industry": string,
  "productType": "SaaS" | "ecommerce" | "agency" | "app" | "other",
  "features": string[],
  "pricing": { "model": string (e.g. "subscription", "freemium", "one-time", "usage-based", "custom quote", "unknown"), "plans": [{ "name": string, "price": string (e.g. "$29/mo", "Free", "Custom") }] },
  "targetAudience": string[],
  "idealCustomerProfile": { "roles": string[], "companySize": string, "industries": string[], "painPoints": string[] },
  "keywords": string[],
  "competitors": string[],
  "socialLinks": { "x": string | null, "linkedin": string | null, "instagram": string | null },
  "logoUrl": string | null
}`;

function pageForModel(page: FetchedPage) {
  return JSON.stringify({
    url: page.url,
    title: page.title,
    text: page.text,
    internalLinks: page.links.slice(0, 60).map((l) => (l.text ? `${l.url} — ${l.text}` : l.url)),
    socialLinksSeen: page.socials,
    iconUrl: page.iconUrl,
  });
}

/** Pulls the JSON object out of a model reply (tolerates code fences / stray prose). */
function extractJson(content: string): unknown {
  const cleaned = content.replace(/```(?:json)?/gi, "").trim();
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start === -1 || end <= start) throw new Error("No JSON object found in the reply");
  return JSON.parse(cleaned.slice(start, end + 1));
}

function parseProfile(content: string) {
  try {
    const result = businessProfileSchema.safeParse(extractJson(content));
    if (result.success) return { ok: true as const, profile: result.data };
    return {
      ok: false as const,
      error: result.error.issues.map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`).join("; "),
    };
  } catch (err) {
    return { ok: false as const, error: (err as Error).message };
  }
}

export async function runBusinessAgent(
  input: BusinessInput,
  { signal, onProgress }: { signal?: AbortSignal; onProgress?: (p: AgentProgress) => void }
): Promise<AgentResult> {
  const { model, temperature } = geminiConfig();
  const siteHost = new URL(input.website).hostname;
  const pages = new Map<string, FetchedPage>();
  const crawled: CrawledPage[] = [];
  let pagesRead = 0;

  // Progress only ever moves forward, so the UI checklist never jumps back.
  let stepIndex = -1;
  const step = (index: number, detail?: string, url?: string) => {
    if (index < stepIndex) index = stepIndex;
    stepIndex = index;
    onProgress?.({ type: "step", index, label: analyzeSteps[index], detail, url });
  };

  const key = (url: string) => url.replace(/#.*$/, "").replace(/\/$/, "");

  async function readPage(url: string): Promise<FetchedPage> {
    const cached = pages.get(key(url));
    if (cached) return cached;
    if (pagesRead >= MAX_PAGES) throw new Error(`Page budget of ${MAX_PAGES} reached — write the final JSON now.`);
    if (!isOnSite(url, siteHost)) throw new Error(`Only pages on ${siteHost} can be fetched.`);
    pagesRead++;

    const path = new URL(url).pathname;
    const crawlStep = pagesRead === 1 ? 0 : /pric|plan|feature|product|solution/i.test(path) || pagesRead >= 3 ? 2 : 1;
    step(crawlStep, `Reading ${path === "/" ? "homepage" : path}`, url);

    try {
      const page = await fetchPage(url, signal);
      pages.set(key(url), page);
      pages.set(key(page.url), page);
      crawled.push({ url: page.url, title: page.title, text: page.text });
      onProgress?.({ type: "page_crawled", url: page.url, title: page.title, chars: page.text.length, ok: true });
      if (pagesRead === 1) step(1, "Choosing which pages to read");
      return page;
    } catch (err) {
      const message = (err as Error).message;
      onProgress?.({ type: "page_crawled", url, title: "", chars: 0, ok: false, error: message });
      throw err;
    }
  }

  /* 1. Homepage — fetched up front so we can detect blocked / JS-only sites early. */
  step(0, "Loading website", input.website);
  let homeNote: string;
  let home: FetchedPage | null = null;
  try {
    home = await readPage(input.website);
    homeNote =
      home.text.length < MIN_USEFUL_CHARS
        ? `The homepage has very little readable text (${home.text.length} chars) — it is probably rendered with JavaScript. Try other pages or the official fetch tool, and rely on the user's description where the site is silent.\n\n${pageForModel(home)}`
        : `Homepage:\n${pageForModel(home)}`;
  } catch (err) {
    if (signal?.aborted) throw err;
    homeNote = `The homepage could not be fetched (${(err as Error).message}). Try one or two other pages or the official fetch tool; if those fail too, build the profile from the user's description.`;
  }

  const userPrompt = [
    `Business name: ${input.name}`,
    `Website: ${input.website}`,
    `User's description: ${input.description || "(none provided)"}`,
    "",
    homeNote,
  ].join("\n");

  /* 2. Agent loop */
  const official = await loadOfficialTools(OWN_TOOLS.map((t) => t.function.name));
  const tools = [...OWN_TOOLS, ...official.tools];
  const messages: ChatCompletionMessageParam[] = [
    { role: "system", content: SYSTEM_PROMPT },
    { role: "user", content: userPrompt },
  ];

  const complete = async (toolChoice: "auto" | "none") => {
    const params: ChatCompletionCreateParamsNonStreaming = {
      model,
      messages,
      tools,
      tool_choice: toolChoice,
      max_tokens: 16_000,
      temperature,
    };
    const res = await gemini().chat.completions.create(params, { signal });
    const message = res.choices[0]?.message;
    if (!message) throw new Error("Gemini returned an empty response");
    return message;
  };

  let finalContent: string | null = null;

  for (let turn = 0; turn < MAX_STEPS && finalContent == null; turn++) {
    const lastTurn = turn === MAX_STEPS - 1 || pagesRead >= MAX_PAGES;
    if (lastTurn) {
      step(3, "Understanding your audience");
      messages.push({ role: "user", content: "Research is complete. Reply now with ONLY the final JSON object." });
    }
    const message = await complete(lastTurn ? "none" : "auto");

    const calls = (message.tool_calls ?? []).filter((c) => c.type === "function");
    if (!calls.length || lastTurn) {
      // Drop any stray tool calls on the final turn so a JSON retry isn't rejected for missing tool results.
      messages.push({ ...message, tool_calls: undefined } as ChatCompletionMessageParam);
      finalContent = message.content ?? "";
      break;
    }

    // Keep the whole assistant message (incl. Kimi's reasoning_content) — K3 requires it on follow-up turns.
    messages.push(message as ChatCompletionMessageParam);

    const results = await Promise.all(
      calls.map(async (call) => {
        const name = call.function.name;
        let content: string;
        try {
          const args = JSON.parse(call.function.arguments || "{}") as { url?: string };
          if (name === "fetch_page") {
            content = pageForModel(await readPage(String(args.url)));
          } else if (name === "list_links") {
            const page = await readPage(String(args.url));
            content = JSON.stringify(page.links);
          } else if (official.routes.has(name)) {
            const uri = official.routes.get(name)!;
            const isFetch = /\/fetch:/.test(uri);
            if (isFetch) {
              if (pagesRead >= MAX_PAGES) throw new Error(`Page budget of ${MAX_PAGES} reached — write the final JSON now.`);
              if (args.url && !isOnSite(args.url, siteHost)) throw new Error(`Only pages on ${siteHost} can be fetched.`);
              pagesRead++;
              step(2, `Reading ${args.url ?? "page"} (rendered)`, args.url);
            } else {
              step(4, "Checking competitors");
            }
            content = (await callOfficialTool(uri, name, call.function.arguments, signal)).slice(0, 20_000);
            if (isFetch) {
              const url = args.url ?? input.website;
              crawled.push({ url, title: "", text: content.slice(0, 15_000) });
              onProgress?.({ type: "page_crawled", url, title: "", chars: content.length, ok: true });
            }
          } else {
            throw new Error(`Unknown tool ${name}`);
          }
        } catch (err) {
          if (signal?.aborted) throw err;
          content = JSON.stringify({ error: (err as Error).message });
        }
        return { role: "tool" as const, tool_call_id: call.id, content };
      })
    );
    messages.push(...results);
  }

  if (finalContent == null) throw new Error("The agent did not finish within its step limit.");

  /* 3. Validate — retry once on invalid JSON */
  step(4, "Checking competitors");
  step(5, "Building customer profile");
  let parsed = parseProfile(finalContent);
  if (!parsed.ok) {
    messages.push({
      role: "user",
      content: `Your reply was not valid JSON for the required schema (${parsed.error}). Reply again with ONLY the corrected JSON object.`,
    });
    const retry = await complete("none");
    messages.push(retry as ChatCompletionMessageParam);
    parsed = parseProfile(retry.content ?? "");
    if (!parsed.ok) throw new Error(`The AI returned invalid data twice (${parsed.error}).`);
  }

  const totalText = crawled.reduce((n, p) => n + p.text.length, 0);
  const usedDescriptionFallback = totalText < MIN_USEFUL_CHARS;
  if (usedDescriptionFallback && !input.description) {
    throw new Error(
      "We couldn't read enough from this website (it may block bots or need JavaScript). Add a short description and try again."
    );
  }

  // Fill gaps from what we actually saw on the site, and keep the user's own name/URL.
  const seenSocials = [...pages.values()].map((p) => p.socials);
  const profile = parsed.profile;
  profile.name = input.name;
  profile.website = input.website;
  profile.socialLinks = {
    x: profile.socialLinks.x ?? seenSocials.find((s) => s.x)?.x ?? null,
    linkedin: profile.socialLinks.linkedin ?? seenSocials.find((s) => s.linkedin)?.linkedin ?? null,
    instagram: profile.socialLinks.instagram ?? seenSocials.find((s) => s.instagram)?.instagram ?? null,
  };
  profile.logoUrl ??= home?.iconUrl ?? null;

  return { profile, pages: crawled, usedDescriptionFallback };
}
