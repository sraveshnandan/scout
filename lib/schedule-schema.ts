import { z } from "zod";

export const scheduleFrequencies = ["daily", "weekdays", "weekly"] as const;
export const weekdays = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

const timezone = z.string().trim().min(1).max(100).refine((value) => {
  if (/^[+-]/.test(value)) return false;
  try {
    new Intl.DateTimeFormat("en", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}, "Enter a valid IANA time zone, such as America/New_York.");

export const scheduleSchema = z.object({
  businessId: z.uuid("Select a business."),
  mode: z.enum(["quick", "deep"]),
  frequency: z.enum(scheduleFrequencies),
  timeOfDay: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Enter a valid time."),
  dayOfWeek: z.number().int().min(0).max(6).nullable(),
  timezone,
}).refine((value) => (value.frequency === "weekly") === (value.dayOfWeek !== null), {
  path: ["dayOfWeek"],
  message: "Select a day of the week for a weekly schedule.",
});

export type ScheduleInput = z.infer<typeof scheduleSchema>;
