// Logos of the fictional demo companies (user 2026-11-30, preview "Creme + Firmenlogos", Logo:C made bolder): a dark
// tile with a hand-built initial that carries the trade (public/images/logos/<key>.svg), next to it a wordmark of the
// short name and the trade. Demo data only – a real company has no entry and keeps its monogram; the university
// (Hochschule Rhein-Waal) has a real logo and stays out on purpose.

export type CompanyLogo = {
  /** Public path of the square mark. */
  src: string;
  /** Wordmark: short name (set in lower case) and trade. */
  short: string;
  trade: string;
  /** Trade colour on the light surface (≥ 4.5:1 on white) and the accent of the mark (for the dark surface). */
  ink: string;
  accent: string;
};

// first word of the company name → logo; only names marked "(fiktiv)" as in scripts/seed/demo.mjs
const LOGOS: Record<string, Omit<CompanyLogo, "src" | "short">> = {
  musterplast: { trade: "Fertigung", ink: "#3f6212", accent: "#a3e635" },
  beispiel: { trade: "Recycling", ink: "#15803d", accent: "#4ade80" },
  demo: { trade: "Formteile", ink: "#1d4ed8", accent: "#60a5fa" },
  probe: { trade: "Verpackung", ink: "#c2410c", accent: "#fb923c" },
  platzhalter: { trade: "Logistik", ink: "#be123c", accent: "#fb7185" },
  modell: { trade: "Kunststofftechnik", ink: "#0369a1", accent: "#38bdf8" },
  testfeld: { trade: "Bau", ink: "#92400e", accent: "#fbbf24" },
  vorlage: { trade: "Compound", ink: "#4338ca", accent: "#818cf8" },
  entwurf: { trade: "Verpackung", ink: "#b91c1c", accent: "#f87171" },
  skizze: { trade: "Gerätebau", ink: "#0e7490", accent: "#22d3ee" },
  fantasie: { trade: "Sortiertechnik", ink: "#0f766e", accent: "#2dd4bf" },
};

/** Logo of a fictional demo company by its name ("Beispiel Recycling GmbH (fiktiv)"), otherwise null. */
export function companyLogo(name: string): CompanyLogo | null {
  if (!/\(fiktiv\)\s*$/i.test(name)) return null;
  const short = name.trim().split(/\s+/)[0] ?? "";
  const entry = LOGOS[short.toLowerCase()];
  return entry ? { src: `/images/logos/${short.toLowerCase()}.svg`, short, ...entry } : null;
}
