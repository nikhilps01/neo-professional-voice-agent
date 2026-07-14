import mongoose, { Schema } from "mongoose";
const schema = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
  title: { type: String, required: true, trim: true, maxlength: 200 },
  description: { type: String, default: "", maxlength: 3000 },
  status: { type: String, enum: ["todo","in_progress","done","cancelled"], default: "todo", index: true },
  priority: { type: String, enum: ["low","medium","high"], default: "medium" },
  dueAt: { type: Date },
  recurrence: { type: String, default: "" },
  tags: [{ type: String, maxlength: 40 }],
  completedAt: { type: Date },
  deletedAt: { type: Date, default: null, index: true }
}, { timestamps: true });
schema.index({ userId: 1, dueAt: 1, status: 1 });
export const Task = mongoose.model("Task", schema);
