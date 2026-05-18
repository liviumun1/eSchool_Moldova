import mongoose, { Schema, Document, Types } from "mongoose";

export interface IClassAssignment extends Document {
  classId: Types.ObjectId;
  teacherId: Types.ObjectId;
  subjectId: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const classAssignmentSchema = new Schema<IClassAssignment>(
  {
    classId: {
      type: Schema.Types.ObjectId,
      ref: "Class",
      required: true,
    },
    teacherId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    subjectId: {
      type: Schema.Types.ObjectId,
      ref: "Subject",
      required: true,
    },
  },
  { timestamps: true }
);

// prevenim duplicate (aceeași combinație)
classAssignmentSchema.index(
  { classId: 1, teacherId: 1, subjectId: 1 },
  { unique: true }
);

export default mongoose.model<IClassAssignment>(
  "ClassAssignment",
  classAssignmentSchema
);