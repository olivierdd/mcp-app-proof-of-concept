import type { Document } from "./domain.js";

export function createSeedDocuments(now: string): Document[] {
  return [
    {
      id: "doc-001",
      title: "Q1 Market Outlook",
      content: "Preliminary analysis of market trends for Q1.",
      author: "Jordan Lee",
      type: "report",
      status: "draft",
      statusUpdatedAt: now,
      updatedAt: now,
    },
    {
      id: "doc-002",
      title: "Expense Policy Update",
      content: "Updated reimbursement rules for international travel.",
      author: "Sam Rivera",
      type: "policy",
      status: "ready_for_review",
      statusUpdatedAt: now,
      updatedAt: now,
    },
    {
      id: "doc-003",
      title: "Product Launch Memo",
      content: "Internal memo on the upcoming product launch timeline.",
      author: "Alex Kim",
      type: "memo",
      status: "reviewed",
      statusUpdatedAt: now,
      updatedAt: now,
    },
  ];
}