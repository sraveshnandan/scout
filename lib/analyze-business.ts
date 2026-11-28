import type { BusinessProfile } from "@/lib/business-schema";

export type BusinessInput = { name: string; website: string; description: string };

/** The analyzed business as shown in the review step (and stored in the `businesses` table). */
export type BusinessDetails = BusinessInput &
  BusinessProfile & {
    id: string;
    /** True when the site gave too little text and the agent leaned on the user's description. */
    usedDescriptionFallback: boolean;
    pagesCrawled: number;
  };

export const analyzeSteps = [
  "Loading website",
  "Crawling pages",
  "Reading product & pricing",
  "Understanding your audience",
  "Checking competitors",
  "Building customer profile",
];

/** Server-Sent Events emitted by POST /api/business. */
export type AnalyzeEvent =
  | { event: "step"; data: { index: number; label: string; detail?: string; url?: string } }
  | { event: "page_crawled"; data: { url: string; title: string; chars: number; ok: boolean; error?: string } }
  | { event: "done"; data: { business: BusinessDetails } }
  | { event: "error"; data: { message: string; businessId?: string } };

/**
 * Runs the real analysis: POSTs to /api/business and reads the SSE stream.
 * `onEvent` receives every progress event; resolves with the final business.
 */
export async function analyzeBusiness(
  input: BusinessInput,
  { onEvent, signal }: { onEvent?: (e: AnalyzeEvent) => void; signal?: AbortSignal } = {}
): Promise<BusinessDetails> {
  const res = await fetch("/api/business", {
    method: "POST",
    headers: { "content-type": "application/json", accept: "text/event-stream" },
    body: JSON.stringify(input),
    signal,
  });

  if (!res.ok || !res.body) {
    const data = await res.json().catch(() => null);
    throw new Error(data?.error || `Analysis failed (${res.status})`);
  }

  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  let result: BusinessDetails | null = null;

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += value;

    let sep: number;
    while ((sep = buffer.indexOf("\n\n")) !== -1) {
      const raw = buffer.slice(0, sep);
      buffer = buffer.slice(sep + 2);
      const parsed = parseSse(raw);
      if (!parsed) continue;
      onEvent?.(parsed);
      if (parsed.event === "error") throw new Error(parsed.data.message);
      if (parsed.event === "done") result = parsed.data.business;
    }
  }

  if (!result) throw new Error("The analysis ended unexpectedly. Please try again.");
  return result;
}

function parseSse(raw: string): AnalyzeEvent | null {
  let event = "message";
  const data: string[] = [];
  for (const line of raw.split("\n")) {
    if (line.startsWith("event:")) event = line.slice(6).trim();
    else if (line.startsWith("data:")) data.push(line.slice(5).trimStart());
  }
  if (!data.length) return null;
  try {
    return { event, data: JSON.parse(data.join("\n")) } as AnalyzeEvent;
  } catch {
    return null;
  }
}
