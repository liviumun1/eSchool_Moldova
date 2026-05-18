import mongoose, { Schema, Document } from "mongoose";

const PERIOD_TYPES = ["lesson", "break", "lunch"] as const;

export interface IPeriod {
  _id?: mongoose.Types.ObjectId;
  type: (typeof PERIOD_TYPES)[number];
  title?: string;
  subject?: mongoose.Types.ObjectId;
  teacher?: mongoose.Types.ObjectId;
  startTime: string;
  endTime: string;
}

export interface IDaySchedule {
  day: string;
  periods: IPeriod[];
}

export interface ITimetable extends Document {
  class: mongoose.Types.ObjectId;
  academicYear: mongoose.Types.ObjectId;
  schedule: IDaySchedule[];
  createdAt: Date;
}

const periodSchema = new Schema<IPeriod>(
  {
    type: {
      type: String,
      enum: PERIOD_TYPES,
      default: "lesson",
    },
    title: { type: String, trim: true },
    subject: { type: Schema.Types.ObjectId, ref: "Subject" },
    teacher: { type: Schema.Types.ObjectId, ref: "User" },
    startTime: { type: String, required: true },
    endTime: { type: String, required: true },
  },
  { _id: true }
);

const dayScheduleSchema = new Schema<IDaySchedule>(
  {
    day: { type: String, required: true },
    periods: [periodSchema],
  },
  { _id: false }
);

const timetableSchema = new Schema(
  {
    class: { type: Schema.Types.ObjectId, ref: "Class", required: true },
    academicYear: {
      type: Schema.Types.ObjectId,
      ref: "AcademicYear",
      required: true,
    },
    schedule: [dayScheduleSchema],
  },
  { timestamps: true }
);

timetableSchema.index({ class: 1, academicYear: 1 }, { unique: true });

export default mongoose.model<ITimetable>("Timetable", timetableSchema);
