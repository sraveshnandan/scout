"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  Briefcase,
  Building2,
  Check,
  CircleDollarSign,
  ExternalLink,
  Factory,
  FileText,
  Globe,
  Hash,
  Info,
  Instagram,
  Linkedin,
  Plus,
  Share2,
  Sparkles,
  Swords,
  Target,
  TriangleAlert,
  Twitter,
  UserCheck,
  Users,
  type LucideIcon,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { discardBusinessAction, selectBusinessAction } from "@/app/actions/business";
import { analyzeBusiness, analyzeSteps, type BusinessDetails, type BusinessInput } from "@/lib/analyze-business";
import { cn } from "@/lib/utils";

type Step = "form" | "scanning" | "review";

export function AddBusinessDialog({
  onAdd,
  open: openProp,
  onOpenChange,
  showTrigger = true,
}: {
  onAdd?: (business: BusinessDetails) => void;
  /** Optional controlled mode — lets other UI (e.g. the sidebar switcher) open the dialog. */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  showTrigger?: boolean;
}) {
  const router = useRouter();
  const [openState, setOpenState] = useState(false);
  const open = openProp ?? openState;
  const [step, setStep] = useState<Step>("form");
  const [input, setInput] = useState<BusinessInput | null>(null);
  const [details, setDetails] = useState<BusinessDetails | null>(null);
  const [confirming, startConfirm] = useTransition();

  const reset = () => {
    setStep("form");
    setInput(null);
    setDetails(null);
  };

  // An analyzed business is only kept once the user confirms it on the review step.
  const discardUnconfirmed = () => {
    if (details) discardBusinessAction(details.id);
  };

  const handleOpenChange = (next: boolean) => {
    if (!next && step === "review") discardUnconfirmed();
    setOpenState(next);
    onOpenChange?.(next);
    if (!next) reset();
  };

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    setInput({
      name: String(data.get("name") ?? "").trim(),
      website: String(data.get("website") ?? "").trim(),
      description: String(data.get("description") ?? "").trim(),
    });
    setStep("scanning");
  };

  const handleScanDone = useCallback((result: BusinessDetails) => {
    setDetails(result);
    setStep("review");
  }, []);

  const handleConfirm = () => {
    if (!details) return;
    startConfirm(async () => {
      await selectBusinessAction(details.id);
      onAdd?.(details);
      setDetails(null); // confirmed — don't discard on close
      setOpenState(false);
      onOpenChange?.(false);
      reset();
      router.refresh();
    });
  };

  const handleBack = () => {
    discardUnconfirmed();
    setDetails(null);
    setStep("form");
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      {showTrigger && (
        <DialogTrigger render={<Button className="gap-2" />}>
          <Plus /> Add business
        </DialogTrigger>
      )}
      <DialogContent className={cn(step === "review" ? "sm:max-w-3xl" : "sm:max-w-md")}>
        {step === "form" && <BusinessForm initial={input} onSubmit={handleSubmit} />}
        {step === "scanning" && input && (
          <ScanningStep input={input} onDone={handleScanDone} onBack={() => setStep("form")} />
        )}
        {step === "review" && details && (
          <ReviewStep details={details} onBack={handleBack} onConfirm={handleConfirm} confirming={confirming} />
        )}
      </DialogContent>
    </Dialog>
  );
}

/* Step 1 — basic info */
function BusinessForm({
  initial,
  onSubmit,
}: {
  initial: BusinessInput | null;
  onSubmit: (e: React.FormEvent<HTMLFormElement>) => void;
}) {
  return (
    <form onSubmit={onSubmit} className="grid gap-4">
      <DialogHeader>
        <DialogTitle>Add business</DialogTitle>
        <DialogDescription>Tell the agent what you sell so it can find the right leads.</DialogDescription>
      </DialogHeader>

      <div className="grid gap-2">
        <Label htmlFor="business-name">Business name</Label>
        <Input id="business-name" name="name" placeholder="Acme Inc." defaultValue={initial?.name} required />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="business-website">Website</Label>
        <Input
          id="business-website"
          name="website"
          type="url"
          placeholder="https://acme.com"
          defaultValue={initial?.website}
          required
        />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="business-description">Description (optional)</Label>
        <Textarea
          id="business-description"
          name="description"
          placeholder="What you sell and who your customers are"
          defaultValue={initial?.description}
          rows={3}
        />
      </div>

      <DialogFooter>
        <DialogClose render={<Button type="button" variant="outline" />}>Cancel</DialogClose>
        <Button type="submit">Analyze website</Button>
      </DialogFooter>
    </form>
  );
}

