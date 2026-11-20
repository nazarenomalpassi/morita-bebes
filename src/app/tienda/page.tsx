import { ArrowRight, MessageCircle, PackageCheck, ShoppingBag, Store } from "lucide-react";
import Image from "next/image";
import Link from "next/link";

import { HeroCarousel } from "@/components/store/hero-carousel";
import { ProductCard } from "@/components/store/product-card";
import { buildWhatsAppHref } from "@/lib/store/contact";
import { storePrice } from "@/lib/store/display";
import { resolveStoreImage } from "@/lib/store/images";
import { getStoreContext, listStoreProducts } from "@/lib/store/queries";
import { WHOLESALE_MINIMUM_DEFAULT } from "@/lib/store/types";

export default async function StoreHomePage() {
  const [context, featured, newProducts] = await Promise.all([
    getStoreContext(),
    listStoreProducts({ limit: 8, sort: "featured", availability: "in_stock" }),
    listStoreProducts({ limit: 12, sort: "newest", availability: "in_stock" }),
  ]);
  const categories = [...context.categories].sort((left, right) => {
    if (left.is_featured_online === right.is_featured_online) return left.name.localeCompare(right.name, "es");
    return left.is_featured_online ? -1 : 1;
  });
  const whatsappHref = buildWhatsAppHref(context.settings.whatsapp, context.settings.whatsapp_prefill);
  const wholesaleMinimum = storePrice(context.settings.minimum_wholesale_amount ?? WHOLESALE_MINIMUM_DEFAULT);
  const featuredIds = new Set(featured.map((product) => product.id));
  const freshProducts = newProducts.filter((product) => !featuredIds.has(product.id)).slice(0, 4);

  return (
    <>
      <HeroCarousel banners={context.banners} fallbackSubtitle={context.settings.homepage_message} fallbackTitle={context.settings.homepage_title} whatsappHref={whatsappHref} />

      <section aria-labelledby="home-categorias" className="store-section store-category-section store-reveal">
        <div className="store-section-heading">
          <h2 id="home-categorias">Comprá por categoría</h2>
          <Link href="/tienda/productos">Ver todo <ArrowRight aria-hidden="true" /></Link>
        </div>
        <ul className="store-category-bubbles">
          {categories.map((category) => {
            const image = resolveStoreImage(category.image_path);
            return (
              <li key={category.id}>
                <Link className="store-category-bubble" href={`/tienda/productos?categoria=${category.slug}`}>
                  <span className="store-category-bubble-art">
                    {image ? <Image alt="" fill sizes="112px" src={image} /> : <Store aria-hidden="true" />}
                  </span>
                  <span className="store-category-bubble-name">{category.name}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </section>

      {featured.length ? (
        <section aria-labelledby="home-destacados" className="store-section store-reveal">
          <div className="store-section-heading">
            <h2 id="home-destacados">Elegidos por Morita</h2>
            <Link href="/tienda/productos">Ver todos <ArrowRight aria-hidden="true" /></Link>
          </div>
          <div className="store-product-grid">{featured.map((product) => <ProductCard key={product.id} product={product} />)}</div>
        </section>
      ) : null}

      <section aria-labelledby="home-como-comprar" className="store-steps">
        <div className="store-steps-inner store-reveal">
          <h2 id="home-como-comprar">Comprar en Morita es así de simple</h2>
          <ol>
            <li><span className="store-step-icon"><ShoppingBag aria-hidden="true" /></span><strong>Armá tu carrito</strong><p>Elegí entre productos con stock real del local.</p></li>
            <li><span className="store-step-icon"><PackageCheck aria-hidden="true" /></span><strong>Generá el pedido</strong><p>Queda guardado en tu cuenta con el detalle y el total.</p></li>
            <li><span className="store-step-icon"><MessageCircle aria-hidden="true" /></span><strong>Coordinamos por WhatsApp</strong><p>Confirmamos disponibilidad, pago y si retirás o te lo enviamos.</p></li>
          </ol>
        </div>
      </section>

      {context.brands.length ? (
        <section aria-labelledby="home-marcas" className="store-section store-brands-section store-reveal">
          <div className="store-section-heading">
            <h2 id="home-marcas">Las marcas que ya conocés</h2>
          </div>
          <ul className="store-brand-chips">
            {context.brands.map((brand) => (
              <li key={brand.id}><Link href={`/tienda/productos?marca=${brand.id}`}>{brand.name}</Link></li>
            ))}
          </ul>
        </section>
      ) : null}

      {freshProducts.length ? (
        <section aria-labelledby="home-nuevos" className="store-section store-reveal">
          <div className="store-section-heading">
            <h2 id="home-nuevos">Recién llegados</h2>
            <Link href="/tienda/productos?orden=newest">Ver novedades <ArrowRight aria-hidden="true" /></Link>
          </div>
          <div className="store-product-grid">{freshProducts.map((product) => <ProductCard key={product.id} product={product} />)}</div>
        </section>
      ) : null}

      <section aria-labelledby="home-mayoristas" className="store-wholesale-band store-reveal">
        <div>
          <h2 id="home-mayoristas">¿Tenés un comercio?</h2>
          <p>Abrí tu cuenta mayorista y comprá con precios especiales sobre el mismo stock del local. Pedidos desde {wholesaleMinimum}.</p>
          <Link className="store-primary-button" href="/tienda/mayoristas"><span>Conocer la compra mayorista</span><ArrowRight aria-hidden="true" /></Link>
        </div>
      </section>
    </>
  );
}
