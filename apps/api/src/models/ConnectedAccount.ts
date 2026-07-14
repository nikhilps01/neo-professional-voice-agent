import mongoose, { Schema } from "mongoose";
const schema = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
  provider: { type: String, enum: ["github","gmail","google_calendar","notion","slack","discord"], required: true },
  status: { type: String, enum: ["disconnected","pending","connected","error"], default: "disconnected" },
  scopes: [{ type: String }],
  accountLabel: { type: String, default: "" },
  lastHealthCheckAt: { type: Date },
  lastHealthOk: { type: Boolean, default: false },
  error: { type: String, default: "" },
  encryptedToken: { type: String, select: false }
}, { timestamps: true });
schema.index({ userId: 1, provider: 1 }, { unique: true });
export const ConnectedAccount = mongoose.model("ConnectedAccount", schema);
