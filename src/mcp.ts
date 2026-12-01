import {
  EXTENSION_ID,
  registerAppResource,
  registerAppTool,
  RESOURCE_MIME_TYPE,
} from "@modelcontextprotocol/ext-apps/server";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import * as z from "zod/v4";
import {
  DOCUMENT_STATUSES,
  DOCUMENT_TYPES,
  ROLES,
  type Document,
  type DocumentStatus,
} from "./domain.js";
import { documentStore, DocumentWorkflowError } from "./store.js";

export const DOCUMENT_UI_URI = "ui://documents/mcp-app.html";

const roleSchema = z.enum(ROLES);
const statusSchema = z.enum(DOCUMENT_STATUSES);
const typeSchema = z.enum(DOCUMENT_TYPES);

const DIST_DIR = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
  "dist",
);

function formatDocument(doc: Document): string {
  return [
    `id: ${doc.id}`,
    `title: ${doc.title}`,
    `author: ${doc.author}`,
    `type: ${doc.type}`,
    `status: ${doc.status}`,
    `statusUpdatedAt: ${doc.statusUpdatedAt}`,
    `updatedAt: ${doc.updatedAt}`,
    `content: ${doc.content}`,
  ].join("\n");
}

function toolError(message: string) {
  return {
    isError: true as const,
    content: [{ type: "text" as const, text: message }],
  };
}

async function readUiHtml(): Promise<string> {
  for (const name of ["mcp-app.html", "index.html"]) {
    const filePath = path.join(DIST_DIR, name);
    try {
      return await fs.readFile(filePath, "utf-8");
    } catch {
      /* try next */
    }
  }
  return `<!DOCTYPE html><html><body><p>Run <code>pnpm build:ui</code> to build the MCP App UI.</p></body></html>`;
}

