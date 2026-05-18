import mongoose, { Schema, Document, Types } from "mongoose";

export type AttendanceStatus = "present" | "absent" | "late" | "excused";

export interface IAttendanceRecord {
  studentId: Types.ObjectId;
  status: AttendanceStatus;
  note?: string;
}

export interface IAttendance extends Document {
  lessonSessionId?: Types.ObjectId;
  classId: Types.ObjectId;
  subjectId: Types.ObjectId;
  teacherId: Types.ObjectId;
  date: Date;
  records: IAttendanceRecord[];
  createdAt: Date;
  updatedAt: Date;
}

const attendanceRecordSchema = new Schema<IAttendanceRecord>(
  {
    studentId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    status: {
      type: String,
      enum: ["present", "absent", "late", "excused"],
      required: true,
      default: "present",
    },
    note: {
      type: String,
      trim: true,
    },
  },
  { _id: false }
);

const attendanceSchema = new Schema<IAttendance>(
  {
    lessonSessionId: {
      type: Schema.Types.ObjectId,
      ref: "LessonSession",
    },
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
    date: {
      type: Date,
      required: true,
    },
    records: {
      type: [attendanceRecordSchema],
      default: [],
    },
  },
  { timestamps: true }
);

attendanceSchema.index({ lessonSessionId: 1 }, { unique: true, sparse: true });
attendanceSchema.index({ classId: 1, subjectId: 1, date: 1 });
attendanceSchema.index({ "records.studentId": 1, date: -1 });

export default mongoose.model<IAttendance>("Attendance", attendanceSchema);
