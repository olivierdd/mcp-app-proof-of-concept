# Document Workflow MCP App (PoC)

Proof of concept: an in-memory **document workflow** backend exposed as an MCP server, plus an **MCP App** UI for Claude Desktop.

## Workflow

Statuses advance in order:

`draft` → `ready_for_review` → `reviewed` → `published`

| Transition | Role |
|------------|------|
| draft → ready_for_review | analyst |
| ready_for_review → reviewed | manager |
| reviewed → published | publisher |

Each mutating tool takes a `role` argument (`analyst` | `manager` | `publisher`). This is demo auth, not real identity.

Documents carry metadata: **author**, **type** (`report` | `memo` | `policy` | `other`), **status**, and **statusUpdatedAt**.

## Prerequisites

- Node.js 20+
- pnpm

## Setup

```bash
pnpm install
pnpm build    # Vite UI → dist/mcp-app.html (inlined)
```

## Run the server

**Streamable HTTP** (default, port **3000**):

```bash
pnpm start
# http://127.0.0.1:3000/mcp
```

**stdio** (Claude Desktop local config):

```bash
pnpm start:stdio
```

## MCP tools

| Tool | Notes |
|------|--------|
| `show_document_workspace` | Opens the MCP App UI (preferred for Desktop) |
| `list_documents` | Filter by status / type / author; includes UI |
| `get_document` | Single document; includes UI |
| `create_document` | Analyst only; starts as `draft` |
| `update_document` | Analyst; only in `draft` or `ready_for_review` |
| `delete_document` | Analyst; `draft` only |
| `transition_document` | Role-gated next status |

Text-only hosts (e.g. **Claude Code**) can call all tools; they receive `content` text and/or `structuredContent` JSON. **Claude Desktop** renders the interactive UI for tools linked to `ui://documents/mcp-app.html`.

## Resources

- `ui://documents/mcp-app.html` — MCP App HTML
- `document://{id}` — JSON snapshot of a document

## Claude Desktop

### Option A: stdio (local, no tunnel)

Run from the project root first:

```bash
cd /Users/olivierdedecker/Development/mcp-app-proof-of-concept
pnpm install
pnpm approve-builds   # allow esbuild if pnpm asks
pnpm build
```

Claude Desktop’s extension UI often **does not apply** `cwd`. If `pnpm` starts in your home directory, you see `Command "start:stdio" not found` (`ERR_PNPM_RECURSIVE_EXEC_FIRST_FAIL`). Use a shell wrapper that `cd`s into the repo (recommended):

```json
{
  "mcpServers": {
    "document-workflow": {
      "command": "/bin/sh",
      "args": [
        "-c",
        "cd /Users/olivierdedecker/Development/mcp-app-proof-of-concept && exec pnpm run stdio"
      ]
    }
  }
}
```

In **Settings → Desktop app → Extensions**, add a custom MCP server with:

| Field | Value |
|-------|--------|
| Command | `/bin/sh` |
| Arguments | `-c` and `cd /Users/olivierdedecker/Development/mcp-app-proof-of-concept && exec pnpm run stdio` as one line (or paste the JSON block above if your build supports it) |

**Alternative** (no pnpm script lookup; still requires `cd` or correct working directory in the UI):

```json
{
  "mcpServers": {
    "document-workflow": {
      "command": "/Users/olivierdedecker/Development/mcp-app-proof-of-concept/node_modules/.bin/tsx",
      "args": ["/Users/olivierdedecker/Development/mcp-app-proof-of-concept/src/stdio.ts"],
      "cwd": "/Users/olivierdedecker/Development/mcp-app-proof-of-concept"
    }
  }
}
```

If you use `command: pnpm` with `args: ["run", "stdio"]`, you must set **working directory** to `/Users/olivierdedecker/Development/mcp-app-proof-of-concept` in the extension form; `args: ["start:stdio"]` alone is not valid for pnpm (use `pnpm run start:stdio` or `pnpm run stdio`).

### Option B: HTTP

Expose `http://127.0.0.1:3000/mcp` via a tunnel if you use a **remote** custom connector on claude.ai. For purely local Desktop, stdio is simpler.

## Demo script (Claude Desktop)

After any code or UI change, run **`pnpm build`**, then **toggle the extension off/on** (or restart Claude Desktop) so the server serves fresh `dist/mcp-app.html`.

1. Ask: *“Use show_document_workspace to open the document workspace.”*
2. In the UI, switch **Role** to **Analyst**, edit a draft, advance to **ready_for_review**.
3. Switch to **Manager**, open the same doc, advance to **reviewed**.
4. Switch to **Publisher**, advance to **published**.
5. Try a wrong role (e.g. publisher on a draft) — the server returns a clear error.

## Verify without a host

```bash
pnpm start &
curl -sS -X POST http://127.0.0.1:3000/mcp \
  -H 'Content-Type: application/json' \
  -H 'Accept: application/json, text/event-stream' \
  -d '{"jsonrpc":"2.0","id":1,"method":"tools/list","params":{}}'
```

Optional: [MCP Inspector](https://modelcontextprotocol.io/docs/tools/inspector).

## Tests

```bash
pnpm test
```

## Troubleshooting: tools work but no UI

If Claude describes documents in text but you see **no interactive panel**:

1. **Rebuild the UI** — the host loads HTML from `resources/read`, not your source files:
   ```bash
   cd /Users/olivierdedecker/Development/mcp-app-proof-of-concept
   pnpm build
   ```
2. **Restart the MCP server** in Claude (disable and re-enable the `document-workflow` extension).
3. Call a UI-linked tool again: `show_document_workspace`, `list_documents`, or `get_document`. The workspace should appear **inline in the chat** (scroll if needed; some hosts also offer a fullscreen control on the tool block).
4. **Host support** — MCP Apps render in **Claude Desktop** and **claude.ai** with a compatible build. Terminal agents (**Claude Code**) only show text/`structuredContent`, not the iframe UI.
5. A broken bundle (invalid HTML) silently prevents rendering. After `pnpm build`, `dist/mcp-app.html` should be ~15 KB with a single `<!DOCTYPE html>` at the top.

If it still fails, open extension logs and check for `resources/read` errors for `ui://documents/mcp-app.html`.

## Project layout

- `src/` — domain, store, MCP registration, HTTP + stdio entrypoints
- `ui/` — MCP App iframe UI (`App` from `@modelcontextprotocol/ext-apps`)
- `dist/mcp-app.html` — single-file UI served as MCP resource