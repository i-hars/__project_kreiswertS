import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const root = path.resolve(__dirname, "../../..");
const read = (file: string) => readFileSync(path.join(root, file), "utf8");

const parts = [...read("src/components/ui/brand-mark.tsx").matchAll(/\["([^"]+)", "(#[0-9a-f]{6})", "(#[0-9a-f]{6})"\]/g)].map(
  ([, path, light, dark]) => ({ path, light, dark }),
);
const paths = (file: string) =>
  [...read(file).matchAll(/<path[^>]*d="([^"]+)"[^>]*stroke="(#[0-9a-f]{6})"/g)].map(([, path, stroke]) => ({ path, stroke }));
const accent = (file: string) => read(file).match(/<circle[^>]*fill="(#[0-9a-f]{6})"/)?.[1];

describe("brand mark", () => {
  it("uses four strokes for its loop and K monogram", () => {
    expect(parts).toHaveLength(4);
  });

  it("matches the light and dark standalone marks", () => {
    expect(paths("public/brand/kreiswerts-mark.svg")).toEqual(parts.map(({ path, light }) => ({ path, stroke: light })));
    expect(paths("public/brand/kreiswerts-mark-dark.svg")).toEqual(parts.map(({ path, dark }) => ({ path, stroke: dark })));
    expect(accent("public/brand/kreiswerts-mark.svg")).toBe("#c2532f");
    expect(accent("public/brand/kreiswerts-mark-dark.svg")).toBe("#e07a55");
  });

  it("keeps the compact marks and app icon in sync", () => {
    expect(paths("public/brand/kreiswerts-mark-small.svg")).toEqual(paths("public/brand/kreiswerts-mark.svg"));
    expect(paths("public/brand/kreiswerts-mark-small-dark.svg")).toEqual(paths("public/brand/kreiswerts-mark-dark.svg"));
    expect(read("src/app/icon.svg")).toBe(read("public/brand/favicon.svg"));
    expect(paths("src/app/icon.svg")).toEqual(paths("public/brand/kreiswerts-mark.svg"));
    expect(accent("src/app/icon.svg")).toBe("#c2532f");
  });
});
