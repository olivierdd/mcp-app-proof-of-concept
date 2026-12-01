export type DocumentStatus =
  | "draft"
  | "ready_for_review"
  | "reviewed"
  | "published";

export type Role = "analyst" | "manager" | "publisher";

export type DocumentType = "report" | "memo" | "policy" | "other";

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

const NEXT: Partial<Record<DocumentStatus, DocumentStatus>> = {
  draft: "ready_for_review",
  ready_for_review: "reviewed",
  reviewed: "published",
};

export function getNextStatus(status: DocumentStatus): DocumentStatus | null {
  return NEXT[status] ?? null;
}