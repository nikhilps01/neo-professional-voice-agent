import mongoose, { Schema } from "mongoose";

const toolExecutionSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    toolName: { type: String, required: true, index: true },
    intent: { type: String, required: true },
    riskLevel: { type: String, enum: ["low", "medium", "high"], required: true },
    status: {
      type: String,
      enum: ["requested", "confirmation_required", "running", "succeeded", "failed", "denied"],
      required: true,
      index: true
    },
    input: { type: Schema.Types.Mixed, default: {} },
    output: { type: Schema.Types.Mixed },
    error: { type: String },
    confirmed: { type: Boolean, default: false },
    durationMs: { type: Number },
    verification: {
      verified: { type: Boolean, default: false },
      message: { type: String, default: "" }
    }
  },
  { timestamps: true }
);

toolExecutionSchema.index({ userId: 1, createdAt: -1 });

export const ToolExecution = mongoose.model("ToolExecution", toolExecutionSchema);
