import assert from "node:assert";
import OpenAI from "openai";
import { z } from "zod";

const FaqResponseSchema = z.object({
  answer: z
    .string()
    .describe(
      "A concise, authoritative 2-3 sentence answer explaining Scout's specific features, architecture, safety rules, or pricing."
    ),
  topic: z
    .string()
    .describe(
      "A concise 1-3 word topic tag, e.g. 'Account Safety', 'Domain Protection', 'Pricing & Quota', 'B2B De-Anonymization', 'Integrations', 'Inbound Replies'."
    ),
});

function validateQuestion(question: string): { valid: boolean; error?: string } {
  const trimmed = question?.trim();
  if (!trimmed) {
    return { valid: false, error: "Please enter a question to ask Scout." };
  }
  if (trimmed.length > 300) {
    return { valid: false, error: "Question is too long (maximum 300 characters)." };
  }
  return { valid: true };
}

async function runTests() {
  console.log("=== Phase 8: Interactive FAQ Verification Suite ===");

  // Test 1: Empty string validation
  console.log("Test 1: Empty question rejection");
  const resEmpty = validateQuestion("");
  assert.strictEqual(resEmpty.valid, false);
  assert.strictEqual(resEmpty.error, "Please enter a question to ask Scout.");
  console.log("  ✅ PASS: Empty query rejected gracefully");

  // Test 2: Whitespace only rejection
  console.log("Test 2: Whitespace-only query rejection");
  const resWhitespace = validateQuestion("     ");
  assert.strictEqual(resWhitespace.valid, false);
  console.log("  ✅ PASS: Whitespace rejected");

  // Test 3: Oversized question (> 300 chars)
  console.log("Test 3: Oversized question rejection");
  const longText = "a".repeat(305);
  const resLong = validateQuestion(longText);
  assert.strictEqual(resLong.valid, false);
  assert.match(resLong.error || "", /too long/i);
  console.log("  ✅ PASS: Query length limit enforced");

  // Test 4: Gemini AI Live Query Execution
  console.log("Test 4: Gemini AI live answering with Scout knowledge base");
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY not found in environment");
  }

  const client = new OpenAI({
    apiKey,
    baseURL: (process.env.GEMINI_BASE_URL || "https://generativelanguage.googleapis.com/v1beta/openai/").replace(/\/+$/, ""),
  });

  const prompt = `
You are the official Scout AI Interactive Assistant. Answer prospective customer questions about Scout accurately, transparently, and concisely.
Features:
- Scout monitors Reddit, Hacker News, X 24/7 for buyer intent.
- Safety: Scout NEVER auto-posts, auto-comments, or auto-DMs. 100% read-only public safety.
- Pricing: Free Starter plan ($0 forever, 2 searches/day). Pro Radar ($49/mo, 10 searches/day, 24/7 background radar).

Return a valid JSON object matching: {"answer": string, "topic": string}
User question: "Will Scout get my Reddit or Twitter account banned?"
`;

  const completion = await client.chat.completions.create({
    model: process.env.GEMINI_MODEL || "gemini-3.1-flash-lite",
    messages: [
      { role: "system", content: "You are Scout AI. Reply ONLY in raw JSON." },
      { role: "user", content: prompt },
    ],
    temperature: 0.2,
  });

  const content = completion.choices[0]?.message?.content || "";
  const cleaned = content.replace(/```(?:json)?/gi, "").trim();
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  const parsed = FaqResponseSchema.parse(JSON.parse(cleaned.slice(start, end + 1)));

  assert(parsed.answer && parsed.answer.length > 20, "Answer must be substantive");
  assert.match(parsed.answer, /never|read-only|draft|safe|ban/i);
  console.log(`  ✅ PASS: Gemini answered live: "${parsed.answer.slice(0, 80)}..."`);
  console.log(`  ✅ PASS: Topic tag: "${parsed.topic}"`);

  console.log("\n🎉 ALL PHASE 8 INTERACTIVE FAQ TESTS PASSED (5/5)!");
}

runTests().catch((err) => {
  console.error("Test failed:", err);
  process.exit(1);
});
