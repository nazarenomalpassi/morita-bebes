import { describe, expect, it } from "vitest";

import { categoryVisual, displayProductName, isLowStock, stockLabel, storePrice } from "./display";

describe("storePrice", () => {
  it("drops cents for whole amounts", () => {
    expect(storePrice(25300)?.replace(/\s/g, " ")).toBe("$ 25.300");
  });
  it("keeps cents when they exist", () => {
    expect(storePrice(1234.5)?.replace(/\s/g, " ")).toBe("$ 1.234,50");
  });
  it("returns null for missing prices", () => {
    expect(storePrice(null)).toBeNull();
    expect(storePrice("abc")).toBeNull();
  });
});

describe("displayProductName", () => {
  it("title-cases inventory names and keeps sizes", () => {
    expect(displayProductName("BABYSEC LILA G60")).toBe("Babysec Lila G60");
    expect(displayProductName("TODDLER TOALLITAS ALOE VERA X48")).toBe("Toddler Toallitas Aloe Vera X48");
    expect(displayProductName("ESTRELLA OLEO CALCAREO SIN FRAGANCIA 950ML")).toBe("Estrella Oleo Calcareo sin Fragancia 950ML");
    expect(displayProductName("AVENT CHUPETE ULTRA SOFT X2 6-18M ESTRELLA")).toBe("Avent Chupete Ultra Soft X2 6-18M Estrella");
    expect(displayProductName("BABYSEC LILA P 50")).toBe("Babysec Lila P 50");
  });
  it("leaves names that already have lowercase letters untouched", () => {
    expect(displayProductName("Pañales Babysec Lila")).toBe("Pañales Babysec Lila");
  });
});

describe("stockLabel", () => {
  it("uses correct grammar", () => {
    expect(stockLabel(0)).toBe("Sin stock");
    expect(stockLabel(1)).toBe("Queda 1 unidad");
    expect(stockLabel(3)).toBe("Quedan 3 unidades");
    expect(stockLabel(12)).toBe("12 unidades disponibles");
  });
  it("flags low stock", () => {
    expect(isLowStock(2)).toBe(true);
    expect(isLowStock(0)).toBe(false);
    expect(isLowStock(9)).toBe(false);
  });
});

describe("categoryVisual", () => {
  it("falls back for unknown categories", () => {
    expect(categoryVisual("panales").tone).toBe("lavender");
    expect(categoryVisual("nueva").icon).toBe("heart");
  });
});
