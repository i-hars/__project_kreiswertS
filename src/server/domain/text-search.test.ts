import { describe, expect, it } from "vitest";
import { MAX_SEARCH_WORDS, containsAllWords, excerpt, likePattern, markedParts, searchWords } from "./text-search";

describe("searchWords (free-text search)", () => {
  it("splits at white space and drops duplicates regardless of case", () => {
    expect(searchWords("  PE   Folie folie ")).toEqual(["PE", "Folie"]);
    expect(searchWords(undefined)).toEqual([]);
    expect(searchWords("")).toEqual([]);
  });

  it("keeps at most the maximum number of words", () => {
    const many = Array.from({ length: MAX_SEARCH_WORDS + 3 }, (_, i) => `w${i}`).join(" ");
    expect(searchWords(many)).toHaveLength(MAX_SEARCH_WORDS);
  });
});

describe("likePattern", () => {
  it("wraps the word and escapes the wildcards of LIKE", () => {
    expect(likePattern("Folie")).toBe("%Folie%");
    expect(likePattern("50%_a\\b")).toBe("%50\\%\\_a\\\\b%");
  });
});

describe("containsAllWords", () => {
  const texts = ["LDPE-Stretchfolie", null, "Sonstiges Folienverbund aus Altgeräten"];
  it("needs every word somewhere in the texts, case ignored", () => {
    expect(containsAllWords(["folie"], texts)).toBe(true);
    expect(containsAllWords(["LDPE", "ALTGERÄTEN"], texts)).toBe(true);
    expect(containsAllWords(["LDPE", "Granulat"], texts)).toBe(false);
    expect(containsAllWords([], texts)).toBe(true);
  });
});

describe("markedParts", () => {
  it("flags every match, also inside a word", () => {
    expect(markedParts("LDPE-Stretchfolie aus Folienrecycling", ["folie"])).toEqual([
      { text: "LDPE-Stretch", hit: false },
      { text: "folie", hit: true },
      { text: " aus ", hit: false },
      { text: "Folie", hit: true },
      { text: "nrecycling", hit: false },
    ]);
  });

  it("treats regular expression characters as plain text", () => {
    expect(markedParts("Preis (netto)", ["(netto)"])).toEqual([
      { text: "Preis ", hit: false },
      { text: "(netto)", hit: true },
    ]);
    expect(markedParts("abc", [])).toEqual([{ text: "abc", hit: false }]);
  });
});

describe("excerpt", () => {
  it("cuts whole words around the first match", () => {
    const text = "Reststücke aus dem Plattenzuschnitt, einzeln foliert. Für die Weiterverarbeitung geeignet.";
    const result = excerpt(text, ["folie"]);
    expect(result).toContain("foliert");
    expect(result?.startsWith("… ")).toBe(true);
    expect(result?.endsWith(" …")).toBe(true);
  });

  it("is null without a match or text", () => {
    expect(excerpt("Granulat", ["folie"])).toBeNull();
    expect(excerpt(null, ["folie"])).toBeNull();
  });
});
