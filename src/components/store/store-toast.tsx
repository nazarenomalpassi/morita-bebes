"use client";

import { Check, X } from "lucide-react";
import Link from "next/link";
import { useEffect } from "react";

import { useStoreCart } from "@/components/store/cart-provider";
import { displayProductName } from "@/lib/store/display";

export function StoreToast() {
  const { count, dismissNotice, notice } = useStoreCart();

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(dismissNotice, 4200);
    return () => window.clearTimeout(timer);
  }, [dismissNotice, notice]);

  if (!notice) return null;
  return (
    <div className="store-toast" key={notice.id} role="status">
      <span className="store-toast-icon"><Check aria-hidden="true" /></span>
      <p><strong>{displayProductName(notice.name)}</strong> ya está en tu carrito ({count} {count === 1 ? "producto" : "productos"}).</p>
      <Link className="store-toast-link" href="/tienda/carrito" onClick={dismissNotice}>Ver carrito</Link>
      <button aria-label="Cerrar aviso" className="store-toast-close" onClick={dismissNotice} type="button"><X aria-hidden="true" /></button>
    </div>
  );
}
