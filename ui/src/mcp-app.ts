const { App } = await import(/* @vite-ignore */ __EXT_APPS_CDN__);

import {
  getNextStatus,
  type Document,
  type DocumentStatus,
  type DocumentType,
  type Role,
} from "./types.js";

type WorkspacePayload = {
  documents?: Document[];
  document?: Document | null;
  selectedId?: string | null;
};

const app = new App({ name: "Document Workflow", version: "1.0.0" });

const listEl = document.getElementById("doc-list")!;
const detailEl = document.getElementById("detail")!;
const errorEl = document.getElementById("dw-error")!;
const filterStatus = document.getElementById("filter-status") as HTMLSelectElement;
const filterType = document.getElementById("filter-type") as HTMLSelectElement;

let documents: Document[] = [];
let selectedId: string | null = null;

function getRole(): Role {
  const el = document.querySelector<HTMLInputElement>(
    'input[name="role"]:checked',
  );
  return (el?.value as Role) ?? "analyst";
}

function showError(message: string | null) {
  if (!message) {
    errorEl.hidden = true;
    errorEl.textContent = "";
    return;
  }
  errorEl.hidden = false;
  errorEl.textContent = message;
}

function toolText(result: {
  content?: Array<{ type: string; text?: string }>;
  isError?: boolean;
}) {
  const text = result.content?.find((c) => c.type === "text")?.text ?? "";
  if (result.isError) {
    throw new Error(text || "Tool call failed");
  }
}

function mergeDocument(updated: Document) {
  const idx = documents.findIndex((d) => d.id === updated.id);
  if (idx >= 0) {
    documents[idx] = updated;
  } else {
    documents.push(updated);
  }
  selectedId = updated.id;
  renderList();
  renderDetail();
}

function applyPayload(payload: WorkspacePayload) {
  if (payload.documents) {
    documents = payload.documents;
  }
  if (payload.selectedId) {
    selectedId = payload.selectedId;
  } else if (payload.document) {
    selectedId = payload.document.id;
    mergeDocument(payload.document);
    return;
  }
  if (selectedId && !documents.some((d) => d.id === selectedId)) {
    selectedId = documents[0]?.id ?? null;
  }
  renderList();
  renderDetail();
}