export function createMcpServer(): McpServer {
  const server = new McpServer(
    {
      name: "document-workflow-mcp",
      version: "1.0.0",
    },
    {
      capabilities: {
        extensions: {
          [EXTENSION_ID]: {
            mimeTypes: [RESOURCE_MIME_TYPE],
          },
        },
      },
    },
  );

  server.registerResource(
    "document",
    "document://{id}",
    {
      description: "JSON snapshot of a document in the workflow",
      mimeType: "application/json",
    },
    async (uri) => {
      const id = uri.hostname || uri.pathname.replace(/^\//, "");
      const doc = documentStore.get(id);
      if (!doc) {
        throw new Error(`Document not found: ${id}`);
      }
      return {
        contents: [
          {
            uri: uri.href,
            mimeType: "application/json",
            text: JSON.stringify(doc, null, 2),
          },
        ],
      };
    },
  );

  registerAppTool(
    server,
    "list_documents",
    {
      title: "List documents",
      description:
        "List documents, optionally filtered by status, type, or author.",
      inputSchema: z.object({
        status: statusSchema.optional(),
        type: typeSchema.optional(),
        author: z.string().optional(),
      }),
      _meta: { ui: { resourceUri: DOCUMENT_UI_URI } },
    },
    async (filter) => {
      const documents = documentStore.list(filter);
      const lines = documents.map(
        (d) => `- ${d.id}: ${d.title} [${d.status}] (${d.type}, ${d.author})`,
      );
      return {
        content: [
          {
            type: "text",
            text:
              documents.length > 0
                ? lines.join("\n")
                : "No documents match the filter.",
          },
        ],
        structuredContent: { documents, filter },
      };
    },
  );

  registerAppTool(
    server,
    "get_document",
    {
      title: "Get document",
      description: "Get a single document by id.",
      inputSchema: z.object({
        id: z.string().describe("Document id"),
      }),
      _meta: { ui: { resourceUri: DOCUMENT_UI_URI } },
    },
    async ({ id }) => {
      const doc = documentStore.get(id);
      if (!doc) {
        return toolError(`Document not found: ${id}`);
      }
      return {
        content: [{ type: "text", text: formatDocument(doc) }],
        structuredContent: { document: doc, selectedId: id },
      };
    },
  );

  registerAppTool(
    server,
    "show_document_workspace",
    {
      title: "Document workspace",
      description:
        "Open the interactive document workspace UI with optional filters.",
      inputSchema: z.object({
        status: statusSchema.optional(),
        type: typeSchema.optional(),
        author: z.string().optional(),
        selectedId: z.string().optional(),
      }),
      _meta: { ui: { resourceUri: DOCUMENT_UI_URI } },
    },
    async (args) => {
      const { selectedId, ...filter } = args;
      const documents = documentStore.list(filter);
      const selected = selectedId
        ? documentStore.get(selectedId)
        : documents[0];
      return {
        content: [
          {
            type: "text",
            text: `Document workspace: ${documents.length} document(s).${
              selected ? ` Selected: ${selected.title} (${selected.status}).` : ""
            }`,
          },
        ],
        structuredContent: {
          documents,
          filter,
          selectedId: selected?.id ?? selectedId ?? null,
          document: selected ?? null,
        },
      };
    },
  );

  server.registerTool(
    "create_document",
    {
      title: "Create document",
      description:
        "Create a new document in draft status (analyst role required).",
      inputSchema: {
        role: roleSchema,
        title: z.string().min(1),
        content: z.string(),
        author: z.string().min(1),
        type: typeSchema,
      },
    },
    async (input) => {
      try {
        const { role, ...data } = input;
        const doc = documentStore.create(role, data);
        return {
          content: [{ type: "text", text: `Created ${doc.id}: ${doc.title}` }],
          structuredContent: { document: doc },
        };
      } catch (e) {
        const msg =
          e instanceof DocumentWorkflowError ? e.message : String(e);
        return toolError(msg);
      }
    },
  );

  server.registerTool(
    "update_document",
    {
      title: "Update document",
      description:
        "Update title, content, author, or type while document is editable (analyst).",
      inputSchema: {
        role: roleSchema,
        id: z.string(),
        title: z.string().min(1).optional(),
        content: z.string().optional(),
        author: z.string().min(1).optional(),
        type: typeSchema.optional(),
      },
    },
    async (input) => {
      try {
        const { role, id, ...patch } = input;
        const doc = documentStore.update(role, id, patch);
        return {
          content: [{ type: "text", text: formatDocument(doc) }],
          structuredContent: { document: doc },
        };
      } catch (e) {
        const msg =
          e instanceof DocumentWorkflowError ? e.message : String(e);
        return toolError(msg);
      }
    },
  );

  server.registerTool(
    "delete_document",
    {
      title: "Delete document",
      description: "Delete a draft document (analyst only).",
      inputSchema: {
        role: roleSchema,
        id: z.string(),
      },
    },
    async ({ role, id }) => {
      try {
        const doc = documentStore.delete(role, id);
        return {
          content: [{ type: "text", text: `Deleted document ${doc.id}.` }],
          structuredContent: { deletedId: id },
        };
      } catch (e) {
        const msg =
          e instanceof DocumentWorkflowError ? e.message : String(e);
        return toolError(msg);
      }
    },
  );

  server.registerTool(
    "transition_document",
    {
      title: "Transition document status",
      description:
        "Advance workflow: draft→ready_for_review (analyst), ready_for_review→reviewed (manager), reviewed→published (publisher).",
      inputSchema: {
        role: roleSchema,
        id: z.string(),
        to: statusSchema,
      },
    },
    async ({ role, id, to }) => {
      try {
        const doc = documentStore.transition(role, id, to as DocumentStatus);
        return {
          content: [
            {
              type: "text",
              text: `Document ${doc.id} is now "${doc.status}" (at ${doc.statusUpdatedAt}).`,
            },
          ],
          structuredContent: { document: doc },
        };
      } catch (e) {
        const msg =
          e instanceof DocumentWorkflowError ? e.message : String(e);
        return toolError(msg);
      }
    },
  );

  registerAppResource(
    server,
    "Document workspace UI",
    DOCUMENT_UI_URI,
    { description: "Interactive UI for document workflow" },
    async () => {
      const html = await readUiHtml();
      return {
        contents: [
          {
            uri: DOCUMENT_UI_URI,
            mimeType: RESOURCE_MIME_TYPE,
            text: html,
            _meta: {
              ui: {
                csp: {
                  resourceDomains: [
                    "https://unpkg.com",
                    "https://fonts.googleapis.com",
                    "https://fonts.gstatic.com",
                  ],
                },
              },
            },
          },
        ],
      };
    },
  );

  return server;
}