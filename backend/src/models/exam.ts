import mongoose, { Schema, Document } from "mongoose";

const QUESTION_TYPES = ["MCQ", "SHORT_ANSWER"] as const;

export interface IQuestion {
  _id: mongoose.Types.ObjectId;
  questionText: string;
  type: (typeof QUESTION_TYPES)[number];
  options?: string[];
  correctAnswer: string;
  points: number;
}

export interface IExam extends Document {
  title: string;
  subject: mongoose.Types.ObjectId;
  class: mongoose.Types.ObjectId;
  teacher: mongoose.Types.ObjectId;
  duration: number;
  questions: IQuestion[];
  dueDate: Date;
  isActive: boolean;
}

const questionSchema = new Schema<IQuestion>(
  {
    questionText: { type: String, required: true, trim: true },
    type: { type: String, enum: QUESTION_TYPES, default: "MCQ" },
    options: [{ type: String }],
    correctAnswer: { type: String, select: false },
    points: { type: Number, default: 1, min: 0 },
  },
  { _id: true }
);

const examSchema = new Schema(
  {
    title: { type: String, required: true, trim: true },
    subject: { type: Schema.Types.ObjectId, ref: "Subject", required: true },
    class: { type: Schema.Types.ObjectId, ref: "Class", required: true },
    teacher: { type: Schema.Types.ObjectId, ref: "User", required: true },
    duration: { type: Number, required: true, min: 1 },
    dueDate: { type: Date, required: true },
    isActive: { type: Boolean, default: true },
    questions: [questionSchema],
  },
  { timestamps: true }
);

export default mongoose.model<IExam>("Exam", examSchema);
