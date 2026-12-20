// Local provider fixture for isolated tests only; never used by application code.
import { createServer } from "node:http";
import { randomUUID } from "node:crypto";

export async function startMockOpenAI() {
  const server = createServer(async (request, response) => {
    try {
      if (request.method !== "POST" || request.url !== "/v1/responses") { response.writeHead(404).end(); return; }
      const chunks = [];
      let size = 0;
      for await (const chunk of request) { size += chunk.length; if (size > 100000) throw new Error("Fixture request too large"); chunks.push(chunk); }
      const body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
      const text = body.input.find((item) => item.role === "user")?.content ?? "";
      const entry = { type: "expense", description: "測試買菜", amount: 20, currency: null, category: "購物", date: text.includes("__invalid_date__") ? "1899-12-31" : null };
      const analysis = { summary: text.includes("__empty__") ? "沒有記帳項目" : "買菜支出 20 元", entries: text.includes("__empty__") ? [] : [entry], warnings: [] };
      response.writeHead(200, { "Content-Type": "application/json" });
      response.end(JSON.stringify({ id: `resp_${randomUUID()}`, object: "response", created_at: Math.floor(Date.now() / 1000), status: "completed", model: "isolated-test-model", error: null, incomplete_details: null, output: [{ id: "msg_test", type: "message", role: "assistant", status: "completed", content: [{ type: "output_text", text: JSON.stringify(analysis), annotations: [] }] }] }));
    } catch { response.writeHead(400).end(); }
  });
  await new Promise((resolve, reject) => { server.once("error", reject); server.listen(0, "127.0.0.1", resolve); });
  return { url: `http://127.0.0.1:${server.address().port}/v1`, close: () => new Promise((resolve, reject) => { server.close((error) => error ? reject(error) : resolve()); server.closeAllConnections(); }) };
}
