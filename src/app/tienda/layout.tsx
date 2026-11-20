import type { Metadata } from "next";
import { MessageCircle } from "lucide-react";
import { Suspense } from "react";

import { StoreCartProvider } from "@/components/store/cart-provider";
import { StoreFooter } from "@/components/store/store-footer";
import { StoreHeader } from "@/components/store/store-header";
import { StoreToast } from "@/components/store/store-toast";
import { buildWhatsAppHref } from "@/lib/store/contact";
import { storePrice } from "@/lib/store/display";
import { getStoreContext } from "@/lib/store/queries";
import { RETAIL_MINIMUM_DEFAULT, WHOLESALE_MINIMUM_DEFAULT } from "@/lib/store/types";

import "./store.css";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "https://morita-bebes.vercel.app"),
  title: { absolute: "Morita Bebés · Pañalera y productos para bebés", template: "%s · Morita Bebés" },
  description: "Pañalera online en Río Tercero: pañales, higiene, alimentación, chupetes, mamaderas y todo para tu bebé. Compras minoristas y mayoristas con stock real.",
  manifest: "/tienda/manifest.webmanifest",
  alternates: { canonical: "/tienda" },
  openGraph: {
    title: "Morita Bebés",
    description: "Productos que miman. Pañalera online minorista y mayorista.",
    images: [{ url: "/store/hero-morita.webp", width: 1536, height: 1024, alt: "Morita Bebés" }],
    locale: "es_AR",
    type: "website",
  },
};

export default async function StoreLayout({ children }: { children: React.ReactNode }) {
  const context = await getStoreContext();
  const name = context.profile
    ? `${context.profile.first_name} ${context.profile.last_name}`
    : context.managementName;
  const whatsappHref = buildWhatsAppHref(context.settings.whatsapp, context.settings.whatsapp_prefill);
  const retailMinimum = storePrice(context.settings.minimum_retail_amount ?? RETAIL_MINIMUM_DEFAULT);
  const wholesaleMinimum = storePrice(context.settings.minimum_wholesale_amount ?? WHOLESALE_MINIMUM_DEFAULT);
  const delivery = context.settings.shipping_message?.trim() || "Retiro en el local o envío coordinado por WhatsApp";
  const announcement = context.accountType === "wholesale"
    ? `Cuenta mayorista · Pedidos desde ${wholesaleMinimum} · ${delivery}`
    : `Compras desde ${retailMinimum} · ${delivery}`;
  const categories = [...context.categories]
    .sort((left, right) => {
      if (left.is_featured_online !== right.is_featured_online) return left.is_featured_online ? -1 : 1;
      return left.name.localeCompare(right.name, "es");
    })
    .map((category) => ({ name: category.name, slug: category.slug }));

  return (
    <StoreCartProvider>
      <div className="store-shell">
        <Suspense>
          <StoreHeader announcement={announcement} categories={categories} customerName={name} managementRole={context.managementRole} whatsappHref={whatsappHref} />
        </Suspense>
        <main id="contenido">{children}</main>
        {whatsappHref ? <a aria-label="Escribinos por WhatsApp" className="store-whatsapp-floating" href={whatsappHref} rel="noreferrer" target="_blank"><MessageCircle aria-hidden="true" /></a> : null}
        <StoreToast />
        <StoreFooter
          address={context.settings.address}
          delivery={delivery}
          instagram={context.settings.instagram_url}
          retailMinimum={retailMinimum}
          whatsapp={context.settings.whatsapp}
          wholesaleMinimum={wholesaleMinimum}
        />
      </div>
    </StoreCartProvider>
  );
}
