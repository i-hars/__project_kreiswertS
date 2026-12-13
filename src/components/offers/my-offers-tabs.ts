import { ROUTES } from "@/components/layout/links";
import type { OfferDisplayStatus } from "@/server/domain/status";

export const offerTabs = ["active", "drafts", "closed"] as const;
export type OfferTab = (typeof offerTabs)[number];

export function selectedOfferTab(value: string | string[] | undefined): OfferTab {
  return value === "drafts" || value === "closed" ? value : "active";
}

export function myOffersPath(status: OfferDisplayStatus) {
  if (status === "active") return ROUTES.myOffers;
  return `${ROUTES.myOffers}?tab=${status === "draft" ? "drafts" : "closed"}`;
}
