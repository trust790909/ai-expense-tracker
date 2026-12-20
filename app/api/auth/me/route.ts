import { authFailure, requireUser } from "@/lib/auth";
export async function GET() {
  try { return Response.json({ user: await requireUser() }, { headers: { "Cache-Control": "no-store" } }); }
  catch (error) { return authFailure(error); }
}
