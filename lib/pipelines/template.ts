/**
 * Cold Email Template Rendering Engine
 *
 * Supports dynamic template variables for custom pipeline templates with automatic
 * fallback to the AI 90/10 generated cold email.
 */

export type TemplateVariables = {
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

export function extractTemplateVariables(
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

export function renderTemplateString(template: string, vars: TemplateVariables): string {
  return template.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (match, key: string) => {
    const val = vars[key as keyof TemplateVariables];
    return val !== undefined ? String(val) : match;
  });
}

export type ResolvedEmail = {
  subject: string;
  body: string;
  isCustomTemplate: boolean;
};

export function resolveOutreachEmail(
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
): ResolvedEmail {
  const vars = extractTemplateVariables(lead, business);

  // 1. If user configured custom subject & body template in the pipeline
  if (pipeline?.emailBodyTemplate && pipeline.emailBodyTemplate.trim().length > 0) {
    const rawSubject = pipeline.emailSubjectTemplate?.trim() || "Quick question re: {{reason}}";
    return {
      subject: renderTemplateString(rawSubject, vars),
      body: renderTemplateString(pipeline.emailBodyTemplate, vars),
      isCustomTemplate: true,
    };
  }

  // 2. Fallback to AI-generated cold email from lead drafts
  if (lead.drafts?.coldEmail?.subject && lead.drafts.coldEmail.body) {
    return {
      subject: lead.drafts.coldEmail.subject,
      body: lead.drafts.coldEmail.body,
      isCustomTemplate: false,
    };
  }

  // 3. Fallback default cold email
  return {
    subject: `Quick thoughts on ${vars.reason}`,
    body: `Hi ${vars.first_name},\n\nSaw your discussion regarding ${vars.reason}.\n\nAt ${vars.my_company}, we've been helping teams address similar challenges. If you're open to comparing notes, would love to share a few frameworks that worked well for us.\n\nBest,\n${vars.my_company}`,
    isCustomTemplate: false,
  };
}
