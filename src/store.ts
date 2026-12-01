import {
  checkCreate,
  checkDelete,
  checkMetadataEdit,
  checkTransition,
  type Document,
  type DocumentStatus,
  type DocumentType,
  type DocumentUpdateInput,
  type ListDocumentsFilter,
  type Role,
} from "./domain.js";
import { createSeedDocuments } from "./seed.js";

export class DocumentWorkflowError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "DocumentWorkflowError";
  }
}

function nowIso(): string {
  return new Date().toISOString();
}

export class DocumentStore {
  private documents = new Map<string, Document>();

  constructor(seed = true) {
    if (seed) {
      const t = nowIso();
      for (const doc of createSeedDocuments(t)) {
        this.documents.set(doc.id, doc);
      }
    }
  }

  list(filter: ListDocumentsFilter = {}): Document[] {
    let result = [...this.documents.values()];
    if (filter.status) {
      result = result.filter((d) => d.status === filter.status);
    }
    if (filter.type) {
      result = result.filter((d) => d.type === filter.type);
    }
    if (filter.author) {
      const q = filter.author.toLowerCase();
      result = result.filter((d) => d.author.toLowerCase().includes(q));
    }
    return result.sort((a, b) => a.title.localeCompare(b.title));
  }

  get(id: string): Document | undefined {
    return this.documents.get(id);
  }

  getOrThrow(id: string): Document {
    const doc = this.get(id);
    if (!doc) {
      throw new DocumentWorkflowError(`Document not found: ${id}`);
    }
    return doc;
  }

  create(
    role: Role,
    input: {
      title: string;
      content: string;
      author: string;
      type: DocumentType;
    },
  ): Document {
    const err = checkCreate(role);
    if (err) throw new DocumentWorkflowError(err);
    const t = nowIso();
    const doc: Document = {
      id: `doc-${crypto.randomUUID().slice(0, 8)}`,
      title: input.title,
      content: input.content,
      author: input.author,
      type: input.type,
      status: "draft",
      statusUpdatedAt: t,
      updatedAt: t,
    };
    this.documents.set(doc.id, doc);
    return doc;
  }

  update(
    role: Role,
    id: string,
    patch: DocumentUpdateInput,
  ): Document {
    const doc = this.getOrThrow(id);
    const err = checkMetadataEdit(doc.status, role);
    if (err) throw new DocumentWorkflowError(err);
    const t = nowIso();
    const updated: Document = {
      ...doc,
      ...patch,
      updatedAt: t,
    };
    this.documents.set(id, updated);
    return updated;
  }

  delete(role: Role, id: string): Document {
    const doc = this.getOrThrow(id);
    const err = checkDelete(doc.status, role);
    if (err) throw new DocumentWorkflowError(err);
    this.documents.delete(id);
    return doc;
  }

  transition(
    role: Role,
    id: string,
    to: DocumentStatus,
  ): Document {
    const doc = this.getOrThrow(id);
    const result = checkTransition(doc.status, to, role);
    if (!result.ok) {
      throw new DocumentWorkflowError(result.message);
    }
    const t = nowIso();
    const updated: Document = {
      ...doc,
      status: result.to,
      statusUpdatedAt: t,
      updatedAt: t,
    };
    this.documents.set(id, updated);
    return updated;
  }
}

/** Shared in-memory store across HTTP requests and stdio sessions. */
export const documentStore = new DocumentStore();