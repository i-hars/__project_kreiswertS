import { ROUTES, safeNextPath } from "./links";

export type DetailVisit = { detail: string; from: string };

const sources = new Set<string>([
  ROUTES.offers, ROUTES.companies, ROUTES.map, ROUTES.dashboard, ROUTES.myOffers,
  ROUTES.account, ROUTES.notifications, ROUTES.requests, ROUTES.myRequests,
  ROUTES.matches, ROUTES.negotiations, "/negotiations/new", ROUTES.exchanges,
]);

// History entries can survive a reload. Only accept a known source for this particular detail.
export function detailSource(visit: unknown, path: string): string | null {
  if (!visit || typeof visit !== "object" || !("detail" in visit) || visit.detail !== path ||
      !("from" in visit) || typeof visit.from !== "string" || !/^\/(offers|sites)\/\d+$/.test(path)) return null;
  const from = safeNextPath(visit.from, "");
  const source = from.split(/[?#]/, 1)[0];
  if (source === path) return null;
  return sources.has(source) || /^\/(offers|sites|requests|negotiations|contracts|exchanges)\/\d+$/.test(source)
    || /^\/matches\/\d+\/\d+$/.test(source) ? from : null;
}
