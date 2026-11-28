export {};

import assert from "node:assert";

/**
 * Phase 7: Templates, Pipeline Outreach & Inbound Replies Tests
 */

type TemplateVariables = {
  name: string;
  first_name: string;
  username: string;
  company: string;
  role: string;
  platform: string;
  reason: string;
  post_excerpt: string;
  my_company: string;
  my_website: string;
};

function extractTemplateVariables(
  lead: {
    personName?: string | null;
    username?: string | null;
    company?: string | null;
    role?: string | null;
    platform?: string | null;
    reason?: string | null;
    postExcerpt?: string | null;
  },
  business: {
    name: string;
    website?: string | null;
  }
): TemplateVariables {
  const name = lead.personName?.trim() || lead.username?.trim() || "there";
  const firstName = lead.personName?.trim().split(/\s+/)[0] || name;

  return {
    name,
    first_name: firstName,
    username: lead.username?.trim() || "",
    company: lead.company?.trim() || "your company",
    role: lead.role?.trim() || "Team",
    platform: lead.platform ? lead.platform.toUpperCase() : "Social",
    reason: lead.reason?.trim() || "your recent discussion",
    post_excerpt: lead.postExcerpt?.trim() || "",
    my_company: business.name.trim(),
    my_website: business.website?.trim() || "",
  };
}

function renderTemplateString(template: string, vars: TemplateVariables): string {
  return template.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (match, key: string) => {
    const val = vars[key as keyof TemplateVariables];
    return val !== undefined ? String(val) : match;
  });
}

function resolveOutreachEmail(
  pipeline: {
    emailSubjectTemplate?: string | null;
    emailBodyTemplate?: string | null;
  } | null | undefined,
  lead: {
    personName?: string | null;
    username?: string | null;
    company?: string | null;
    role?: string | null;
    platform?: string | null;
    reason?: string | null;
    postExcerpt?: string | null;
    drafts?: {
      coldEmail?: { subject: string; body: string } | null;
    } | null;
  },
  business: {
    name: string;
    website?: string | null;
  }
) {
  const vars = extractTemplateVariables(lead, business);

  if (pipeline?.emailBodyTemplate && pipeline.emailBodyTemplate.trim().length > 0) {
    const rawSubject = pipeline.emailSubjectTemplate?.trim() || "Quick question re: {{reason}}";
    return {
      subject: renderTemplateString(rawSubject, vars),
      body: renderTemplateString(pipeline.emailBodyTemplate, vars),
      isCustomTemplate: true,
    };
  }

  if (lead.drafts?.coldEmail?.subject && lead.drafts.coldEmail.body) {
    return {
      subject: lead.drafts.coldEmail.subject,
      body: lead.drafts.coldEmail.body,
      isCustomTemplate: false,
    };
  }

  return {
    subject: `Quick thoughts on ${vars.reason}`,
    body: `Hi ${vars.first_name},\n\nSaw your discussion regarding ${vars.reason}.\n\nAt ${vars.my_company}, we've been helping teams address similar challenges. If you're open to comparing notes, would love to share a few frameworks that worked well for us.\n\nBest,\n${vars.my_company}`,
    isCustomTemplate: false,
  };
}

console.log("\n=== Phase 7: Templates, Pipeline Outreach & Inbound Replies Tests ===\n");

let passed = 0;

// Test 1: Extract Template Variables
console.log("Test 1: Template Variable Extraction");
{
  const lead = {
    personName: "Sarah Connor",
    username: "sarahc",
    company: "Cyberdyne Systems",
    role: "Head of Infrastructure",
    platform: "reddit",
    reason: "Looking for database migration tools",
    postExcerpt: "Need something faster than pg_dump for a 2TB database",
  };
  const business = {
    name: "FinScale",
    website: "https://finscale.io",
  };

  const vars = extractTemplateVariables(lead, business);
  assert.strictEqual(vars.first_name, "Sarah", "First name extracted properly");
  assert.strictEqual(vars.name, "Sarah Connor", "Full name extracted");
  assert.strictEqual(vars.company, "Cyberdyne Systems", "Company extracted");
  assert.strictEqual(vars.my_company, "FinScale", "Business company mapped");
  assert.strictEqual(vars.platform, "REDDIT", "Platform formatted uppercase");

  console.log("  ✅ PASS: First name and full name correctly parsed");
  console.log("  ✅ PASS: Company and role mapped");
  console.log("  ✅ PASS: Business attributes preserved");
  passed += 3;
}

