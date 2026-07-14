import mongoose, { Schema } from "mongoose";
const schema = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
  topic: { type: String, required: true, maxlength: 120 },
  category: { type: String, enum: ["dsa","core_cs","development","aptitude","communication"], default: "dsa" },
  mastery: { type: Number, min: 0, max: 100, default: 0 },
  attempts: { type: Number, default: 0 },
  correctAnswers: { type: Number, default: 0 },
  lastStudiedAt: { type: Date },
  nextRevisionAt: { type: Date },
  notes: { type: String, default: "", maxlength: 4000 }
}, { timestamps: true });
schema.index({ userId: 1, topic: 1 }, { unique: true });
export const StudyProgress = mongoose.model("StudyProgress", schema);
