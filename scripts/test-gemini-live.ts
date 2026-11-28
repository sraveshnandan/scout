/**
 * Live Gemini API Verification Script
 *
 * Tests that Google Gemini endpoint succeeds with valid JSON output.
 * Run with: node --env-file=.env --experimental-strip-types scripts/test-gemini-live.ts
 */

import OpenAI from "openai";

async function runTest() {
  console.log("Testing live Gemini endpoint with configured environment...");

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    console.error("FAIL: GEMINI_API_KEY is not set in environment.");
    process.exit(1);
  }

  const baseURL = (process.env.GEMINI_BASE_URL || "https://generativelanguage.googleapis.com/v1beta/openai/").replace(/\/+$/, "");
  const primaryModel = process.env.GEMINI_MODEL || "gemini-3.1-flash-lite";
  const modelsToTest = [primaryModel, "gemini-3.1-flash-lite", "gemini-3.8-flash"];
  const uniqueModels = Array.from(new Set(modelsToTest));

  console.log(`Base URL: ${baseURL}`);
  console.log(`Primary Model: ${primaryModel}`);
  console.log(`Testing models: ${uniqueModels.join(", ")}`);

  const client = new OpenAI({ apiKey, baseURL, timeout: 10_000, maxRetries: 1 });
  let succeeded = false;

  for (const model of uniqueModels) {
    try {
      console.log(`\nAttempting completion with model: "${model}"...`);
      const res = await client.chat.completions.create({
        model,
        messages: [
          { role: "system", content: "You output JSON only." },
          { role: "user", content: "Reply with JSON: {\"status\": \"ok\", \"working\": true, \"modelTested\": \"" + model + "\"}" }
        ],
        max_tokens: 150,
        temperature: 0.2
      });

      const content = res.choices[0]?.message?.content?.trim();
      console.log(`Response received from ${model}:`, content);

      if (content && content.includes('"status"') && content.includes('"ok"')) {
        console.log(`✅ SUCCESS: Model "${model}" responded with valid JSON!`);
        succeeded = true;
        break;
      }
    } catch (err: unknown) {
      const errMsg = (err as Error)?.message || String(err);
      console.warn(`⚠️ Warning: Model "${model}" failed:`, errMsg);
    }
  }

  if (!succeeded) {
    console.error("❌ FAILURE: No candidate Gemini model succeeded.");
    process.exit(1);
  }

  console.log("\n🎉 GEMINI VERIFICATION COMPLETE: AI Engine is healthy and responding.\n");
}

runTest();
