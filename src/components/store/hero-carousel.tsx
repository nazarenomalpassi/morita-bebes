"use client";

import { ArrowRight, ChevronLeft, ChevronRight, MessageCircle } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useState } from "react";

import { resolveStoreImage } from "@/lib/store/images";
import type { StoreBanner } from "@/lib/store/types";

type Slide = Pick<StoreBanner, "id" | "title" | "subtitle" | "image_path" | "cta_href" | "cta_label">;

export function HeroCarousel({
  banners,
  fallbackSubtitle,
  fallbackTitle,
  whatsappHref,
}: {
  banners: StoreBanner[];
  fallbackSubtitle?: string | null;
  fallbackTitle?: string | null;
  whatsappHref?: string;
}) {
  const [active, setActive] = useState(0);
  const slides: Slide[] = banners.length ? banners : [{
    id: "fallback",
    title: fallbackTitle || "Todo para acompañar sus primeros momentos",
    subtitle: fallbackSubtitle || "Pañales, cuidado, alimentación y juegos elegidos con cariño.",
    image_path: "/store/hero-morita.webp",
    cta_href: "/tienda/productos",
    cta_label: "Ver productos",
  }];
  const slide = slides[Math.min(active, slides.length - 1)];
  const image = resolveStoreImage(slide.image_path) ?? "/store/hero-morita.webp";
  const move = (direction: number) => setActive((value) => (value + direction + slides.length) % slides.length);

  return (
    <section aria-label="Presentación" aria-roledescription={slides.length > 1 ? "carrusel" : undefined} className="store-hero">
      <div className="store-hero-inner">
        <div className="store-hero-copy" key={slide.id}>
          <p className="store-hero-script">productos que miman</p>
          <h1>{slide.title}</h1>
          {slide.subtitle ? <p className="store-hero-lead">{slide.subtitle}</p> : null}
          <div className="store-hero-actions">
            <Link className="store-primary-button" href={slide.cta_href || "/tienda/productos"}>
              <span>{slide.cta_label || "Ver productos"}</span><ArrowRight aria-hidden="true" />
            </Link>
            {whatsappHref ? (
              <a className="store-secondary-button" href={whatsappHref} rel="noreferrer" target="_blank">
                <MessageCircle aria-hidden="true" /><span>Consultar por WhatsApp</span>
              </a>
            ) : null}
          </div>
          {slides.length > 1 ? (
            <div className="store-hero-controls">
              <button aria-label="Anterior" onClick={() => move(-1)} type="button"><ChevronLeft aria-hidden="true" /></button>
              <div className="store-hero-dots">
                {slides.map((item, index) => (
                  <button aria-current={index === active} aria-label={`Mostrar ${index + 1} de ${slides.length}`} key={item.id} onClick={() => setActive(index)} type="button" />
                ))}
              </div>
              <button aria-label="Siguiente" onClick={() => move(1)} type="button"><ChevronRight aria-hidden="true" /></button>
            </div>
          ) : null}
        </div>
        <div aria-hidden="true" className="store-hero-art">
          <div className="store-crib-mobile">
            <span className="store-crib-bar" />
            <span className="store-crib-string s1"><i /></span>
            <span className="store-crib-string s2"><i /></span>
            <span className="store-crib-string s3"><i /></span>
            <span className="store-crib-string s4"><i /></span>
          </div>
          <div className="store-hero-photo" key={image}>
            <Image alt="" fill priority sizes="(max-width: 800px) 80vw, 44vw" src={image} />
          </div>
        </div>
      </div>
    </section>
  );
}
