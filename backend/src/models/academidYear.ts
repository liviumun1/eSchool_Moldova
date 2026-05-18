import mongoose, { Schema, Document } from "mongoose";

export interface IAcademicYear extends Document {
  name: string; // "2024-2025"
  fromYear: Date; // "2024-09-01"
  toYear: Date; // "2025-06-30"
  isCurrent: boolean; // true/false
  timetableStructure?: {
    startTime: string;
    endTime: string;
    periods: number;
    lessonDuration: number;
    shortBreakDuration: number;
    lunchBreakDuration: number;
    lunchAfterPeriod: number;
  };
  terms?: {
    name: string;
    startDate: Date;
    endDate: Date;
  }[];
  holidays?: {
    name: string;
    startDate: Date;
    endDate: Date;
    type: "holiday" | "vacation" | "short_day" | "remote_day";
  }[];
}

const academicYearSchema = new Schema(
  {
    name: { type: String, required: true },
    fromYear: { type: Date, required: true },
    toYear: { type: Date, required: true },
    isCurrent: { type: Boolean, default: false },
    timetableStructure: {
      startTime: { type: String, default: "08:00" },
      endTime: { type: String, default: "14:00" },
      periods: { type: Number, default: 5 },
      lessonDuration: { type: Number, default: 45 },
      shortBreakDuration: { type: Number, default: 10 },
      lunchBreakDuration: { type: Number, default: 30 },
      lunchAfterPeriod: { type: Number, default: 4 },
    },
    terms: [
      {
        name: { type: String, required: true },
        startDate: { type: Date, required: true },
        endDate: { type: Date, required: true },
      },
    ],
    holidays: [
      {
        name: { type: String, required: true },
        startDate: { type: Date, required: true },
        endDate: { type: Date, required: true },
        type: {
          type: String,
          enum: ["holiday", "vacation", "short_day", "remote_day"],
          default: "vacation",
        },
      },
    ],
  },
  { timestamps: true }
);

export default mongoose.model<IAcademicYear>(
  "AcademicYear",
  academicYearSchema
);
