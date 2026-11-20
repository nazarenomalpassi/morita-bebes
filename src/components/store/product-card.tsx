"use client";

import { Check, Plus } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { useStoreCart } from "@/components/store/cart-provider";
import { ProductMedia } from "@/components/store/product-media";
import { displayProductName, storePrice } from "@/lib/store/display";
import type { StoreProduct } from "@/lib/store/types";

export function ProductCard({ product }: { index?: number; product: StoreProduct }) {
  const { addProduct } = useStoreCart();
  const [state, setState] = useState<"idle" | "added" | "error">("idle");
  const [message, setMessage] = useState("");
  const timer = useRef<number | undefined>(undefined);
  const stock = Number(product.current_stock);
  const name = displayProductName(product.name);
  const price = storePrice(product.display_price);
  const available = stock > 0 && price !== null && (product.price_kind !== "wholesale" || product.wholesale_available);
  const href = `/tienda/productos/${product.slug}`;

  useEffect(() => () => window.clearTimeout(timer.current), []);

  function add() {
    const result = addProduct(product);
    setState(result.ok ? "added" : "error");
    setMessage(result.ok ? `${name} se agregó al carrito.` : result.message ?? "No disponible.");
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setState("idle"), 2200);
  }

  return (
    <article className={`store-product-card${stock <= 0 ? " is-sold-out" : ""}`}>
      <Link aria-label={name} className="store-product-media" href={href}>
        <ProductMedia alt={name} brand={product.brand_name ?? product.category_name} categorySlug={product.category_slug} imagePath={product.cover_image_path} />
        <span className="store-product-badges">
          {stock <= 0 ? <span className="store-badge is-muted">Sin stock</span> : null}
          {stock > 0 && product.is_new ? <span className="store-badge">Nuevo</span> : null}
        </span>
      </Link>
      <div className="store-product-card-body">
        <span className="store-product-meta">{product.brand_name ?? product.category_name ?? "Morita Bebés"}</span>
        <h3><Link href={href}>{name}</Link></h3>
        <div className="store-product-price-row">
          <div className="store-product-price">
            <strong>{price ?? "Consultar"}</strong>
            {product.price_kind === "wholesale" ? <small>Precio mayorista</small> : null}
          </div>
          <button
            aria-label={available ? `Agregar ${name} al carrito` : `${name} no está disponible`}
            className={`store-add-button${state === "added" ? " is-added" : ""}`}
            disabled={!available}
            onClick={add}
            title={available ? "Agregar al carrito" : "No disponible"}
            type="button"
          >
            {state === "added" ? <Check aria-hidden="true" /> : <Plus aria-hidden="true" />}
          </button>
        </div>
        <span aria-live="polite" className={`store-card-feedback${state === "error" ? " is-error" : ""}`}>{state === "error" ? message : state === "added" ? "Agregado" : ""}</span>
      </div>
    </article>
  );
}
