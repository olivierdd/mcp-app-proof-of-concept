export const DOCUMENT_STATUSES = [
  "draft",
  "ready_for_review",
  "reviewed",
  "published",
] as const;

export type DocumentStatus = (typeof DOCUMENT_STATUSES)[number];

export const ROLES = ["analyst", "manager", "publisher"] as const;
export type Role = (typeof ROLES)[number];

export const DOCUMENT_TYPES = ["report", "memo", "policy", "other"] as const;
export type DocumentType = (typeof DOCUMENT_TYPES)[number];

export type Document = {
  id: string;
  title: string;
  content: string;
  author: string;
  type: DocumentType;
  status: DocumentStatus;
  statusUpdatedAt: string;
  updatedAt: string;
};

export type DocumentUpdateInput = Partial<
  Pick<Document, "title" | "content" | "author" | "type">
>;

export type ListDocumentsFilter = {
  status?: DocumentStatus;
  type?: DocumentType;
  author?: string;
};

const NEXT_STATUS: Partial<Record<DocumentStatus, DocumentStatus>> = {
  draft: "ready_for_review",
  ready_for_review: "reviewed",
  reviewed: "published",
};

const TRANSITION_ROLE: Record<
  `${DocumentStatus}->${DocumentStatus}`,
  Role
> = {
  "draft->ready_for_review": "analyst",
  "ready_for_review->reviewed": "manager",
  "reviewed->published": "publisher",
};

export function getNextStatus(status: DocumentStatus): DocumentStatus | null {
  return NEXT_STATUS[status] ?? null;
}

export function isMetadataEditable(status: DocumentStatus): boolean {
  return status === "draft" || status === "ready_for_review";
}

export type TransitionCheck =
  | { ok: true; to: DocumentStatus }
  | { ok: false; message: string };

export function checkTransition(
  from: DocumentStatus,
  to: DocumentStatus,
  role: Role,
): TransitionCheck {
  const next = getNextStatus(from);
  if (!next) {
    return { ok: false, message: `Document in "${from}" cannot be advanced further.` };
  }
  if (to !== next) {
    return {
      ok: false,
      message: `Invalid transition from "${from}" to "${to}". Next allowed state is "${next}".`,
    };
  }
  const key = `${from}->${to}` as keyof typeof TRANSITION_ROLE;
  const requiredRole = TRANSITION_ROLE[key];
  if (requiredRole !== role) {
    return {
      ok: false,
      message: `Role "${role}" cannot move "${from}" → "${to}". Required role: "${requiredRole}".`,
    };
  }
  return { ok: true, to };
}

export function checkDelete(status: DocumentStatus, role: Role): string | null {
  if (role !== "analyst") {
    return `Only analysts can delete documents (current role: "${role}").`;
  }
  if (status !== "draft") {
    return `Only draft documents can be deleted (current status: "${status}").`;
  }
  return null;
}

export function checkMetadataEdit(
  status: DocumentStatus,
  role: Role,
): string | null {
  if (role !== "analyst") {
    return `Only analysts can edit metadata (current role: "${role}").`;
  }
  if (!isMetadataEditable(status)) {
    return `Metadata cannot be edited when status is "${status}".`;
  }
  return null;
}

export function checkCreate(role: Role): string | null {
  if (role !== "analyst") {
    return `Only analysts can create documents (current role: "${role}").`;
  }
  return null;
}