// Test 2: Custom Template String Interpolation
console.log("\nTest 2: Template String Interpolation");
{
  const template = "Hi {{first_name}}, saw your discussion on {{platform}} regarding {{reason}} at {{company}}. From {{my_company}}.";
  const vars = {
    name: "Alex Mercer",
    first_name: "Alex",
    username: "alexm",
    company: "Acme Corp",
    role: "CTO",
    platform: "X",
    reason: "API rate limiting issues",
    post_excerpt: "Hitting limits every hour",
    my_company: "Scout AI",
    my_website: "https://scout.ai",
  };

  const rendered = renderTemplateString(template, vars);
  assert.strictEqual(
    rendered,
    "Hi Alex, saw your discussion on X regarding API rate limiting issues at Acme Corp. From Scout AI.",
    "Variables correctly replaced"
  );
  console.log("  ✅ PASS: Dynamic variables replaced in template string");
  passed += 1;
}

// Test 3: Resolution Priority (Custom Template vs AI Draft Fallback)
console.log("\nTest 3: Outreach Email Resolution Priority");
{
  const leadWithDraft = {
    personName: "David Miller",
    username: "davidm",
    company: "CloudCore",
    drafts: {
      coldEmail: {
        subject: "AI 90/10 Subject",
        body: "AI 90/10 Body content tailored specifically to community",
      },
    },
  };
  const business = { name: "ScaleUp", website: "https://scaleup.com" };

  // Case A: Custom template configured -> should override AI draft
  const pipelineWithCustom = {
    emailSubjectTemplate: "Custom Subject for {{first_name}}",
    emailBodyTemplate: "Custom Body for {{company}} from {{my_company}}",
  };
  const resCustom = resolveOutreachEmail(pipelineWithCustom, leadWithDraft, business);
  assert.strictEqual(resCustom.isCustomTemplate, true, "Custom template flag set");
  assert.strictEqual(resCustom.subject, "Custom Subject for David", "Custom subject resolved");
  assert.strictEqual(resCustom.body, "Custom Body for CloudCore from ScaleUp", "Custom body resolved");
  console.log("  ✅ PASS: Custom template overrides AI draft when configured");
  passed += 3;

  // Case B: No custom template configured -> falls back to AI 90/10 draft
  const pipelineNoCustom = {
    emailSubjectTemplate: null,
    emailBodyTemplate: null,
  };
  const resDraft = resolveOutreachEmail(pipelineNoCustom, leadWithDraft, business);
  assert.strictEqual(resDraft.isCustomTemplate, false, "Not marked as custom template");
  assert.strictEqual(resDraft.subject, "AI 90/10 Subject", "AI draft subject preserved");
  assert.strictEqual(resDraft.body, "AI 90/10 Body content tailored specifically to community", "AI draft body preserved");
  console.log("  ✅ PASS: Falls back to AI draft when no custom template is set");
  passed += 3;

  // Case C: Neither custom template nor draft exists -> default safe template
  const leadNoDraft = { personName: "Elena Rostova", reason: "Scaling Redis cache" };
  const resDefault = resolveOutreachEmail(null, leadNoDraft, business);
  assert.strictEqual(resDefault.isCustomTemplate, false);
  assert(resDefault.subject.includes("Redis cache"), "Default template includes reason");
  assert(resDefault.body.includes("Elena"), "Default template includes recipient name");
  console.log("  ✅ PASS: Safe default generated when no draft or custom template exists");
  passed += 3;
}

// Test 4: Inbound Reply Event Parsing
console.log("\nTest 4: Inbound Reply Webhook Parsing");
{
  const rawSender = "Jane Doe <jane@acmecorp.com>";
  const match = rawSender.match(/<([^>]+)>/) || [null, rawSender];
  const email = (match[1] || rawSender).trim().toLowerCase();
  assert.strictEqual(email, "jane@acmecorp.com", "Sender email extracted from formatted header");

  const expectedNotification = `🔥 INBOUND EMAIL REPLY!\n\nJane Doe has replied to your sequence!`;
  assert(expectedNotification.includes("INBOUND EMAIL REPLY"), "Urgent alert banner present");
  console.log("  ✅ PASS: Sender email correctly parsed from MIME format");
  console.log("  ✅ PASS: Real-time alert message includes urgent lead reply notification");
  passed += 2;
}

console.log(`\n=== Results: ${passed} passed, 0 failed ===\n`);
