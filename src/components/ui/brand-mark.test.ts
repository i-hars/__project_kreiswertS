import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const root = path.resolve(__dirname, "../../..");
const read = (file: string) => readFileSync(path.join(root, file), "utf8");

const parts = [...read("src/components/ui/brand-mark.tsx").matchAll(/\["([^"]+)", "(#[0-9a-f]{6})", "(#[0-9a-f]{6})"\]/g)].map(
  ([, path, light, dark]) => ({ path, light, dark }),
);
const arrows = (file: string) =>
  [...read(file).matchAll(/<path class="[^"]*\barrow\b[^"]*" d="([^"]+)"[^>]*stroke="(#[0-9a-f]{6})"/g)].map(([, path, stroke]) => ({ path, stroke }));
const leaf = (file: string) => read(file).match(/<path class="leaf" d="([^"]+)" fill="(#[0-9a-f]{6})"/);

describe("brand mark", () => {
  it("uses three arrow strokes around a central leaf", () => {
    expect(parts).toHaveLength(3);
    expect(read("public/brand/kreiswerts-mark.svg")).toContain('class="leaf"');
    expect(read("public/brand/kreiswerts-mark.svg")).toContain('class="vein"');
  });

  it("matches the light and dark standalone marks", () => {
    expect(arrows("public/brand/kreiswerts-mark.svg")).toEqual(parts.map(({ path, light }) => ({ path, stroke: light })));
    expect(arrows("public/brand/kreiswerts-mark-dark.svg")).toEqual(parts.map(({ path, dark }) => ({ path, stroke: dark })));
    expect(leaf("public/brand/kreiswerts-mark.svg")?.[1]).toBe("M17 29c0-6.4 5.2-11 13-12-1 7.9-5.2 12.4-12.7 12.4H17z");
    expect(leaf("public/brand/kreiswerts-mark-dark.svg")?.[1]).toBe("M17 29c0-6.4 5.2-11 13-12-1 7.9-5.2 12.4-12.7 12.4H17z");
  });

  it("keeps the compact marks and app icon in sync", () => {
    expect(arrows("public/brand/kreiswerts-mark-small.svg")).toEqual(arrows("public/brand/kreiswerts-mark.svg"));
    expect(arrows("public/brand/kreiswerts-mark-small-dark.svg")).toEqual(arrows("public/brand/kreiswerts-mark-dark.svg"));
    expect(read("src/app/icon.svg")).toBe(read("public/brand/favicon.svg"));
    expect(arrows("src/app/icon.svg")).toEqual(arrows("public/brand/kreiswerts-mark.svg"));
    expect(leaf("src/app/icon.svg")?.[1]).toBe("M17 29c0-6.4 5.2-11 13-12-1 7.9-5.2 12.4-12.7 12.4H17z");
  });
});
