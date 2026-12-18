"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import type { PlatformMessages } from "@/i18n/platform";
import { Notice } from "@/components/ui/elements";
import { feedbackAt, type OfferFeedback } from "./offer-feedback-state";

type FeedbackContext = {
  visible: OfferFeedback | null;
  text: string;
  setFeedback: (event: OfferFeedback | null) => void;
  publishing: boolean;
  setPublishing: (busy: boolean) => void;
};

const Context = createContext<FeedbackContext | null>(null);

export function useOfferFeedback() {
  const value = useContext(Context);
  if (!value) throw new Error("Offer feedback requires OfferFeedbackProvider");
  return value;
}

// The platform layout survives navigation and revision-keyed form resets.
export function OfferFeedbackProvider({ children, messages }: { children: ReactNode; messages: PlatformMessages["offerForm"] }) {
  const path = usePathname();
  const [event, setFeedback] = useState<OfferFeedback | null>(null);
  const [publishing, setPublishing] = useState(false);
  const visible = feedbackAt(event, path);
  const text = visible ? messages[visible.kind] : "";

  // A queued event waits for navigation. Discard it when leaving its destination.
  useEffect(() => {
    setFeedback((previous) => feedbackAt(previous, path));
    setPublishing(false);
  }, [path]);

  return (
    <Context.Provider value={{ visible, text, setFeedback, publishing, setPublishing }}>
      <span className="sr-only" role="status" aria-atomic="true">{text}</span>
      {children}
    </Context.Provider>
  );
}

export function OfferFeedbackNotice({ placement = "header" }: { placement?: OfferFeedback["placement"] }) {
  const { visible, text } = useOfferFeedback();
  if (visible?.placement !== placement) return null;
  // Only the persistent status region announces changes, even when the form remounts.
  return <Notice tone={visible.kind.startsWith("photo") ? "attention" : "success"}>{text}</Notice>;
}
