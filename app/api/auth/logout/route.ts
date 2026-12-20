import { assertSameOrigin, authFailure, endSession } from "@/lib/auth";
export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    await endSession();
    return Response.json({ success: true }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) { return authFailure(error); }
}
