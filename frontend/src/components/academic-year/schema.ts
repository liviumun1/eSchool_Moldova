import { z } from "zod";

export interface AcademicYear {
  _id: string;
  name: string;
  fromYear: string;
  toYear: string;
  isCurrent: boolean;
}

const calendarItemSchema = z.object({
  name: z.string().min(1, "Name is required"),
  startDate: z.date({ error: "Start date is required" }),
  endDate: z.date({ error: "End date is required" }),
});

export const formSchema = z.object({
  name: z.string().min(1, "Name is required (e.g., 2024-2025)"),
  fromYear: z.date({ error: "Start date is required" }),
  toYear: z.date({ error: "End date is required" }),
  isCurrent: z.boolean(),
  terms: z.array(calendarItemSchema).min(1, "At least one semester is required"),
  holidays: z.array(
    calendarItemSchema.extend({
      type: z.enum(["holiday", "vacation", "short_day", "remote_day"]),
    }),
  ),
});

export type FormValues = z.infer<typeof formSchema>;
