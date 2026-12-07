// Servidor MCP mínimo (Streamable HTTP, sin estado) para conectar la app con Claude como «conector personalizado».
// Claude envía JSON-RPC por POST; se responde JSON. Sin SSE: GET devuelve 405, como permite la especificación.
// La autenticación (token en la URL o en la cabecera Authorization) la hace quien llama a handleMcp.
const VERSIONS = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"];
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "Content-Type, Authorization, Mcp-Session-Id, Mcp-Protocol-Version", "Access-Control-Allow-Methods": "POST, GET, OPTIONS" };
const out = (body, status = 200) => new Response(body == null ? null : JSON.stringify(body), { status, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...CORS } });

export class ToolError extends Error {}

export async function handleMcp(req, server) {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  if (req.method !== "POST") return out({ jsonrpc: "2.0", id: null, error: { code: -32000, message: "Usa POST." } }, 405);
  let body;
  try { body = await req.json(); } catch { return out({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "JSON no válido." } }, 400); }
  const list = Array.isArray(body) ? body : [body];
  const replies = [];
  for (const msg of list) { const r = await one(msg, server); if (r) replies.push(r); }
  if (!replies.length) return new Response(null, { status: 202, headers: CORS });
  return out(Array.isArray(body) ? replies : replies[0]);
}

async function one(msg, server) {
  if (!msg || typeof msg !== "object" || msg.jsonrpc !== "2.0") return { jsonrpc: "2.0", id: msg?.id ?? null, error: { code: -32600, message: "Petición no válida." } };
  const isNote = msg.id === undefined || msg.id === null;
  if (!msg.method) return null; // respuesta del cliente: nada que hacer
  const ok = (result) => (isNote ? null : { jsonrpc: "2.0", id: msg.id, result });
  const bad = (code, message) => (isNote ? null : { jsonrpc: "2.0", id: msg.id, error: { code, message } });
  const p = msg.params || {};
  switch (msg.method) {
    case "initialize":
      return ok({
        protocolVersion: VERSIONS.includes(p.protocolVersion) ? p.protocolVersion : VERSIONS[1],
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: server.name, title: server.title || server.name, version: server.version || "1.0.0" },
        instructions: server.instructions || "",
      });
    case "ping": return ok({});
    case "tools/list":
      return ok({ tools: server.tools.map((t) => ({ name: t.name, title: t.title, description: t.description, inputSchema: t.inputSchema || { type: "object", properties: {} }, annotations: t.annotations })) });
    case "tools/call": {
      const t = server.tools.find((x) => x.name === p.name);
      if (!t) return bad(-32602, `Herramienta desconocida: ${p.name}`);
      try {
        const res = await t.run(p.arguments || {});
        const text = typeof res === "string" ? res : JSON.stringify(res, null, 1);
        return ok({ content: [{ type: "text", text }], isError: false });
      } catch (e) {
        if (!(e instanceof ToolError)) console.error("mcp", p.name, e);
        return ok({ content: [{ type: "text", text: e instanceof ToolError ? e.message : "No se pudo completar: " + (e.message || "error interno") }], isError: true });
      }
    }
    default:
      if (msg.method.startsWith("notifications/")) return null;
      return bad(-32601, `Método no soportado: ${msg.method}`);
  }
}

// Token en la URL (/mcp/<token>) o en «Authorization: Bearer <token>».
export function tokenOf(req) {
  const a = (req.headers.get("authorization") || "").match(/^Bearer\s+(\S+)/i);
  if (a) return a[1];
  const seg = new URL(req.url).pathname.split("/").filter(Boolean);
  return seg.length >= 2 ? decodeURIComponent(seg[seg.length - 1]) : "";
}