/* Step 2 — crawling / checking progress (live Server-Sent Events from /api/business) */
function ScanningStep({
  input,
  onDone,
  onBack,
}: {
  input: BusinessInput;
  onDone: (d: BusinessDetails) => void;
  onBack: () => void;
}) {
  const [current, setCurrent] = useState(0);
  const [activity, setActivity] = useState<string>("Starting the agent…");
  const [pagesRead, setPagesRead] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const onDoneRef = useRef(onDone);
  useEffect(() => { onDoneRef.current = onDone; }, [onDone]);

  useEffect(() => {
    const controller = new AbortController();

    // Deferred start: React StrictMode mounts twice in dev; this avoids firing two analyses.
    const timer = setTimeout(() => {
      setCurrent(0);
      setPagesRead(0);
      setError(null);
      setActivity("Starting the agent…");
      analyzeBusiness(input, {
        signal: controller.signal,
        onEvent: (e) => {
          if (e.event === "step") {
            setCurrent((c) => Math.max(c, e.data.index));
            if (e.data.detail) setActivity(e.data.url ? `${e.data.detail} · ${shortUrl(e.data.url)}` : e.data.detail);
          } else if (e.event === "page_crawled") {
            if (e.data.ok) setPagesRead((n) => n + 1);
            setActivity(
              e.data.ok
                ? `Read ${e.data.title || shortUrl(e.data.url)}`
                : `Skipped ${shortUrl(e.data.url)} — ${e.data.error ?? "failed"}`
            );
          }
        },
      })
        .then((d) => {
          if (controller.signal.aborted) return;
          setCurrent(analyzeSteps.length);
          onDoneRef.current(d);
        })
        .catch((err: Error) => {
          if (!controller.signal.aborted) setError(err.message || "Something went wrong.");
        });
    }, 0);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [input, attempt]);

  const percent = Math.round((Math.min(current, analyzeSteps.length) / analyzeSteps.length) * 100);

  return (
    <div className="grid gap-4">
      <DialogHeader>
        <DialogTitle>Analyzing your business</DialogTitle>
        <DialogDescription className="flex items-center gap-1.5 truncate">
          <Globe className="size-3.5 shrink-0" /> {input.website}
        </DialogDescription>
      </DialogHeader>

      <Progress value={error ? 0 : percent} />

      {error ? (
        <p className="text-sm text-destructive">{error}</p>
      ) : (
        <ul className="grid gap-2.5">
          {analyzeSteps.map((label, i) => {
            const done = i < current;
            const active = i === current;
            return (
              <li
                key={label}
                className={cn(
                  "flex items-center gap-2.5 text-sm",
                  i > current && "text-muted-foreground/60"
                )}
              >
                <span className="grid size-4 shrink-0 place-items-center">
                  {done ? (
                    <Check className="size-4 text-primary" />
                  ) : active ? (
                    <Spinner />
                  ) : (
                    <span className="size-1.5 rounded-full bg-muted-foreground/40" />
                  )}
                </span>
                <span className="min-w-0">
                  {label}
                  {active && (
                    <span className="block truncate text-xs text-muted-foreground">
                      {activity}
                      {pagesRead > 0 && ` · ${pagesRead} page${pagesRead === 1 ? "" : "s"} read`}
                    </span>
                  )}
                </span>
              </li>
            );
          })}
        </ul>
      )}

      <DialogFooter>
        {error ? (
          <>
            <Button type="button" variant="outline" onClick={onBack}>
              Back
            </Button>
            <Button type="button" onClick={() => setAttempt((a) => a + 1)}>
              Try again
            </Button>
          </>
        ) : (
          <DialogClose render={<Button type="button" variant="outline" />}>Cancel</DialogClose>
        )}
      </DialogFooter>
    </div>
  );
}

function shortUrl(url: string) {
  try {
    const u = new URL(url);
    return u.pathname === "/" ? u.hostname : `${u.hostname}${u.pathname}`;
  } catch {
    return url;
  }
}

/* Step 3 — review details and confirm */
function ReviewStep({
  details,
  onBack,
  onConfirm,
  confirming,
}: {
  details: BusinessDetails;
  onBack: () => void;
  onConfirm: () => void;
  confirming?: boolean;
}) {
  const icp = details.idealCustomerProfile;
  const socials = [
    { key: "x", label: "X", href: details.socialLinks.x, icon: Twitter },
    { key: "linkedin", label: "LinkedIn", href: details.socialLinks.linkedin, icon: Linkedin },
    { key: "instagram", label: "Instagram", href: details.socialLinks.instagram, icon: Instagram },
  ].filter((s): s is typeof s & { href: string } => Boolean(s.href));

  return (
    <div className="grid min-h-0 gap-4">
      {/* Header */}
      <DialogHeader className="flex-row items-start gap-3 pr-8">
        <BusinessLogo name={details.name} logoUrl={details.logoUrl} />
        <div className="grid min-w-0 flex-1 gap-1">
          <DialogTitle className="truncate text-lg">{details.name}</DialogTitle>
          {details.tagline && <p className="text-sm text-muted-foreground">{details.tagline}</p>}
          <DialogDescription className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <a
              href={details.website}
              target="_blank"
              rel="noreferrer"
              className="inline-flex min-w-0 items-center gap-1.5 hover:text-foreground hover:underline"
            >
              <Globe className="size-3.5 shrink-0" />
              <span className="truncate">{shortUrl(details.website)}</span>
            </a>
            {details.pagesCrawled > 0 && (
              <span className="inline-flex items-center gap-1.5">
                <FileText className="size-3.5 shrink-0" />
                {details.pagesCrawled} page{details.pagesCrawled === 1 ? "" : "s"} analyzed
              </span>
            )}
          </DialogDescription>
          <div className="mt-1 flex flex-wrap gap-1.5">
            {details.productType !== "other" && <Badge>{details.productType}</Badge>}
            {details.industry && (
              <Badge variant="outline" className="h-auto max-w-full py-1 text-left whitespace-normal">
                {details.industry}
              </Badge>
            )}
          </div>
        </div>
      </DialogHeader>

      <div className="-mx-1 grid max-h-[65vh] gap-3 overflow-y-auto px-1 pb-1">
        {/* Overview */}
        <Section icon={Building2} title="Overview">
          <p className="text-sm leading-relaxed">{details.summary}</p>
          {details.usedDescriptionFallback && (
            <p className="flex items-start gap-1.5 rounded-md bg-muted px-2.5 py-2 text-xs text-muted-foreground">
              <Info className="mt-px size-3.5 shrink-0" />
              The website had little readable text, so this is based mostly on your description.
            </p>
          )}
        </Section>

        <div className="grid gap-3 md:grid-cols-2">
          {/* Product */}
          <Section icon={Sparkles} title="Key features">
            <BulletList items={details.features} />
          </Section>

          {/* Pricing */}
          <Section icon={CircleDollarSign} title="Pricing">
            {details.pricing.model && details.pricing.model !== "unknown" && (
              <p className="-mt-1 text-xs text-muted-foreground first-letter:uppercase">{details.pricing.model}</p>
            )}
            {details.pricing.plans.length ? (
              <div className="grid gap-1.5">
                {details.pricing.plans.map((p) => (
                  <div
                    key={`${p.name}-${p.price}`}
                    className="flex items-start justify-between gap-3 rounded-md border px-3 py-2 text-sm"
                  >
                    <span className="min-w-0 break-words">{p.name}</span>
                    <span className="max-w-[60%] text-right font-medium break-words">{p.price}</span>
                  </div>
                ))}
              </div>
            ) : (
              <Empty />
            )}
          </Section>
        </div>

        {/* Ideal customer */}
        <Section icon={Target} title="Ideal customer profile">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field icon={Users} label="Target audience">
              <Tags items={details.targetAudience} />
            </Field>
            <Field icon={UserCheck} label="Decision-maker roles">
              <Tags items={icp.roles} />
            </Field>
            <Field icon={Factory} label="Industries">
              <Tags items={icp.industries} />
            </Field>
            <Field icon={Briefcase} label="Company size">
              {icp.companySize ? <p className="text-sm">{icp.companySize}</p> : <Empty />}
            </Field>
          </div>
        </Section>

        {/* Pain points */}
        <Section icon={TriangleAlert} title="Customer pain points">
          <BulletList items={icp.painPoints} />
        </Section>

        <div className="grid gap-3 md:grid-cols-2">
          {/* Market */}
          <Section icon={Hash} title="Keywords">
            <Tags items={details.keywords} />
          </Section>
          <Section icon={Swords} title="Competitors">
            <Tags items={details.competitors} variant="outline" />
          </Section>
        </div>

        {socials.length > 0 && (
          <Section icon={Share2} title="Social profiles">
            <div className="flex flex-wrap gap-2">
              {socials.map(({ key, label, href, icon: Icon }) => (
                <a
                  key={key}
                  href={href}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-sm hover:bg-muted"
                >
                  <Icon className="size-3.5" /> {label}
                  <ExternalLink className="size-3 text-muted-foreground" />
                </a>
              ))}
            </div>
          </Section>
        )}
      </div>

      <DialogFooter>
        <Button type="button" variant="outline" onClick={onBack} disabled={confirming}>
          Back
        </Button>
        <Button type="button" onClick={onConfirm} className="gap-2" disabled={confirming}>
          {confirming ? <Spinner /> : <Plus />} Add business
        </Button>
      </DialogFooter>
    </div>
  );
}

function BusinessLogo({ name, logoUrl }: { name: string; logoUrl: string | null }) {
  const [failed, setFailed] = useState(false);
  return (
    <div className="grid size-11 shrink-0 place-items-center overflow-hidden rounded-lg border bg-muted text-base font-semibold">
      {logoUrl && !failed ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={logoUrl} alt="" className="size-full object-contain p-1" onError={() => setFailed(true)} />
      ) : (
        name.charAt(0).toUpperCase()
      )}
    </div>
  );
}

