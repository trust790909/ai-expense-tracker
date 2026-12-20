import { entryDeleteSchema, entryEditSchema, parseEntryId } from "@/lib/entry-edit";
import { connectMongoDB } from "@/lib/mongodb";
import { readJsonBody, RequestBodyError } from "@/lib/request-body";
import { Analysis } from "@/models/Analysis";
import { Types } from "mongoose";
import { authFailure, requireUser } from "@/lib/auth";

function reply(body: object, status = 200) {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

async function mutate(request: Request, context: RouteContext<"/api/entries/[id]">, remove: boolean) {
  let user;
  try { user = await requireUser(request); } catch (error) { return authFailure(error); }
  const { id } = await context.params;
  const identifier = parseEntryId(id);
  if (!identifier) return reply({ error: "帳目識別資料無效。" }, 400);
  let input;
  try {
    const body = await readJsonBody(request);
    const parsed = (remove ? entryDeleteSchema : entryEditSchema).safeParse(body);
    if (!parsed.success) return reply({ error: parsed.error.issues[0].message }, 400);
    input = parsed.data;
  } catch (error) {
    return reply({ error: error instanceof RequestBodyError ? error.message : "無法讀取請求。" }, error instanceof RequestBodyError ? error.status : 400);
  }

  try {
    await connectMongoDB();
    const path = `analysis.entries.${identifier.index}`;
    const filter = {
      _id: identifier.documentId,
      userId: user.id,
      [path]: { $exists: true },
      // Check the exact array element. A dotted numeric-path null comparison
      // can also match a missing nested value in a sibling element.
      $expr: { $let: {
        vars: { entry: { $arrayElemAt: ["$analysis.entries", identifier.index] } },
        in: { $and: [
          { $eq: [{ $ifNull: ["$$entry.deletedAt", null] }, null] },
          { $eq: [{ $ifNull: ["$$entry.revision", 0] }, input.version] },
        ] },
      } },
    };
    const update = remove ? { [`${path}.deletedAt`]: new Date() } : (() => {
      const edit = entryEditSchema.parse(input);
      return { [`${path}.date`]: edit.date, [`${path}.amount`]: edit.amount, [`${path}.category`]: edit.category, ...(edit.currency ? { [`${path}.currency`]: edit.currency } : {}) };
    })();
    const result = await Analysis.updateOne(filter, { $set: update, $inc: { [`${path}.revision`]: 1 } }, { runValidators: true });
    if (!result.matchedCount) {
      const document = await Analysis.collection.findOne({ _id: new Types.ObjectId(identifier.documentId), userId: new Types.ObjectId(user.id) }, { projection: { "analysis.entries": 1 } });
      const entry = document?.analysis?.entries?.[identifier.index];
      const exists = entry && !entry.deletedAt;
      return reply({ error: exists ? "這筆帳目已被更新，請重新整理後再修改。" : "帳目已刪除或不存在，請重新整理。" }, exists ? 409 : 404);
    }
    return reply({ success: true });
  } catch {
    return reply({ error: "無法確認變更是否完成，請重新整理帳目後確認，避免重複操作。" }, 503);
  }
}

export async function PATCH(request: Request, context: RouteContext<"/api/entries/[id]">) {
  return mutate(request, context, false);
}

export async function DELETE(request: Request, context: RouteContext<"/api/entries/[id]">) {
  return mutate(request, context, true);
}
