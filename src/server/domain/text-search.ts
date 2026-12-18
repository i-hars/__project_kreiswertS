// Free-text search of offers ("Suchbegriff", parameter q): every word must occur in the title, the description or one of
// the three "other" names (type, form, loading equipment), case ignored. The same rule in SQL (dal/offers.ts
// searchOffers, ILIKE per word), for saved searches (saved-search.ts) and for the highlight in the result cards.
// Pure → tested on its own (text-search.test.ts).

/** More words narrow nothing down in practice and only make the query longer. */
export const MAX_SEARCH_WORDS = 8;

/** The words of a search term: split at white space, duplicates removed (case ignored), at most MAX_SEARCH_WORDS. */
export function searchWords(q: string | null | undefined): string[] {
  const seen = new Set<string>();
  const words: string[] = [];
  for (const word of (q ?? "").split(/\s+/u)) {
    const key = word.toLocaleLowerCase("de");
    if (word === "" || seen.has(key)) continue;
    seen.add(key);
    words.push(word);
  }
  return words.slice(0, MAX_SEARCH_WORDS);
}

/** ILIKE pattern "contains this word": % _ and the escape character \ match only themselves. */
export function likePattern(word: string): string {
  return `%${word.replace(/[\\%_]/g, "\\$&")}%`;
}

/** true = every word occurs in at least one of the texts (the rule of the SQL search, for saved searches). */
export function containsAllWords(words: string[], texts: (string | null | undefined)[]): boolean {
  const haystack = texts.filter(Boolean).join(" ").toLocaleLowerCase("de");
  return words.every((word) => haystack.includes(word.toLocaleLowerCase("de")));
}

/** A text cut into parts, the parts that match one of the words flagged – for <mark> in the result cards. */
export function markedParts(text: string, words: string[]): { text: string; hit: boolean }[] {
  if (words.length === 0 || text === "") return [{ text, hit: false }];
  const escaped = words.map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const pattern = new RegExp(`(${escaped.sort((a, b) => b.length - a.length).join("|")})`, "iu");
  // split with one capturing group alternates: text, match, text, match, …
  return text
    .split(pattern)
    .map((part, index) => ({ text: part, hit: index % 2 === 1 }))
    .filter((part) => part.text !== "");
}

/** Short excerpt around the first match of one of the words, e.g. "… einzeln foliert …"; null = no match. */
export function excerpt(text: string | null | undefined, words: string[], radius = 28): string | null {
  if (!text) return null;
  const lower = text.toLocaleLowerCase("de");
  const found = words.map((word) => lower.indexOf(word.toLocaleLowerCase("de"))).filter((index) => index >= 0);
  if (found.length === 0) return null;
  const at = Math.min(...found);
  let start = Math.max(0, at - radius);
  let end = Math.min(text.length, at + radius);
  // whole words only
  if (start > 0) start = text.indexOf(" ", start) + 1 || start;
  if (end < text.length) end = text.lastIndexOf(" ", end) > at ? text.lastIndexOf(" ", end) : end;
  return `${start > 0 ? "… " : ""}${text.slice(start, end).trim()}${end < text.length ? " …" : ""}`;
}
