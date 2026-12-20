import "server-only";
import mongoose, { Schema, type Model, type Types } from "mongoose";

export interface UserDocument {
  _id: Types.ObjectId;
  email: string;
  password: string;
  name: string;
  role: "user" | "admin";
  createdAt: Date;
  updatedAt: Date;
}
const schema = new Schema<UserDocument>({
  email: { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 254 },
  password: { type: String, required: true, select: false },
  name: { type: String, required: true, trim: true, maxlength: 50 },
  role: { type: String, enum: ["user", "admin"], default: "user", required: true },
}, { timestamps: true, collection: "users", bufferCommands: false });
export const User = (mongoose.models.AppUser as Model<UserDocument> | undefined) ?? mongoose.model<UserDocument>("AppUser", schema);
