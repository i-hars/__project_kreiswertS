import type { OfferDisplayStatus } from "@/server/domain/status";
import { editOfferPath, offerPath, previewOfferPath } from "@/components/layout/links";

export type OfferFeedback = {
  path: string;
  placement: "header" | "controls";
  kind: "draftSaved" | "changesSaved" | "published" | "photoFailed" | "photoRetry" | "photoRemovalFailed";
};

// Called only after the offer write succeeded. Photo changes are a separate operation.
export function savedFeedback({ id, mode, target, status, photoFailure }: {
  id: number;
  mode: "create" | "edit";
  target: "draft" | "preview";
  status: OfferDisplayStatus;
  photoFailure?: "upload" | "remove";
}): OfferFeedback {
  const create = mode === "create";
  const preview = target === "preview";
  if (photoFailure) {
    return {
      path: editOfferPath(id),
      placement: create ? "header" : "controls",
      kind: photoFailure === "remove" ? "photoRemovalFailed" : create ? "photoFailed" : "photoRetry",
    };
  }
  return {
    path: preview ? previewOfferPath(id) : editOfferPath(id),
    placement: create || preview ? "header" : "controls",
    kind: status === "draft" ? "draftSaved" : "changesSaved",
  };
}

export function publishedFeedback(id: number): OfferFeedback {
  return { path: offerPath(id), placement: "header", kind: "published" };
}

export function feedbackAt(feedback: OfferFeedback | null, path: string) {
  return feedback?.path === path ? feedback : null;
}
