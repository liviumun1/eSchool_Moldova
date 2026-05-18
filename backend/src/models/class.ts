import mongoose, { Schema, Document } from "mongoose";

export interface IClass extends Document {
  name: string;
  academicYear: mongoose.Types.ObjectId;
  classTeacher: mongoose.Types.ObjectId;
  subjects: mongoose.Types.ObjectId[];
  students: mongoose.Types.ObjectId[];
  capacity: number;
}

const objectIdRef = (ref: string) => ({
  type: Schema.Types.ObjectId,
  ref,
});

const classSchema = new Schema<IClass>(
  {
    name: {
      type: String,
      required: [true, "Class name is required"],
      trim: true,
    },
    academicYear: {
      ...objectIdRef("AcademicYear"),
      required: true,
    },
    classTeacher: {
      ...objectIdRef("User"),
      default: null,
    },
    subjects: [
      {
        ...objectIdRef("Subject"),
      },
    ],
    students: [
      {
        ...objectIdRef("User"),
      },
    ],
    capacity: {
      type: Number,
      default: 40,
    },
  },
  {
    timestamps: true,
  }
);

classSchema.index({ name: 1, academicYear: 1 }, { unique: true });

export default mongoose.model<IClass>("Class", classSchema);
