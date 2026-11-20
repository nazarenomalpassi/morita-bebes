import Image from "next/image";
import {
  Baby,
  Backpack,
  Droplets,
  Gift,
  Heart,
  Milk,
  Package,
  Puzzle,
  Scissors,
  Shirt,
  Smile,
  Sparkles,
  Utensils,
  type LucideIcon,
} from "lucide-react";

import { categoryVisual } from "@/lib/store/display";
import { resolveStoreImage } from "@/lib/store/images";

const icons: Record<string, LucideIcon> = {
  baby: Baby,
  backpack: Backpack,
  droplets: Droplets,
  gift: Gift,
  heart: Heart,
  milk: Milk,
  package: Package,
  puzzle: Puzzle,
  scissors: Scissors,
  shirt: Shirt,
  smile: Smile,
  sparkles: Sparkles,
  utensils: Utensils,
};

export function ProductMedia({
  alt,
  brand,
  categorySlug,
  imagePath,
  priority = false,
  sizes = "(max-width: 640px) 50vw, (max-width: 1100px) 33vw, 25vw",
}: {
  alt: string;
  brand?: string | null;
  categorySlug?: string | null;
  imagePath?: string | null;
  priority?: boolean;
  sizes?: string;
}) {
  const src = resolveStoreImage(imagePath);
  if (!src) {
    const visual = categoryVisual(categorySlug);
    const Icon = icons[visual.icon] ?? Heart;
    return (
      <span className={`store-product-placeholder tone-${visual.tone}`}>
        <span className="store-product-placeholder-mark"><Icon aria-hidden="true" strokeWidth={1.6} /></span>
        {brand ? <span className="store-product-placeholder-brand">{brand}</span> : null}
      </span>
    );
  }
  return <Image alt={alt} fill priority={priority} sizes={sizes} src={src} />;
}
