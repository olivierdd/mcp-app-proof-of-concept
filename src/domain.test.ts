import { describe, expect, it } from "vitest";
import {
  checkCreate,
  checkDelete,
  checkMetadataEdit,
  checkTransition,
  getNextStatus,
} from "./domain.js";

describe("status transitions", () => {
  it("defines the linear workflow", () => {
    expect(getNextStatus("draft")).toBe("ready_for_review");
    expect(getNextStatus("ready_for_review")).toBe("reviewed");
    expect(getNextStatus("reviewed")).toBe("published");
    expect(getNextStatus("published")).toBeNull();
  });

  it("allows analyst to submit draft", () => {
    const r = checkTransition("draft", "ready_for_review", "analyst");
    expect(r.ok).toBe(true);
  });

  it("rejects manager on draft", () => {
    const r = checkTransition("draft", "ready_for_review", "manager");
    expect(r.ok).toBe(false);
  });

  it("allows manager to review", () => {
    const r = checkTransition("ready_for_review", "reviewed", "manager");
    expect(r.ok).toBe(true);
  });

  it("allows publisher to publish", () => {
    const r = checkTransition("reviewed", "published", "publisher");
    expect(r.ok).toBe(true);
  });

  it("rejects skipping states", () => {
    const r = checkTransition("draft", "reviewed", "manager");
    expect(r.ok).toBe(false);
  });
});

describe("permissions", () => {
  it("only analyst creates", () => {
    expect(checkCreate("analyst")).toBeNull();
    expect(checkCreate("manager")).not.toBeNull();
  });

  it("metadata editable in draft and ready_for_review", () => {
    expect(checkMetadataEdit("draft", "analyst")).toBeNull();
    expect(checkMetadataEdit("reviewed", "analyst")).not.toBeNull();
  });

  it("delete only draft as analyst", () => {
    expect(checkDelete("draft", "analyst")).toBeNull();
    expect(checkDelete("ready_for_review", "analyst")).not.toBeNull();
    expect(checkDelete("draft", "manager")).not.toBeNull();
  });
});