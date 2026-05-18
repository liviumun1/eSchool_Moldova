import mongoose, { Schema, Document } from "mongoose";

export interface IActivityLog extends Document {
  user: mongoose.Types.ObjectId;
  action: string;
  details?: string;
  createdAt: Date;
}

const activitiesLogSchema = new Schema<IActivityLog>(
  {
    user: { type: Schema.Types.ObjectId, required: true, ref: "User" },
    action: { type: String, required: true, trim: true },
    details: { type: String, trim: true },
  },
  {
    timestamps: true,
  }
);

export default mongoose.model<IActivityLog>(
  "ActivitiesLog",
  activitiesLogSchema
);
