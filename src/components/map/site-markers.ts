// Sites of the member map as markers with popup – one place for the industrial map, the offers and the requests.
import type { PlatformMessages } from "@/i18n/platform";
import type { MapPark, MapSite } from "@/server/dal/map";
import { sitePath } from "@/components/layout/links";
import type { LiveMapMarker } from "./live-map";
import type { MarkerKind } from "./marker-style";

export const markerKindOf = (site: MapSite): MarkerKind =>
  site.isOwn ? "own" : site.offerIds.length > 0 && site.requestIds.length > 0 ? "both" : site.offerIds.length > 0 ? "offers" : site.requestIds.length > 0 ? "requests" : "plain";

/** Numbered in the order given; `listHref` leads to the offers and requests of a site (industrial map). */
export const siteMarkers = (sites: MapSite[], parks: MapPark[], t: PlatformMessages, listHref: (siteId: number) => string): LiveMapMarker[] =>
  sites.map((site, index) => ({
    id: site.id,
    label: String(index + 1),
    latitude: site.latitude,
    longitude: site.longitude,
    kind: markerKindOf(site),
    title: site.companyName,
    subtitle: site.name,
    place: parks.find((park) => park.id === site.parkId)?.name ?? t.common.notStated,
    stats: [
      { label: t.map.matching, value: String(site.offerIds.length) },
      { label: t.map.requests, value: String(site.requestIds.length) },
    ],
    lines: [],
    links: [
      { href: listHref(site.id), label: t.map.showInList },
      { href: sitePath(site.id), label: t.map.viewSite },
    ],
  }));
