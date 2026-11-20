import { NextResponse, type NextRequest } from "next/server";

import { displayProductName, storePrice } from "@/lib/store/display";
import { getStoreContext, listStoreProducts } from "@/lib/store/queries";

const fold = (value: string) => value.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

export async function GET(request: NextRequest) {
  const query = (request.nextUrl.searchParams.get("q") ?? "").trim().replace(/\s+/g, " ").slice(0, 60);
  if (query.length < 2) return NextResponse.json({ products: [], categories: [], brands: [] });

  const [context, products] = await Promise.all([
    getStoreContext(),
    listStoreProducts({ search: query, limit: 6, availability: "all", sort: "featured" }),
  ]);
  const needle = fold(query);
  const categories = context.categories
    .filter((category) => fold(category.name).includes(needle))
    .slice(0, 3)
    .map((category) => ({ name: category.name, slug: category.slug }));
  const brands = context.brands
    .filter((brand) => fold(brand.name).includes(needle))
    .slice(0, 3)
    .map((brand) => ({ id: brand.id, name: brand.name }));

  return NextResponse.json(
    {
      products: products.map((product) => ({
        slug: product.slug,
        name: displayProductName(product.name),
        brand: product.brand_name,
        price: storePrice(product.display_price),
        available: Number(product.current_stock) > 0,
      })),
      categories,
      brands,
      total: Number(products[0]?.total_count ?? 0),
    },
    { headers: { "Cache-Control": "private, max-age=30" } },
  );
}
