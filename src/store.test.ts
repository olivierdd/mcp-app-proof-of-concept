import { describe, expect, it } from "vitest";
import { DocumentStore, DocumentWorkflowError } from "./store.js";

describe("DocumentStore", () => {
  it("runs full workflow", () => {
    const store = new DocumentStore(false);
    const doc = store.create("analyst", {
      title: "Test",
      content: "Body",
      author: "A",
      type: "memo",
    });
    expect(doc.status).toBe("draft");

    store.update("analyst", doc.id, { title: "Test v2" });
    const ready = store.transition("analyst", doc.id, "ready_for_review");
    expect(ready.status).toBe("ready_for_review");

    const reviewed = store.transition("manager", doc.id, "reviewed");
    expect(reviewed.status).toBe("reviewed");

    const published = store.transition("publisher", doc.id, "published");
    expect(published.status).toBe("published");
  });

  it("throws on wrong role", () => {
    const store = new DocumentStore(false);
    const doc = store.create("analyst", {
      title: "X",
      content: "Y",
      author: "Z",
      type: "other",
    });
    expect(() =>
      store.transition("manager", doc.id, "ready_for_review"),
    ).toThrow(DocumentWorkflowError);
  });
});