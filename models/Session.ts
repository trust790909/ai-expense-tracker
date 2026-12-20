import "server-only";
import mongoose, { Schema, type Model, type Types } from "mongoose";

interface SessionDocument { tokenHash: string; userId: Types.ObjectId; expiresAt: Date }
const schema = new Schema<SessionDocument>({
  tokenHash: { type: String, required: true, unique: true, select: false },
  userId: { type: Schema.Types.ObjectId, ref: "AppUser", required: true, index: true },
  expiresAt: { type: Date, required: true, expires: 0 },
}, { collection: "auth_sessions", bufferCommands: false });
export const Session = (mongoose.models.AuthSession as Model<SessionDocument> | undefined) ?? mongoose.model<SessionDocument>("AuthSession", schema);

interface LimitDocument { _id: string; attempts: number; expiresAt: Date }
const limitSchema = new Schema<LimitDocument>({
  _id: { type: String, required: true }, attempts: { type: Number, required: true }, expiresAt: { type: Date, required: true, expires: 0 },
}, { collection: "auth_limits", bufferCommands: false });
export const AuthLimit = (mongoose.models.AuthLimit as Model<LimitDocument> | undefined) ?? mongoose.model<LimitDocument>("AuthLimit", limitSchema);