function Section({
  icon: Icon,
  title,
  aside,
  children,
}: {
  icon: LucideIcon;
  title: string;
  aside?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="grid min-w-0 content-start gap-3 rounded-lg border bg-card p-3.5">
      <div className="flex items-center justify-between gap-2">
        <h3 className="flex min-w-0 items-center gap-2 text-sm font-medium">
          <span className="grid size-6 shrink-0 place-items-center rounded-md bg-primary/10 text-primary">
            <Icon className="size-3.5" />
          </span>
          {title}
        </h3>
        {aside}
      </div>
      {children}
    </section>
  );
}

function Field({ icon: Icon, label, children }: { icon: LucideIcon; label: string; children: React.ReactNode }) {
  return (
    <div className="grid content-start gap-1.5">
      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <Icon className="size-3.5" /> {label}
      </p>
      {children}
    </div>
  );
}

function BulletList({ items }: { items: string[] }) {
  if (!items.length) return <Empty />;
  return (
    <ul className="grid gap-1.5">
      {items.map((t) => (
        <li key={t} className="flex items-start gap-2 text-sm">
          <Check className="mt-0.5 size-3.5 shrink-0 text-primary" />
          <span>{t}</span>
        </li>
      ))}
    </ul>
  );
}

function Empty() {
  return <p className="text-sm text-muted-foreground">Not found</p>;
}

function Tags({ items, variant = "secondary" }: { items: string[]; variant?: "secondary" | "outline" }) {
  if (!items.length) return <Empty />;
  return (
    <div className="flex flex-wrap gap-1.5">
      {items.map((t) => (
        <Badge key={t} variant={variant} className="h-auto max-w-full py-1 text-left whitespace-normal">
          {t}
        </Badge>
      ))}
    </div>
  );
}
