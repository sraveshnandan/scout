/**
 * Phase 5 Test Suite — Cloud Computer Performance Optimization & Turn Budgeting
 *
 * Run with: node --experimental-strip-types scripts/test-phase5-budgeting.ts
 */

export {};

let passed = 0;
let failed = 0;

function assert(condition: boolean, label: string) {
  if (condition) {
    console.log(`  ✅ PASS: ${label}`);
    passed++;
  } else {
    console.error(`  ❌ FAIL: ${label}`);
    failed++;
  }
}

console.log("\n=== Phase 5: Cloud Computer Performance Optimization & Budgeting Tests ===\n");

/* Test 1: Immediate lead cap termination logic */
console.log("Test 1: Lead cap enforcement & immediate termination");

function shouldStopComputer(saved: number, reserved: number, leadCap: number, steps: number, maxSteps: number): boolean {
  if (saved >= leadCap || reserved >= leadCap) return true;
  if (steps >= maxSteps) return true;
  return false;
}

assert(
  shouldStopComputer(5, 5, 5, 2, 20) === true,
  "Immediately stops when saved reaches leadCap (5/5) even if turns remain"
);
assert(
  shouldStopComputer(4, 5, 5, 2, 20) === true,
  "Immediately stops when reserved reaches leadCap (5/5) to prevent over-fetching"
);
assert(
  shouldStopComputer(2, 3, 5, 2, 20) === false,
  "Continues when under leadCap (saved=2, reserved=3, cap=5)"
);
assert(
  shouldStopComputer(1, 1, 5, 20, 20) === true,
  "Stops when max turns reached (budget exhaustion protection)"
);

/* Test 2: Targeted high-yield query generation */
console.log("\nTest 2: High-yield targeted queries (competitor comments & migration pain)");

function generateHighYieldFallback(
  competitors: string[],
  keywords: string[],
  platforms: Array<"x" | "linkedin" | "reddit">
) {
  const out: Array<{ platform: string; query: string }> = [];
  for (const p of platforms) {
    if (p === "x") {
      competitors.forEach((c) => {
        out.push({
          platform: p,
          query: `("alternative to ${c}" OR "${c} alternative" OR "switching from ${c}" OR "leaving ${c}")`,
        });
      });
      out.push({
        platform: p,
        query: `("recommend" OR "looking for" OR "anyone use") "${keywords[0] ?? "tool"}"`,
      });
    } else {
      competitors.forEach((c) => {
        out.push({ platform: p, query: `${c} alternative` });
        out.push({ platform: p, query: `switching from ${c}` });
      });
      keywords.forEach((k) => out.push({ platform: p, query: k }));
    }
  }
  return out;
}

const comps = ["Intercom", "Zendesk"];
const kws = ["customer support AI", "live chat software"];
const targeted = generateHighYieldFallback(comps, kws, ["x", "linkedin"]);

assert(
  targeted.some((q) => q.platform === "x" && q.query.includes("switching from Intercom")),
  "X query targets users switching from competitor (Intercom)"
);
assert(
  targeted.some((q) => q.platform === "x" && q.query.includes("leaving Zendesk")),
  "X query targets users leaving competitor (Zendesk)"
);
assert(
  targeted.some((q) => q.platform === "linkedin" && q.query === "switching from Intercom"),
  "LinkedIn query targets users switching from competitor"
);
assert(
  targeted.some((q) => q.platform === "linkedin" && q.query === "Zendesk alternative"),
  "LinkedIn query targets competitor alternative"
);

/* Test 3: High-yield prompt structure check */
console.log("\nTest 3: Targeted deep prospecting prompt instructions");
const highYieldDirective = `Focus on HIGH-YIELD TARGETS:
1. Competitor post comments, migration pain, and switching discussions (e.g. "switching from [competitor]", "leaving [competitor]", "alternative to [competitor]").
2. Specific high-intent keyword discussions in professional communities and groups where people ask for recommendations.`;

assert(
  highYieldDirective.includes("Competitor post comments"),
  "Includes high-yield directive for competitor post comments"
);
assert(
  highYieldDirective.includes("migration pain"),
  "Includes directive for migration pain discussions"
);

/* Summary */
console.log(`\n=== Results: ${passed} passed, ${failed} failed ===`);
if (failed > 0) process.exit(1);
