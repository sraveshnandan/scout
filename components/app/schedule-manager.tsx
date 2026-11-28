"use client";

import { useState, useTransition, type FormEvent } from "react";
import Link from "next/link";
import { Plus } from "lucide-react";
import { scheduleAction } from "@/app/actions/schedules";
import { useLeadRun } from "@/components/app/lead-run-provider";
import { EmptyState, PageHeader, Section } from "@/components/app/page-placeholder";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { toast } from "@/components/ui/toast";
import type { ScheduleListItem } from "@/lib/jobs/scheduler";
import { scheduleFrequencies, scheduleSchema, weekdays, type ScheduleInput } from "@/lib/schedule-schema";

type BusinessOption = { id: string; name: string };
type ScheduleChange = Parameters<typeof scheduleAction>[0];

const statusLabels = {
  started: "Started",
  skipped_active: "Skipped · search active",
  skipped_quota: "Skipped · daily limit",
  failed: "Failed",
};

function formatDate(date: Date, timezone: string) {
  return new Intl.DateTimeFormat("en", {
    timeZone: timezone, weekday: "short", month: "short", day: "numeric",
    hour: "numeric", minute: "2-digit", timeZoneName: "short",
  }).format(date);
}

function frequencyLabel(schedule: ScheduleListItem) {
  const [hour, minute] = schedule.timeOfDay.split(":").map(Number);
  const time = new Intl.DateTimeFormat("en", { timeZone: "UTC", hour: "numeric", minute: "2-digit" })
    .format(new Date(Date.UTC(2000, 0, 1, hour, minute)));
  const reference = schedule.nextRunAt ?? schedule.lastRunAt;
  const zone = reference
    ? new Intl.DateTimeFormat("en", { timeZone: schedule.timezone, timeZoneName: "short" })
      .formatToParts(reference).find((part) => part.type === "timeZoneName")?.value
    : null;
  const frequency = schedule.frequency === "weekly" && schedule.dayOfWeek !== null
    ? `Every ${weekdays[schedule.dayOfWeek]}`
    : schedule.frequency === "weekdays" ? "Every weekday" : "Every day";
  return `${frequency} at ${time} ${zone ?? schedule.timezone}`;
}

