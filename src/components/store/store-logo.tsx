// The brand mark (public/brand/morita-logo.svg) drawn inline so the script
// lettering uses the page's own brand font on every device. It is a logotype:
// its lavender and blush colors are the brand's and stay as they are;
// the lettering is drawn larger than in the file so it reads at header size.
export function StoreLogo({ size = "md" }: { size?: "sm" | "md" | "lg" }) {
  return (
    <svg aria-hidden="true" className={`store-logo store-logo-${size}`} focusable="false" viewBox="0 0 360 360">
      <circle cx="180" cy="180" fill="#B9B4E8" r="176" />
      <text fill="#F8E3DF" fontFamily={'"Morita Script", "Segoe Script", cursive'} fontSize="140" textAnchor="middle" x="180" y="229">morita</text>
    </svg>
  );
}
