"use client";

import { House, LayoutGrid, Menu, MessageCircle, Settings2, ShoppingBag, UserRound, X } from "lucide-react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";

import { useStoreCart } from "@/components/store/cart-provider";
import { StoreLogo } from "@/components/store/store-logo";
import { StoreSearch } from "@/components/store/store-search";
import type { StoreManagementRole } from "@/lib/store/admin";

type NavCategory = { name: string; slug: string };

export function StoreHeader({
  announcement,
  categories,
  customerName,
  managementRole,
  whatsappHref,
}: {
  announcement: string;
  whatsappHref?: string;
  categories: NavCategory[];
  customerName?: string | null;
  managementRole?: StoreManagementRole | null;
}) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const activeCategory = pathname === "/tienda/productos" ? searchParams.get("categoria") : null;
  const { count } = useStoreCart();
  const [open, setOpen] = useState(false);
  const accountHref = managementRole ? "/app/tienda" : customerName ? "/tienda/cuenta" : "/tienda/ingresar";
  const accountLabel = managementRole ? "Administrar" : customerName ? "Mi cuenta" : "Ingresar";
  // Announces who is signed in, since the visible label stays short.
  const accountName = managementRole
    ? `Administrar tienda${customerName ? `, ${customerName}` : ""}`
    : customerName ? `Mi cuenta, ${customerName}` : "Ingresar";

  useEffect(() => {
    const timer = window.setTimeout(() => setOpen(false), 0);
    return () => window.clearTimeout(timer);
  }, [pathname, searchParams]);

  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const cartLabel = `Carrito con ${count} ${count === 1 ? "producto" : "productos"}`;

  return (
    <>
      <a className="store-skip-link" href="#contenido">Ir al contenido</a>
      <div className="store-announcement"><p>{announcement}</p></div>
      <header className="store-header">
        <div className="store-header-inner">
          <button aria-controls="store-drawer" aria-expanded={open} aria-label="Abrir menú de categorías" className="store-icon-button store-mobile-menu" onClick={() => setOpen(true)} type="button">
            <Menu aria-hidden="true" />
          </button>
          <Link aria-label="Morita Bebés, inicio" className="store-brand" href="/tienda">
            <StoreLogo />
            <span className="store-brand-copy"><strong>morita bebés</strong><small>Pañalera · Río Tercero</small></span>
          </Link>
          <div className="store-header-search"><StoreSearch /></div>
          <div className="store-header-actions">
            <Link aria-label={accountName} className="store-header-link" href={accountHref}>
              {managementRole ? <Settings2 aria-hidden="true" /> : <UserRound aria-hidden="true" />}
              <span>{accountLabel}</span>
            </Link>
            <Link aria-label={cartLabel} className="store-header-link store-cart-link" href="/tienda/carrito">
              <ShoppingBag aria-hidden="true" />
              <span>Carrito</span>
              {count > 0 ? <b className="store-cart-count" key={count}>{count > 99 ? "99+" : count}</b> : null}
            </Link>
          </div>
        </div>
        <div className="store-header-search-mobile"><StoreSearch /></div>
        <nav aria-label="Categorías" className="store-category-nav">
          <div>
            <Link aria-current={pathname === "/tienda/productos" && !activeCategory ? "page" : undefined} href="/tienda/productos">Todo</Link>
            {categories.map((category) => (
              <Link aria-current={activeCategory === category.slug ? "page" : undefined} href={`/tienda/productos?categoria=${category.slug}`} key={category.slug}>{category.name}</Link>
            ))}
            <Link aria-current={pathname === "/tienda/mayoristas" ? "page" : undefined} className="is-wholesale" href="/tienda/mayoristas">Mayoristas</Link>
          </div>
        </nav>
      </header>

      <div aria-hidden={!open} className={`store-drawer${open ? " is-open" : ""}`} id="store-drawer" inert={!open}>
        <button aria-label="Cerrar menú" className="store-drawer-backdrop" onClick={() => setOpen(false)} tabIndex={-1} type="button" />
        <aside aria-label="Menú" className="store-drawer-panel">
          <div className="store-drawer-head">
            <StoreLogo size="sm" />
            <strong>Categorías</strong>
            <button aria-label="Cerrar menú" className="store-icon-button" onClick={() => setOpen(false)} type="button"><X aria-hidden="true" /></button>
          </div>
          <nav aria-label="Categorías">
            <Link href="/tienda/productos">Todos los productos</Link>
            {categories.map((category) => <Link href={`/tienda/productos?categoria=${category.slug}`} key={category.slug}>{category.name}</Link>)}
          </nav>
          <div className="store-drawer-foot">
            <Link href="/tienda/mayoristas">Compras mayoristas</Link>
            <Link href={accountHref}>{accountLabel}</Link>
          </div>
        </aside>
      </div>

      <nav aria-label="Accesos rápidos" className="store-bottom-nav">
        <Link aria-current={pathname === "/tienda" ? "page" : undefined} href="/tienda"><House aria-hidden="true" /><span>Inicio</span></Link>
        <Link aria-current={pathname.startsWith("/tienda/productos") ? "page" : undefined} href="/tienda/productos"><LayoutGrid aria-hidden="true" /><span>Catálogo</span></Link>
        {whatsappHref ? <a className="is-whatsapp" href={whatsappHref} rel="noreferrer" target="_blank"><MessageCircle aria-hidden="true" /><span>WhatsApp</span></a> : null}
        <Link aria-current={pathname === "/tienda/carrito" ? "page" : undefined} aria-label={cartLabel} href="/tienda/carrito">
          <span className="store-bottom-cart"><ShoppingBag aria-hidden="true" />{count > 0 ? <b className="store-cart-count" key={count}>{count > 99 ? "99+" : count}</b> : null}</span>
          <span>Carrito</span>
        </Link>
        <Link aria-current={pathname.startsWith("/tienda/cuenta") || pathname === "/tienda/ingresar" ? "page" : undefined} aria-label={accountName} href={accountHref}><UserRound aria-hidden="true" /><span>{managementRole ? "Admin" : "Cuenta"}</span></Link>
      </nav>
    </>
  );
}