export function ScheduleManager({
  schedules, businesses, activeBusinessId, dailyLimit, activeLimit, localOnly,
}: {
  schedules: ScheduleListItem[];
  businesses: BusinessOption[];
  activeBusinessId: string | null;
  dailyLimit: number;
  activeLimit: number;
  localOnly: boolean;
}) {
  const [editor, setEditor] = useState<{ schedule?: ScheduleListItem } | null>(null);
  const [deleting, setDeleting] = useState<ScheduleListItem | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const { refreshUsage, observeRun } = useLeadRun();
  const activeCount = schedules.filter((schedule) => schedule.enabled).length;

  function change(payload: ScheduleChange, onSuccess?: (runId?: string) => void) {
    setError(null);
    startTransition(async () => {
      try {
        const result = await scheduleAction(payload);
        if (result.error) {
          setError(result.error);
          return;
        }
        onSuccess?.(result.runId);
      } catch {
        setError("Could not complete the schedule change. Please try again.");
      }
    });
  }

  function runNow(schedule: ScheduleListItem) {
    change({ type: "run", id: schedule.id }, (runId) => {
      toast.add({ type: "success", title: "Scheduled search started" });
      if (runId && schedule.businessId === activeBusinessId) void observeRun(runId);
      else void refreshUsage();
    });
  }

  return (
    <>
      <PageHeader title="Schedules" description={`Scheduled searches share your ${dailyLimit} searches per day. ${activeCount} of ${activeLimit} schedules enabled.`}>
        <Button disabled={!businesses.length || activeCount >= activeLimit} onClick={() => { setError(null); setEditor({}); }}>
          <Plus /> New schedule
        </Button>
      </PageHeader>
      {localOnly && <p className="text-sm text-muted-foreground">Use Run now to test locally. Automatic searches require CloudHike Jobs and a public app URL.</p>}
      {activeCount >= activeLimit && <p className="text-sm text-muted-foreground">Pause a schedule to make room for another.</p>}
      {error && !editor && !deleting && <p role="alert" className="text-sm text-destructive">{error}</p>}

      <Section>
        {schedules.length === 0 ? (
          <EmptyState message={businesses.length ? "You haven’t created any schedules yet." : "Add a business on the dashboard to create a schedule."} />
        ) : (
          <ul className="divide-y">
            {schedules.map((schedule) => (
              <li key={schedule.id} className="flex flex-wrap justify-between gap-4 p-4 sm:p-5">
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-medium">{schedule.businessName}</h2>
                    <Badge variant="outline">{schedule.mode === "deep" ? "Deep search" : "Quick search"}</Badge>
                  </div>
                  <p className="text-sm">{frequencyLabel(schedule)}</p>
                  <p className="text-sm text-muted-foreground">
                    {schedule.enabled && schedule.nextRunAt
                      ? <>Next run · <time dateTime={schedule.nextRunAt.toISOString()}>{formatDate(schedule.nextRunAt, schedule.timezone)}</time></>
                      : "Paused"}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    Last run · {schedule.lastStatus ? statusLabels[schedule.lastStatus] : "None yet"}
                    {schedule.lastRunAt && <> · <time dateTime={schedule.lastRunAt.toISOString()}>{formatDate(schedule.lastRunAt, schedule.timezone)}</time></>}
                    {schedule.lastRunId && <> · <Link href={`/leads/runs/${schedule.lastRunId}`} className="text-primary underline underline-offset-2">View run</Link></>}
                  </p>
                  {schedule.lastMessage && <p className="text-xs text-muted-foreground">{schedule.lastMessage}</p>}
                </div>
                <div className="flex flex-wrap items-center gap-2 self-start">
                  <Switch checked={schedule.enabled} disabled={pending}
                    aria-label={`Enable ${schedule.businessName} schedule, ${frequencyLabel(schedule)}`}
                    onCheckedChange={(enabled) => change({ type: "toggle", id: schedule.id, enabled })} />
                  <Button variant="outline" size="sm" disabled={pending} onClick={() => runNow(schedule)}>Run now</Button>
                  <Button variant="ghost" size="sm" disabled={pending}
                    onClick={() => { setError(null); setEditor({ schedule }); }}>Edit</Button>
                  <Button variant="ghost" size="sm" disabled={pending}
                    onClick={() => { setError(null); setDeleting(schedule); }}>Delete</Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Section>

      {editor && (
        <ScheduleEditor schedule={editor.schedule} businesses={businesses} activeBusinessId={activeBusinessId}
          pending={pending} error={error} onClose={() => setEditor(null)}
          onSubmit={(schedule) => change(
            editor.schedule ? { type: "edit", id: editor.schedule.id, schedule } : { type: "create", schedule },
            () => setEditor(null)
          )} />
      )}

      {deleting && (
        <Dialog open onOpenChange={(open) => { if (!open && !pending) setDeleting(null); }}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Delete schedule?</DialogTitle>
              <DialogDescription>{deleting.businessName} · {frequencyLabel(deleting)}</DialogDescription>
            </DialogHeader>
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
            <DialogFooter>
              <Button variant="outline" disabled={pending} onClick={() => setDeleting(null)}>Cancel</Button>
              <Button variant="destructive" disabled={pending}
                onClick={() => change({ type: "delete", id: deleting.id }, () => setDeleting(null))}>
                {pending ? "Deleting…" : "Delete schedule"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </>
  );
}

const selectClass = "block h-9 w-full rounded-md border border-input bg-background px-2.5 text-sm focus-visible:outline-ring";

function ScheduleEditor({
  schedule, businesses, activeBusinessId, pending, error, onClose, onSubmit,
}: {
  schedule?: ScheduleListItem;
  businesses: BusinessOption[];
  activeBusinessId: string | null;
  pending: boolean;
  error: string | null;
  onClose: () => void;
  onSubmit: (value: ScheduleInput) => void;
}) {
  const [frequency, setFrequency] = useState<ScheduleListItem["frequency"]>(schedule?.frequency ?? "daily");
  const [validationError, setValidationError] = useState<string | null>(null);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const result = scheduleSchema.safeParse({
      businessId: form.get("businessId"), mode: form.get("mode"), frequency,
      timeOfDay: form.get("timeOfDay"), timezone: form.get("timezone"),
      dayOfWeek: frequency === "weekly" ? Number(form.get("dayOfWeek")) : null,
    });
    if (!result.success) {
      setValidationError(result.error.issues[0]?.message ?? "Check your schedule details.");
      return;
    }
    setValidationError(null);
    onSubmit(result.data);
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !pending) onClose(); }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{schedule ? "Edit schedule" : "New schedule"}</DialogTitle>
          <DialogDescription>Set a time and time zone for this search.</DialogDescription>
        </DialogHeader>
        <form className="space-y-4" onSubmit={submit}>
          <fieldset disabled={pending} className="grid gap-3 sm:grid-cols-2">
            <label className="space-y-1 text-sm">Business
              <select name="businessId" className={selectClass} defaultValue={schedule?.businessId ?? activeBusinessId ?? businesses[0]?.id}>
                {businesses.map((business) => <option key={business.id} value={business.id}>{business.name}</option>)}
              </select>
            </label>
            <label className="space-y-1 text-sm">Search mode
              <select name="mode" className={selectClass} defaultValue={schedule?.mode ?? "quick"}>
                <option value="quick">Quick search</option>
                <option value="deep">Deep search</option>
              </select>
            </label>
            <label className="space-y-1 text-sm">Frequency
              <select className={selectClass} value={frequency} onChange={(event) => {
                const value = scheduleFrequencies.find((item) => item === event.target.value);
                if (value) setFrequency(value);
              }}>
                <option value="daily">Daily</option>
                <option value="weekdays">Weekdays</option>
                <option value="weekly">Weekly</option>
              </select>
            </label>
            <label className="space-y-1 text-sm">Time
              <Input type="time" name="timeOfDay" defaultValue={schedule?.timeOfDay ?? "09:00"} required />
            </label>
            {frequency === "weekly" && (
              <label className="space-y-1 text-sm">Day of week
                <select name="dayOfWeek" className={selectClass} defaultValue={schedule?.dayOfWeek ?? 1}>
                  {weekdays.map((day, index) => <option key={day} value={index}>{day}</option>)}
                </select>
              </label>
            )}
            <label className="space-y-1 text-sm sm:col-span-2">Time zone
              <Input name="timezone" defaultValue={schedule?.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone} required />
            </label>
          </fieldset>
          {(validationError || error) && <p role="alert" className="text-sm text-destructive">{validationError || error}</p>}
          <DialogFooter>
            <Button type="button" variant="outline" disabled={pending} onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={pending}>{pending ? "Saving…" : "Save schedule"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
