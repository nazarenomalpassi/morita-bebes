import type { Metadata } from "next";
import { Search } from "lucide-react";
import Link from "next/link";
import { Fragment } from "react";

import { CatalogFilters } from "@/components/store/catalog-filters";
import { ProductCard } from "@/components/store/product-card";
import { getStoreContext, listStoreProducts } from "@/lib/store/queries";

export const metadata: Metadata = { title: "Productos", description: "Pañales, higiene, alimentación y más productos para bebés con stock y precios actualizados." };

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };
const value = (input: string | string[] | undefined) => typeof input === "string" ? input : "";
const PAGE_SIZE = 24;
const validSorts = new Set(["featured", "newest", "price_asc", "price_desc", "name"]);

function pageList(current: number, total: number) {
  const pages = new Set([1, total, current - 1, current, current + 1]);
  return [...pages].filter((page) => page >= 1 && page <= total).sort((left, right) => left - right);
}

export default async function StoreProductsPage({ searchParams }: Props) {
  const query = await searchParams;
  const search = value(query.buscar).trim();
  const category = value(query.categoria);
  const brand = value(query.marca);
  const showAll = value(query.disponibilidad) === "all";
  const sort = validSorts.has(value(query.orden)) ? value(query.orden) : "featured";
  const page = Math.max(1, Number(value(query.pagina)) || 1);
  const [{ categories, brands, accountType }, products] = await Promise.all([
    getStoreContext(),
    listStoreProducts({ search, category, brandId: brand, availability: showAll ? "all" : "in_stock", sort, limit: PAGE_SIZE, offset: (page - 1) * PAGE_SIZE }),
  ]);
  const total = Number(products[0]?.total_count ?? 0);
  const pages = Math.ceil(total / PAGE_SIZE);
  const activeCategory = categories.find((item) => item.slug === category);
  const activeBrand = brands.find((item) => item.id === brand);
  const title = search ? `Resultados para “${search}”` : activeCategory?.name ?? activeBrand?.name ?? "Todos los productos";
  const filtered = Boolean(search || category || brand || showAll || sort !== "featured");
  const baseQuery = { ...(search ? { buscar: search } : {}), ...(brand ? { marca: brand } : {}), ...(showAll ? { disponibilidad: "all" } : {}), ...(sort !== "featured" ? { orden: sort } : {}) };
  const pageHref = (target: number) => ({ pathname: "/tienda/productos", query: { ...baseQuery, ...(category ? { categoria: category } : {}), ...(target > 1 ? { pagina: target } : {}) } });

  return (
    <div className="store-catalog-page store-page">
      <nav aria-label="Ruta de navegación"><ol className="store-breadcrumbs"><li><Link href="/tienda">Inicio</Link></li><li>{activeCategory ? <Link href="/tienda/productos">Productos</Link> : "Productos"}</li>{activeCategory ? <li>{activeCategory.name}</li> : null}</ol></nav>
      <header className="store-catalog-heading">
        <div>
          <h1>{title}</h1>
          <p>{accountType === "wholesale" ? "Precios mayoristas de tu cuenta y stock actualizado." : activeCategory?.store_description || "Precios y stock sincronizados con el local."}</p>
        </div>
      </header>
      <nav aria-label="Categorías" className="store-chip-row">
        <Link aria-current={!category ? "page" : undefined} className="store-chip" href={{ pathname: "/tienda/productos", query: baseQuery }}>Todas</Link>
        {categories.map((item) => (
          <Link aria-current={item.slug === category ? "page" : undefined} className="store-chip" href={{ pathname: "/tienda/productos", query: { ...baseQuery, categoria: item.slug } }} key={item.id}>{item.name}</Link>
        ))}
      </nav>
      <CatalogFilters brand={brand} brands={brands} category={category} key={`${category}-${brand}-${sort}-${showAll}-${search}`} search={search} showAll={showAll} sort={sort} />
      <div className="store-catalog-meta">
        <p aria-live="polite"><strong>{total}</strong> {total === 1 ? "producto" : "productos"}{showAll ? "" : " con stock"}</p>
        {filtered ? <Link href="/tienda/productos">Limpiar filtros</Link> : null}
      </div>
      {products.length ? (
        <div className="store-product-grid">{products.map((product) => <ProductCard key={product.id} product={product} />)}</div>
      ) : (
        <div className="store-empty-state">
          <Search aria-hidden="true" />
          <h2>No encontramos productos</h2>
          <p>{showAll ? "Probá con otra palabra o quitá algún filtro." : "Puede que estén sin stock en este momento. Probá mostrar también los productos sin stock."}</p>
          <Link className="store-secondary-button" href={showAll ? "/tienda/productos" : { pathname: "/tienda/productos", query: { ...baseQuery, ...(category ? { categoria: category } : {}), disponibilidad: "all" } }}>{showAll ? "Ver todo el catálogo" : "Mostrar sin stock"}</Link>
        </div>
      )}
      {pages > 1 ? (
        <nav aria-label="Páginas" className="store-pagination">
          {page > 1 ? <Link href={pageHref(page - 1)}>Anterior</Link> : null}
          {pageList(page, pages).map((item, index, list) => (
            <Fragment key={item}>
              {index > 0 && item - list[index - 1] > 1 ? <span aria-hidden="true" className="is-gap">…</span> : null}
              {item === page ? <span aria-current="page">{item}</span> : <Link aria-label={`Página ${item}`} href={pageHref(item)}>{item}</Link>}
            </Fragment>
          ))}
          {page < pages ? <Link href={pageHref(page + 1)}>Siguiente</Link> : null}
        </nav>
      ) : null}
    </div>
  );
}
