import "server-only";
import mongoose, { Schema, type Model, type Types } from "mongoose";
import { categories, type ExpenseAnalysis } from "@/lib/expense-analysis";
import { User } from "./User";

interface AnalysisDocument {
  userId: Types.ObjectId;
  recordedByName: string;
  originalText: string;
  analysis: ExpenseAnalysis;
  model: string;
  openaiResponseId: string;
  createdAt: Date;
  updatedAt: Date;
}

const entrySchema = new Schema({
  type: { type: String, enum: ["expense", "income"], required: true },
  description: { type: String, required: true },
  amount: { type: Number, min: 0, default: null },
  currency: { type: String, match: /^[A-Z]{3}$/, default: null },
  category: { type: String, enum: categories, required: true },
  date: { type: String, default: null },
  revision: { type: Number, default: 0 },
  deletedAt: { type: Date, default: null },
}, { _id: false });

const analysisSchema = new Schema<AnalysisDocument>({
  userId: { type: Schema.Types.ObjectId, ref: "AppUser", required: true, index: true, immutable: true },
  recordedByName: { type: String, required: true, trim: true, maxlength: 50, immutable: true },
  originalText: { type: String, required: true, maxlength: 4000 },
  analysis: {
    type: new Schema({
      summary: { type: String, required: true },
      entries: { type: [entrySchema], default: [] },
      warnings: { type: [String], default: [] },
    }, { _id: false }),
    required: true,
  },
  model: { type: String, required: true },
  openaiResponseId: { type: String, required: true },
}, { timestamps: true, collection: "expense_analyses", bufferCommands: false });

analysisSchema.index({ userId: 1, "analysis.entries.date": 1 });

analysisSchema.pre("validate", async function () {
  if (!this.userId) return; // The required validator reports the missing author.
  const author = await User.findById(this.userId).select("name").lean();
  if (!author?.name?.trim()) {
    this.invalidate("userId", "每筆記帳都必須屬於存在的使用者。");
    return;
  }
  if (this.isNew) this.recordedByName = author.name;
});

export const Analysis = (mongoose.models.ExpenseAnalysis as Model<AnalysisDocument> | undefined)
  ?? mongoose.model<AnalysisDocument>("ExpenseAnalysis", analysisSchema);
