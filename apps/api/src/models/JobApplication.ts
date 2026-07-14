import mongoose, { Schema } from "mongoose";
const schema = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
  company: { type: String, required: true, maxlength: 120 },
  role: { type: String, required: true, maxlength: 120 },
  status: { type: String, enum: ["saved","applied","assessment","interview","offer","rejected"], default: "saved" },
  source: { type: String, default: "" },
  jobUrl: { type: String, default: "" },
  appliedAt: { type: Date },
  nextActionAt: { type: Date },
  notes: { type: String, default: "", maxlength: 4000 }
}, { timestamps: true });
schema.index({ userId: 1, status: 1, updatedAt: -1 });
export const JobApplication = mongoose.model("JobApplication", schema);
