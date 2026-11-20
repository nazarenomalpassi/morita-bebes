"use client";

import { ChevronDown, Search } from "lucide-react";
import { useRef } from "react";

import type { StoreBrand } from "@/lib/store/types";

type Props = {
  brand: string;
  brands: StoreBrand[];
  category: string;
  search: string;
  showAll: boolean;
  sort: string;
};

const sorts = [
  { value: "featured", label: "Destacados" },
  { value: "newest", label: "Más nuevos" },
  { value: "price_asc", label: "Menor precio" },
  { value: "price_desc", label: "Mayor precio" },
  { value: "name", label: "Nombre (A-Z)" },
];

export function CatalogFilters({ brand, brands, category, search, showAll, sort }: Props) {
  const formRef = useRef<HTMLFormElement>(null);
  const submit = () => formRef.current?.requestSubmit();

  return (
    <form action="/tienda/productos" className="store-catalog-toolbar" ref={formRef}>
      {category ? <input name="categoria" type="hidden" value={category} /> : null}
      <label className="store-search">
        <Search aria-hidden="true" className="store-search-icon" />
        <span className="store-sr-only">Buscar en el catálogo</span>
        <input defaultValue={search} enterKeyHint="search" name="buscar" placeholder="Buscar en el catálogo" type="search" />
        <button aria-label="Buscar" className="store-search-submit" type="submit"><Search aria-hidden="true" /></button>
      </label>
      <label className="store-select">
        <span className="store-sr-only">Marca</span>
        <select defaultValue={brand} name="marca" onChange={submit}>
          <option value="">Todas las marcas</option>
          {brands.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select>
        <ChevronDown aria-hidden="true" />
      </label>
      <label className="store-select">
        <span className="store-sr-only">Ordenar por</span>
        <select defaultValue={sort} name="orden" onChange={submit}>
          {sorts.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
        </select>
        <ChevronDown aria-hidden="true" />
      </label>
      <label className="store-toggle">
        <input defaultChecked={showAll} name="disponibilidad" onChange={submit} type="checkbox" value="all" />
        <span aria-hidden="true" className="store-toggle-track" />
        <span>Mostrar sin stock</span>
      </label>
    </form>
  );
}
