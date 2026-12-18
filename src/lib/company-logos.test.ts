import { describe, expect, it } from "vitest";
import { existsSync } from "node:fs";
import { companyLogo } from "./company-logos";

describe("companyLogo", () => {
  it("finds the logo of a fictional demo company by its first word", () => {
    expect(companyLogo("Beispiel Recycling GmbH (fiktiv)")).toMatchObject({ src: "/images/logos/beispiel.svg", short: "Beispiel", trade: "Recycling" });
    expect(companyLogo("Entwurf Verpackung KG (fiktiv)")?.src).toBe("/images/logos/entwurf.svg");
  });
  it("leaves real companies and the university without a logo", () => {
    expect(companyLogo("Beispiel Recycling GmbH")).toBeNull();
    expect(companyLogo("Hochschule Rhein-Waal (fiktiv)")).toBeNull();
    expect(companyLogo("")).toBeNull();
  });
  it("has a file for every fictional company of the demo seed", () => {
    for (const name of ["Musterplast", "Beispiel", "Demo", "Probe", "Platzhalter", "Modell", "Testfeld", "Vorlage", "Entwurf", "Skizze", "Fantasie"]) {
      const logo = companyLogo(`${name} X GmbH (fiktiv)`);
      expect(logo, name).not.toBeNull();
      expect(existsSync(`public${logo!.src}`), name).toBe(true);
    }
  });
});
