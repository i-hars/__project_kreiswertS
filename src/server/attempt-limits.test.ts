import { describe, expect, it } from "vitest";
import { limitExports, limitPasswordChecks } from "./attempt-limits";

describe("limits per account", () => {
  it("allows five password checks in 15 minutes, per account", () => {
    for (let i = 0; i < 5; i += 1) limitPasswordChecks("a", 1_000 + i);
    expect(() => limitPasswordChecks("a", 2_000)).toThrow("RATE_LIMITED");
    expect(() => limitPasswordChecks("b", 2_000)).not.toThrow();
    expect(() => limitPasswordChecks("a", 2_000 + 15 * 60 * 1000)).not.toThrow();
  });

  it("counts exports on their own", () => {
    expect(() => limitExports("a", 2_000)).not.toThrow();
  });
});
