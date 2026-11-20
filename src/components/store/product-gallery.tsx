"use client";

import Image from "next/image";
import { useState } from "react";

import { ProductMedia } from "@/components/store/product-media";
import { resolveStoreImage } from "@/lib/store/images";

type GalleryImage = { id: string; storage_path: string; alt_text: string | null };

export function ProductGallery({ brand, categorySlug, images, name }: { brand?: string | null; categorySlug?: string | null; images: GalleryImage[]; name: string }) {
  const [active, setActive] = useState(0);
  const current = images[active];

  return (
    <div className="store-product-gallery">
      <div className="store-product-gallery-main">
        {current ? (
          <Image alt={current.alt_text || name} fill key={current.id} priority sizes="(max-width: 820px) 100vw, 52vw" src={resolveStoreImage(current.storage_path)!} />
        ) : (
          <ProductMedia alt={name} brand={brand} categorySlug={categorySlug} imagePath={null} priority />
        )}
      </div>
      {images.length > 1 ? (
        <div className="store-product-thumbnails">
          {images.map((image, index) => (
            <button aria-current={index === active} aria-label={`Ver imagen ${index + 1} de ${images.length}`} key={image.id} onClick={() => setActive(index)} type="button">
              <Image alt="" fill sizes="80px" src={resolveStoreImage(image.storage_path)!} />
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
