import type { Metadata } from "next";
import { BadgeCheck, PackageCheck, Truck } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";

import { ProductCard } from "@/components/store/product-card";
import { ProductDetailActions } from "@/components/store/product-detail-actions";
import { ProductGallery } from "@/components/store/product-gallery";
import { quantity } from "@/lib/format";
import { displayProductName, isLowStock, stockLabel, storePrice } from "@/lib/store/display";
import { resolveStoreImage } from "@/lib/store/images";
import { getStoreContext, listStoreProducts } from "@/lib/store/queries";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { STORE_ORGANIZATION_SLUG } from "@/lib/store/types";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const supabase = await createServerSupabaseClient();
  const [product, metadataResult] = await Promise.all([
    listStoreProducts({ slug, limit: 1 }).then((products) => products[0]),
    supabase.rpc("get_store_product_metadata", { p_organization_slug: STORE_ORGANIZATION_SLUG, p_product_slug: slug }).maybeSingle(),
  ]);
  if (!product) return { title: "Producto no encontrado" };
  const publicMetadata = metadataResult.data;
  const name = displayProductName(product.name);
  return {
    title: publicMetadata?.seo_title || name,
    description: publicMetadata?.seo_description || product.description?.slice(0, 160) || `${name} en Morita Bebés. Stock y precio actualizados.`,
    alternates: { canonical: `/tienda/productos/${product.slug}` },
    openGraph: { title: name, description: product.description ?? undefined, images: product.cover_image_path ? [resolveStoreImage(product.cover_image_path)!] : ["/store/hero-morita.webp"] },
  };
}

export default async function StoreProductPage({ params }: Props) {
  const { slug } = await params;
  const product = (await listStoreProducts({ slug, limit: 1 }))[0];
  if (!product) notFound();
  const supabase = await createServerSupabaseClient();
  const [{ data: images }, sameLine, sameCategory, context] = await Promise.all([
    supabase.from("product_images").select("id, storage_path, alt_text, is_primary, sort_order").eq("product_id", product.id).order("is_primary", { ascending: false }).order("sort_order"),
    product.category_slug && product.brand_id ? listStoreProducts({ category: product.category_slug, brandId: product.brand_id, limit: 5, availability: "in_stock" }) : Promise.resolve([]),
    product.category_slug ? listStoreProducts({ category: product.category_slug, limit: 5, availability: "in_stock" }) : Promise.resolve([]),
    getStoreContext(),
  ]);
  const related = [...sameLine, ...sameCategory].filter((item, index, list) => list.findIndex((other) => other.id === item.id) === index);
  const gallery = images?.length ? images : product.cover_image_path ? [{ id: "cover", storage_path: product.cover_image_path, alt_text: product.name, is_primary: true, sort_order: 0 }] : [];
  const stock = Number(product.current_stock);
  const name = displayProductName(product.name);
  const price = storePrice(product.display_price);
  const delivery = context.settings.shipping_message?.trim() || "Retiro en el local o envío coordinado por WhatsApp";
  const relatedProducts = related.filter((item) => item.id !== product.id).slice(0, 4);
  const structuredData = {
    "@context": "https://schema.org",
    "@type": "Product",
    name,
    brand: product.brand_name ? { "@type": "Brand", name: product.brand_name } : undefined,
    category: product.category_name ?? undefined,
    description: product.description ?? undefined,
    image: product.cover_image_path ? [resolveStoreImage(product.cover_image_path)] : undefined,
    offers: product.display_price !== null && product.price_kind !== "wholesale" ? {
      "@type": "Offer",
      priceCurrency: "ARS",
      price: Number(product.display_price),
      availability: stock > 0 ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
    } : undefined,
  };

  return (
    <div className="store-product-page store-page">
      <script dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData).replace(/</g, "\\u003c") }} type="application/ld+json" />
      <nav aria-label="Ruta de navegación">
        <ol className="store-breadcrumbs">
          <li><Link href="/tienda">Inicio</Link></li>
          <li><Link href="/tienda/productos">Productos</Link></li>
          {product.category_name ? <li><Link href={`/tienda/productos?categoria=${product.category_slug}`}>{product.category_name}</Link></li> : null}
        </ol>
      </nav>
      <div className="store-product-detail">
        <ProductGallery brand={product.brand_name} categorySlug={product.category_slug} images={gallery} name={name} />
        <div className="store-product-info">
          {product.brand_name ? <Link className="store-product-eyebrow" href={`/tienda/productos?marca=${product.brand_id}`}>{product.brand_name}</Link> : null}
          <h1>{name}</h1>
          {product.category_name ? <Link className="store-category-pill" href={`/tienda/productos?categoria=${product.category_slug}`}>{product.category_name}</Link> : null}
          <div className="store-product-detail-price">{price ?? "Consultar precio"}<small>{product.price_kind === "wholesale" ? "Precio mayorista de tu cuenta" : "Precio final por unidad"}</small></div>
          <div className={`store-stock-line ${stock <= 0 ? "is-empty" : isLowStock(stock) ? "is-low" : "is-available"}`}><span aria-hidden="true" />{stockLabel(stock, product.unit)}</div>
          {product.price_kind === "wholesale" && Number(product.minimum_quantity) > 1 ? <p className="store-minimum-note">Compra mínima de este producto: {quantity.format(Number(product.minimum_quantity))} {product.unit}.</p> : null}
          <ProductDetailActions product={product} />
          <div className="store-product-assurances">
            <div><Truck aria-hidden="true" /><span><strong>Entrega</strong><small>{delivery}</small></span></div>
            <div><PackageCheck aria-hidden="true" /><span><strong>Stock real del local</strong><small>Lo que ves disponible está en la pañalera.</small></span></div>
            <div><BadgeCheck aria-hidden="true" /><span><strong>Tu pedido queda registrado</strong><small>Lo confirmamos con vos por WhatsApp antes de cobrar.</small></span></div>
          </div>
          {product.description ? <div className="store-product-description"><h2>Sobre este producto</h2><p>{product.description}</p></div> : null}
        </div>
      </div>
      {relatedProducts.length ? (
        <section aria-labelledby="relacionados" className="store-related">
          <div className="store-section-heading"><h2 id="relacionados">También te puede servir</h2></div>
          <div className="store-product-grid">{relatedProducts.map((item) => <ProductCard key={item.id} product={item} />)}</div>
        </section>
      ) : null}
    </div>
  );
}
