// The brand mark drawn with the page's own fonts, so the script lettering is
// identical on every device (an <img> SVG cannot load the brand font).
export function StoreLogo({ size = "md" }: { size?: "sm" | "md" | "lg" }) {
  return (
    <span aria-hidden="true" className={`store-logo store-logo-${size}`}>
      <span>morita</span>
    </span>
  );
}
