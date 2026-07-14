import mongoose, { Schema } from "mongoose";

export type MemoryCategory = "general" | "preference" | "project" | "study" | "career" | "episodic";

const memorySchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    content: { type: String, required: true, trim: true, maxlength: 4000 },
    category: { type: String, enum: ["general", "preference", "project", "study", "career", "episodic"], default: "general", index: true },
    source: { type: String, default: "manual", maxlength: 120 },
    confidence: { type: Number, min: 0, max: 1, default: 1 },
    sensitivity: { type: String, enum: ["normal", "sensitive"], default: "normal" },
    pinned: { type: Boolean, default: false, index: true },
    disabled: { type: Boolean, default: false, index: true },
    expiresAt: { type: Date },
    deletedAt: { type: Date, default: null }
  },
  { timestamps: true }
);

memorySchema.index({ userId: 1, content: 1 }, { unique: true });
memorySchema.index({ content: "text" });
memorySchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0, partialFilterExpression: { expiresAt: { $type: "date" } } });

export const Memory = mongoose.model("Memory", memorySchema);