function renderList() {
  listEl.replaceChildren();
  for (const doc of documents) {
    const li = document.createElement("li");
    const btn = document.createElement("button");
    btn.type = "button";
    btn.setAttribute("aria-current", doc.id === selectedId ? "true" : "false");
    btn.innerHTML = `<span class="dw-list-title">${escapeHtml(doc.title)}</span><span class="dw-badge badge-${doc.status}">${doc.status}</span>`;
    btn.addEventListener("click", () => {
      selectedId = doc.id;
      renderList();
      renderDetail();
    });
    li.append(btn);
    listEl.append(li);
  }
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function escapeAttr(s: string): string {
  return escapeHtml(s).replace(/"/g, "&quot;");
}

function currentDoc(): Document | undefined {
  return documents.find((d) => d.id === selectedId);
}

function renderDetail() {
  const doc = currentDoc();
  if (!doc) {
    detailEl.innerHTML = `<p class="dw-empty">Select a document or refresh the list.</p>`;
    return;
  }

  const role = getRole();
  const next = getNextStatus(doc.status);
  const editable =
    role === "analyst" &&
    (doc.status === "draft" || doc.status === "ready_for_review");
  const canDelete = role === "analyst" && doc.status === "draft";
  const canTransition =
    next !== null &&
    ((next === "ready_for_review" && role === "analyst") ||
      (next === "reviewed" && role === "manager") ||
      (next === "published" && role === "publisher"));

  detailEl.innerHTML = `
    <h2 class="dw-detail-title">${escapeHtml(doc.title)}</h2>
    <p class="dw-status-times">Status <span class="dw-badge badge-${doc.status}">${doc.status}</span> · updated ${formatTime(doc.statusUpdatedAt)}</p>
    <div id="detail-fields"></div>
    <div class="dw-actions">
      ${
        canTransition
          ? `<button type="button" id="btn-advance" class="dw-btn dw-btn-primary">Advance to ${next}</button>`
          : ""
      }
      ${editable ? `<button type="button" id="btn-save" class="dw-btn dw-btn-primary">Save changes</button>` : ""}
      ${canDelete ? `<button type="button" id="btn-delete" class="dw-btn dw-btn-danger">Delete draft</button>` : ""}
    </div>
  `;

  const fields = detailEl.querySelector("#detail-fields")!;
  fields.innerHTML = `
    <div class="dw-meta-row">
      <label>Author
        <input type="text" id="field-author" value="${escapeAttr(doc.author)}" ${editable ? "" : "readonly"} />
      </label>
      <label>Type
        <select id="field-type" ${editable ? "" : "disabled"}>
          ${typeOptions(doc.type)}
        </select>
      </label>
    </div>
    <label>Title
      <input type="text" id="field-title" style="width:100%;margin-bottom:8px" value="${escapeAttr(doc.title)}" ${editable ? "" : "readonly"} />
    </label>
    <label>Content
      <textarea id="field-content" class="dw-content" ${editable ? "" : "readonly"}>${escapeHtml(doc.content)}</textarea>
    </label>
  `;

  detailEl.querySelector("#btn-advance")?.addEventListener("click", () =>
    void advance(doc, next!),
  );
  detailEl.querySelector("#btn-save")?.addEventListener("click", () =>
    void save(doc.id),
  );
  detailEl.querySelector("#btn-delete")?.addEventListener("click", () =>
    void removeDoc(doc.id),
  );
}

function typeOptions(selected: DocumentType): string {
  const types: DocumentType[] = ["report", "memo", "policy", "other"];
  return types
    .map(
      (t) =>
        `<option value="${t}" ${t === selected ? "selected" : ""}>${t}</option>`,
    )
    .join("");
}

function formatTime(iso: string): string {
  try {
    return new Date(iso).toLocaleString();
  } catch {
    return iso;
  }
}

function filterArgs() {
  return {
    status: filterStatus.value
      ? (filterStatus.value as DocumentStatus)
      : undefined,
    type: filterType.value ? (filterType.value as DocumentType) : undefined,
  };
}

async function refreshList() {
  showError(null);
  try {
    const result = await app.callServerTool({
      name: "list_documents",
      arguments: filterArgs(),
    });
    toolText(result);
    applyPayload((result.structuredContent as WorkspacePayload) ?? {});
  } catch (e) {
    showError(e instanceof Error ? e.message : String(e));
  }
}

async function advance(doc: Document, to: DocumentStatus) {
  showError(null);
  try {
    const result = await app.callServerTool({
      name: "transition_document",
      arguments: { role: getRole(), id: doc.id, to },
    });
    toolText(result);
    const sc = result.structuredContent as { document?: Document };
    if (sc.document) mergeDocument(sc.document);
  } catch (e) {
    showError(e instanceof Error ? e.message : String(e));
  }
}

async function save(id: string) {
  showError(null);
  const title = (detailEl.querySelector("#field-title") as HTMLInputElement)
    .value;
  const content = (detailEl.querySelector("#field-content") as HTMLTextAreaElement)
    .value;
  const author = (detailEl.querySelector("#field-author") as HTMLInputElement)
    .value;
  const type = (detailEl.querySelector("#field-type") as HTMLSelectElement)
    .value as DocumentType;
  try {
    const result = await app.callServerTool({
      name: "update_document",
      arguments: { role: getRole(), id, title, content, author, type },
    });
    toolText(result);
    const sc = result.structuredContent as { document?: Document };
    if (sc.document) mergeDocument(sc.document);
  } catch (e) {
    showError(e instanceof Error ? e.message : String(e));
  }
}

async function removeDoc(id: string) {
  showError(null);
  try {
    const result = await app.callServerTool({
      name: "delete_document",
      arguments: { role: getRole(), id },
    });
    toolText(result);
    documents = documents.filter((d) => d.id !== id);
    selectedId = documents[0]?.id ?? null;
    renderList();
    renderDetail();
  } catch (e) {
    showError(e instanceof Error ? e.message : String(e));
  }
}

const newDraftDialog = document.getElementById(
  "new-draft-dialog",
) as HTMLDialogElement;
const newDraftForm = document.getElementById("new-draft-form") as HTMLFormElement;
const newDraftTitle = document.getElementById(
  "new-draft-title",
) as HTMLInputElement;

function openNewDraftDialog() {
  showError(null);
  if (getRole() !== "analyst") {
    showError("Switch to Analyst role to create a new draft.");
    return;
  }
  newDraftTitle.value = "";
  newDraftDialog.showModal();
  queueMicrotask(() => newDraftTitle.focus());
}

async function submitNewDraft(event: SubmitEvent) {
  event.preventDefault();
  const title = (
    document.getElementById("new-draft-title") as HTMLInputElement
  ).value.trim();
  const author = (
    document.getElementById("new-draft-author") as HTMLInputElement
  ).value.trim();
  const type = (document.getElementById("new-draft-type") as HTMLSelectElement)
    .value as DocumentType;
  const content = (
    document.getElementById("new-draft-content") as HTMLTextAreaElement
  ).value;
  if (!title || !author) return;

  newDraftDialog.close();
  showError(null);
  try {
    const result = await app.callServerTool({
      name: "create_document",
      arguments: {
        role: getRole(),
        title,
        content,
        author,
        type,
      },
    });
    toolText(result);
    const sc = result.structuredContent as { document?: Document };
    if (sc.document) {
      filterStatus.value = "";
      filterType.value = "";
      documents.push(sc.document);
      selectedId = sc.document.id;
      renderList();
      renderDetail();
    }
  } catch (e) {
    showError(e instanceof Error ? e.message : String(e));
  }
}

app.ontoolresult = (result) => {
  applyPayload((result.structuredContent as WorkspacePayload) ?? {});
};

app.ontoolinput = (input) => {
  const args = input.arguments as Record<string, unknown> | undefined;
  if (args?.status && typeof args.status === "string") {
    filterStatus.value = args.status;
  }
  if (args?.type && typeof args.type === "string") {
    filterType.value = args.type;
  }
};

filterStatus.addEventListener("change", () => {
  void refreshList();
});
filterType.addEventListener("change", () => {
  void refreshList();
});

document.getElementById("btn-refresh")!.addEventListener("click", () => {
  void refreshList();
});
document.getElementById("btn-new")!.addEventListener("click", () => {
  openNewDraftDialog();
});
newDraftForm.addEventListener("submit", (e) => {
  void submitNewDraft(e);
});
document.getElementById("new-draft-cancel")!.addEventListener("click", () => {
  newDraftDialog.close();
});
document.querySelectorAll('input[name="role"]').forEach((el) => {
  el.addEventListener("change", () => renderDetail());
});

void app.connect();