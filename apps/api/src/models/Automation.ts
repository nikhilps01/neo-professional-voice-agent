import mongoose, { Schema } from "mongoose";
const schema = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
  name: { type: String, required: true, maxlength: 120 },
  enabled: { type: Boolean, default: true },
  trigger: {
    type: { type: String, enum: ["schedule","task_event","user_command","webhook"], required: true },
    config: { type: Schema.Types.Mixed, default: {} }
  },
  conditions: [{ type: Schema.Types.Mixed }],
  actions: [{ type: Schema.Types.Mixed }],
  lastRunAt: { type: Date },
  nextRunAt: { type: Date },
  lastStatus: { type: String, enum: ["never","success","failed","running"], default: "never" },
  lastError: { type: String, default: "" },
  deletedAt: { type: Date, default: null }
}, { timestamps: true });
schema.index({ userId: 1, enabled: 1, nextRunAt: 1 });
export const Automation = mongoose.model("Automation", schema);
