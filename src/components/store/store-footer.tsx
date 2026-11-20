import { AtSign, MapPin, MessageCircle, Truck } from "lucide-react";
import Link from "next/link";

import { StoreLogo } from "@/components/store/store-logo";
import { buildWhatsAppHref, getInstagramContact } from "@/lib/store/contact";

export function StoreFooter({
  address,
  delivery,
  instagram,
  retailMinimum,
  whatsapp,
  wholesaleMinimum,
}: {
  address?: string | null;
  delivery: string;
  instagram?: string | null;
  retailMinimum: string | null;
  whatsapp?: string | null;
  wholesaleMinimum: string | null;
}) {
  const whatsappHref = buildWhatsAppHref(whatsapp);
  const instagramContact = getInstagramContact(instagram);
  const storeAddress = address?.trim() ? `${address.trim()}, Río Tercero, Córdoba` : "Río Tercero, Córdoba";

  return (
    <footer className="store-footer">
      <div className="store-footer-inner">
        <div className="store-footer-brand">
          <StoreLogo size="lg" />
          <p className="store-footer-tagline">productos que miman</p>
          <p>Pañales, higiene y todo lo que tu bebé necesita, con stock real del local y atención cercana.</p>
        </div>
        <div>
          <h2>Comprar</h2>
          <Link href="/tienda/productos">Todos los productos</Link>
          <Link href="/tienda/carrito">Mi carrito</Link>
          <Link href="/tienda/cuenta">Mi cuenta y pedidos</Link>
          <Link href="/tienda/mayoristas">Compras mayoristas</Link>
        </div>
        <div>
          <h2>Cómo compramos</h2>
          {retailMinimum ? <span>Compra minorista desde {retailMinimum}</span> : null}
          {wholesaleMinimum ? <span>Compra mayorista desde {wholesaleMinimum}</span> : null}
          <span><Truck aria-hidden="true" /> {delivery}</span>
        </div>
        <div>
          <h2>Contacto</h2>
          {whatsappHref ? <a href={whatsappHref} rel="noreferrer" target="_blank"><MessageCircle aria-hidden="true" /> WhatsApp {whatsapp}</a> : null}
          {instagramContact ? <a href={instagramContact.href} rel="noreferrer" target="_blank"><AtSign aria-hidden="true" /> Instagram {instagramContact.label}</a> : null}
          <span><MapPin aria-hidden="true" /> {storeAddress}</span>
        </div>
      </div>
      <div className="store-footer-legal">© {new Date().getFullYear()} Morita Bebés</div>
    </footer>
  );
}
