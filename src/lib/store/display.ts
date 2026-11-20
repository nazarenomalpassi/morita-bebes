// Display helpers for the storefront. They only change how data is shown,
// never the stored values.

const priceWhole = new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 0 });
const priceCents = new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS", minimumFractionDigits: 2, maximumFractionDigits: 2 });
const units = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 3 });

export function storePrice(value: number | string | null | undefined) {
  if (value === null || value === undefined || value === "") return null;
  const amount = Number(value);
  if (!Number.isFinite(amount)) return null;
  return Number.isInteger(Math.round(amount * 100) / 100) ? priceWhole.format(amount) : priceCents.format(amount);
}

const lowerWords = new Set(["de", "del", "la", "las", "el", "los", "y", "con", "sin", "para", "por", "en", "a", "x"]);

// Inventory names arrive in capitals ("BABYSEC LILA G60"). Shoppers read
// sentence-like names better, so words are title-cased while sizes, codes and
// quantities ("G60", "XG32", "950ML", "6-18M") keep their capitals.
export function displayProductName(name: string) {
  const trimmed = name.trim().replace(/\s+/g, " ");
  if (!trimmed) return trimmed;
  const letters = trimmed.replace(/[^A-Za-zÁÉÍÓÚÜÑáéíóúüñ]/g, "");
  if (letters && letters !== letters.toUpperCase()) return trimmed;
  return trimmed
    .split(" ")
    .map((word, index) => {
      if (/\d/.test(word)) return word.toUpperCase();
      if (/^(RN|P|M|G|XG|XXG|XXXG|XL|XXL)$/i.test(word)) return word.toUpperCase();
      const lower = word.toLocaleLowerCase("es-AR");
      if (index > 0 && lowerWords.has(lower)) return lower;
      return lower.charAt(0).toLocaleUpperCase("es-AR") + lower.slice(1);
    })
    .join(" ");
}

export function stockLabel(stock: number, unit = "unidad") {
  if (!Number.isFinite(stock) || stock <= 0) return "Sin stock";
  const singular = unit && unit !== "unidad" ? unit : "unidad";
  const plural = singular === "unidad" ? "unidades" : singular.endsWith("s") ? singular : `${singular}s`;
  const amount = units.format(stock);
  if (stock === 1) return `Queda 1 ${singular}`;
  if (stock <= 5) return `Quedan ${amount} ${plural}`;
  return `${amount} ${plural} disponibles`;
}

export function isLowStock(stock: number) {
  return Number.isFinite(stock) && stock > 0 && stock <= 5;
}

export type CategoryVisual = { tone: "lavender" | "peach" | "mint" | "rose" | "sky" | "sun"; icon: string };

const visuals: Record<string, CategoryVisual> = {
  panales: { tone: "lavender", icon: "baby" },
  higiene: { tone: "mint", icon: "droplets" },
  "cuidado-personal": { tone: "rose", icon: "sparkles" },
  alimentacion: { tone: "peach", icon: "utensils" },
  mamaderas: { tone: "sky", icon: "milk" },
  chupetes: { tone: "rose", icon: "smile" },
  juguetes: { tone: "sun", icon: "puzzle" },
  "ropa-para-bebe": { tone: "peach", icon: "shirt" },
  "ropa-y-accesorios": { tone: "peach", icon: "shirt" },
  tela: { tone: "mint", icon: "scissors" },
  accesorios: { tone: "lavender", icon: "backpack" },
  articulos: { tone: "sky", icon: "package" },
  otros: { tone: "sun", icon: "gift" },
};

export function categoryVisual(slug: string | null | undefined): CategoryVisual {
  return visuals[slug ?? ""] ?? { tone: "lavender", icon: "heart" };
}
