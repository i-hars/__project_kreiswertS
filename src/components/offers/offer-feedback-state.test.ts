import { describe, expect, it } from "vitest";
import { feedbackAt, publishedFeedback, savedFeedback } from "./offer-feedback-state";

const draft = { id: 12, mode: "create", target: "draft", status: "draft" } as const;

describe("confirmed offer feedback", () => {
  it("shows a new draft at the edit header and later saves beside the controls", () => {
    const first = savedFeedback(draft);
    expect(first).toEqual({ path: "/my-offers/12/edit", placement: "header", kind: "draftSaved" });
    expect(savedFeedback({ ...draft, mode: "edit" })).toEqual({ ...first, placement: "controls" });
  });

  it.each(["active", "expired"] as const)("does not imply publication when editing an %s offer", (status) => {
    expect(savedFeedback({ ...draft, mode: "edit", status }).kind).toBe("changesSaved");
  });

  it("distinguishes preview from publication", () => {
    expect(savedFeedback({ ...draft, target: "preview" })).toEqual({
      path: "/my-offers/12/preview", placement: "header", kind: "draftSaved",
    });
    expect(publishedFeedback(12)).toEqual({ path: "/offers/12", placement: "header", kind: "published" });
  });

  it("keeps a failed photo upload on edit even when preview was requested", () => {
    const result = savedFeedback({ ...draft, target: "preview", photoFailure: "upload" });
    expect(result).toEqual({ path: "/my-offers/12/edit", placement: "header", kind: "photoFailed" });
  });

  it.each([["upload", "photoRetry"], ["remove", "photoRemovalFailed"]] as const)("supports retry after failed photo %s", (photoFailure, kind) => {
    expect(savedFeedback({ ...draft, mode: "edit", photoFailure })).toEqual({
      path: "/my-offers/12/edit", placement: "controls", kind,
    });
  });

  it("retains feedback across a refresh but drops it on departure", () => {
    const event = publishedFeedback(12);
    expect(feedbackAt(event, "/offers/12")).toBe(event);
    const cleared = feedbackAt(event, "/offers/13");
    expect(cleared).toBeNull();
    expect(feedbackAt(cleared, "/offers/12")).toBeNull();
  });

  it("cannot generate a success from a URL alone", () => {
    expect(feedbackAt(null, "/my-offers/12/edit?saved=1")).toBeNull();
  });
});
