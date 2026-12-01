import { createMcpExpressApp } from "@modelcontextprotocol/sdk/server/express.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { createMcpServer } from "./mcp.js";

const app = createMcpExpressApp();

app.post("/mcp", async (req, res) => {
  const server = createMcpServer();
  const transport = new StreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
  });
  res.on("close", () => {
    void transport.close();
    void server.close();
  });
  await server.connect(transport);
  await transport.handleRequest(req, res, req.body);
});

const notAllowed = (_req: unknown, res: { status: (n: number) => { json: (b: unknown) => void } }) =>
  res
    .status(405)
    .json({
      jsonrpc: "2.0",
      error: { code: -32000, message: "Method not allowed." },
      id: null,
    });

app.get("/mcp", notAllowed);
app.delete("/mcp", notAllowed);

const PORT = Number(process.env.PORT ?? 3000);

app.listen(PORT, "127.0.0.1", (err?: Error) => {
  if (err) {
    console.error(`Failed to listen on ${PORT}: ${err.message}`);
    process.exit(1);
  }
  console.log(
    `document-workflow MCP server listening on http://127.0.0.1:${PORT}/mcp`,
  );
});