"use client";

import { ArrowRight, LayoutGrid, Search, Tag } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useId, useMemo, useRef, useState } from "react";

type Suggestions = {
  products: Array<{ slug: string; name: string; brand: string | null; price: string | null; available: boolean }>;
  categories: Array<{ name: string; slug: string }>;
  brands: Array<{ id: string; name: string }>;
  total: number;
};

type Option = { key: string; href: string; label: string; detail?: string; kind: "product" | "category" | "brand" | "all" };

const empty: Suggestions = { products: [], categories: [], brands: [], total: 0 };

export function StoreSearch({ defaultValue = "", variant = "header" }: { defaultValue?: string; variant?: "header" | "page" }) {
  const router = useRouter();
  const listId = useId();
  const [query, setQuery] = useState(defaultValue);
  const [results, setResults] = useState<Suggestions>(empty);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const wrapperRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    const value = query.trim();
    if (value.length < 2) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      fetch(`/tienda/sugerencias?q=${encodeURIComponent(value)}`, { signal: controller.signal })
        .then((response) => (response.ok ? response.json() : empty))
        .then((data: Suggestions) => {
          setResults(data);
          setActive(-1);
        })
        .catch(() => undefined);
    }, 220);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [query]);

  useEffect(() => {
    function onPointer(event: PointerEvent) {
      if (!wrapperRef.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener("pointerdown", onPointer);
    return () => document.removeEventListener("pointerdown", onPointer);
  }, []);

  const shown = query.trim().length >= 2 ? results : empty;
  const options = useMemo<Option[]>(() => {
    const value = query.trim();
    const list: Option[] = [
      ...shown.categories.map((category) => ({ key: `c-${category.slug}`, href: `/tienda/productos?categoria=${category.slug}`, label: category.name, detail: "Categoría", kind: "category" as const })),
      ...shown.brands.map((brand) => ({ key: `b-${brand.id}`, href: `/tienda/productos?marca=${brand.id}`, label: brand.name, detail: "Marca", kind: "brand" as const })),
      ...shown.products.map((product) => ({ key: `p-${product.slug}`, href: `/tienda/productos/${product.slug}`, label: product.name, detail: product.available ? product.price ?? "Consultar" : "Sin stock", kind: "product" as const })),
    ];
    if (value.length >= 2) list.push({ key: "all", href: `/tienda/productos?buscar=${encodeURIComponent(value)}`, label: shown.total ? `Ver los ${shown.total} resultados` : `Buscar “${value}”`, kind: "all" });
    return list;
  }, [query, shown]);

  const expanded = open && query.trim().length >= 2 && options.length > 0;

  function go(href: string) {
    setOpen(false);
    router.push(href);
  }

  return (
    <form
      action="/tienda/productos"
      className={`store-search store-search-${variant}`}
      onSubmit={(event) => {
        event.preventDefault();
        const option = options[active];
        go(option ? option.href : `/tienda/productos${query.trim() ? `?buscar=${encodeURIComponent(query.trim())}` : ""}`);
      }}
      ref={wrapperRef}
      role="search"
    >
      <Search aria-hidden="true" className="store-search-icon" />
      <input
        aria-activedescendant={expanded && active >= 0 ? `${listId}-${active}` : undefined}
        aria-autocomplete="list"
        aria-controls={listId}
        aria-expanded={expanded}
        aria-label="Buscar productos"
        autoComplete="off"
        enterKeyHint="search"
        name="buscar"
        onChange={(event) => {
          setQuery(event.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={(event) => {
          if (!expanded) return;
          if (event.key === "ArrowDown") {
            event.preventDefault();
            setActive((value) => (value + 1) % options.length);
          } else if (event.key === "ArrowUp") {
            event.preventDefault();
            setActive((value) => (value <= 0 ? options.length - 1 : value - 1));
          } else if (event.key === "Escape") {
            setOpen(false);
          }
        }}
        placeholder="Buscá pañales, toallitas, marcas…"
        role="combobox"
        type="search"
        value={query}
      />
      <button aria-label="Buscar" className="store-search-submit" type="submit"><ArrowRight aria-hidden="true" /></button>
      {expanded ? (
        <ul className="store-search-results" id={listId} role="listbox">
          {options.map((option, index) => (
            <li
              aria-selected={index === active}
              className={`store-search-option is-${option.kind}${index === active ? " is-active" : ""}`}
              id={`${listId}-${index}`}
              key={option.key}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => go(option.href)}
              onMouseEnter={() => setActive(index)}
              role="option"
            >
              {option.kind === "category" ? <LayoutGrid aria-hidden="true" /> : option.kind === "brand" ? <Tag aria-hidden="true" /> : option.kind === "all" ? <ArrowRight aria-hidden="true" /> : <Search aria-hidden="true" />}
              <span>{option.label}</span>
              {option.detail ? <small>{option.detail}</small> : null}
            </li>
          ))}
        </ul>
      ) : null}
    </form>
  );
}
