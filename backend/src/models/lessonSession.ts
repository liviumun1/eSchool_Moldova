import mongoose, { Schema, Document, Types } from "mongoose";

export interface ILessonSession extends Document {
  classId: Types.ObjectId;
  subjectId: Types.ObjectId;
  teacherId: Types.ObjectId;
  timetablePeriodId?: Types.ObjectId;
  date: Date;
  day: string;
  startTime: string;
  endTime: string;
  status: "scheduled" | "completed" | "cancelled";
  meetingProvider?: "google-meet" | "custom";
  meetingUrl?: string;
  meetingCode?: string;
  meetingGeneratedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const lessonSessionSchema = new Schema<ILessonSession>(
  {
    classId: {
      type: Schema.Types.ObjectId,
      ref: "Class",
      required: true,
    },
    subjectId: {
      type: Schema.Types.ObjectId,
      ref: "Subject",
      required: true,
    },
    teacherId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    timetablePeriodId: {
      type: Schema.Types.ObjectId,
    },
    date: {
      type: Date,
      required: true,
    },
    day: {
      type: String,
      required: true,
    },
    startTime: {
      type: String,
      required: true,
    },
    endTime: {
      type: String,
      required: true,
    },
    status: {
      type: String,
      enum: ["scheduled", "completed", "cancelled"],
      default: "scheduled",
    },
    meetingProvider: {
      type: String,
      enum: ["google-meet", "custom"],
    },
    meetingUrl: {
      type: String,
      trim: true,
    },
    meetingCode: {
      type: String,
      trim: true,
    },
    meetingGeneratedAt: {
      type: Date,
    },
  },
  { timestamps: true }
);

lessonSessionSchema.index(
  { classId: 1, subjectId: 1, date: 1, startTime: 1 },
  { unique: true }
);
lessonSessionSchema.index({ teacherId: 1, date: 1, startTime: 1 });

export default mongoose.model<ILessonSession>(
  "LessonSession",
  lessonSessionSchema
);
