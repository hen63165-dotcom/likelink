// An outside MCP client check (the official SDK's Streamable HTTP client, as an agent connects): initialize,
// notifications/initialized, tools/list, tools/call on each of the three tools without a key (the trial), then a
// fourth call that must hit the trial limit. Read only on the store: the trial answers from the cache. No key used.
// Usage: node scripts/ops/mcp-client-check.mjs [url]   (needs @modelcontextprotocol/sdk installed)
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

const url = new URL(process.argv[2] || "https://likelink.ai/mcp");
const client = new Client({ name: "likelink-outside-check", version: "1.0.0" });
const transport = new StreamableHTTPClientTransport(url);
const t0 = Date.now();
await client.connect(transport); // initialize + notifications/initialized
const info = client.getServerVersion();
const caps = client.getServerCapabilities();
console.log(`initialize ok: server=${info?.name} ${info?.version} protocol=${transport.protocolVersion || "?"} tools=${Boolean(caps?.tools)} (${Date.now() - t0} ms)`);
const { tools } = await client.listTools();
console.log(`tools/list: ${tools.map((t) => t.name).join(", ")}`);
for (const t of tools) console.log(`  ${t.name}: inputSchema=${JSON.stringify(t.inputSchema?.required || [])} desc=${(t.description || "").slice(0, 90)}`);
const calls = [
  ["get_daily_open_market_products", {}],
  ["check_product_saturation", { query: "moon lamp" }],
  ["verify_deal_authenticity", { item: "1005006861665924" }],
  ["get_daily_open_market_products", {}],
];
for (const [name, args] of calls) {
  try {
    const r = await client.callTool({ name, arguments: args });
    const text = (r.content || []).map((c) => c.text || "").join(" ");
    let body = null;
    try { body = JSON.parse(text); } catch { /* plain text */ }
    const hebrew = /[֐-׿]/.test(text);
    const keys = body ? Object.keys(body).slice(0, 12).join(",") : "";
    console.log(`tools/call ${name}: isError=${Boolean(r.isError)} hebrew=${hebrew} keys=[${keys}] ${text.slice(0, 260).replace(/\s+/g, " ")}`);
  } catch (e) { console.log(`tools/call ${name}: THREW ${e?.code ?? ""} ${String(e?.message || e).slice(0, 200)}`); }
}
await client.close();
