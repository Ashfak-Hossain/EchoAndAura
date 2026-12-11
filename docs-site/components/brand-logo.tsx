import { BRAND_COLORS, LOCKUP, MARK, WORDMARK } from '@/lib/brand.generated';

/**
 * The app's lockup (docs/BRAND.md), drawn from a generated copy of its brand
 * data. Ink follows `currentColor`, so it reads on the light and dark themes;
 * the dot stays marigold. Decorative: the nav link names it.
 */
export function BrandLogo({ className }: { className?: string }) {
  return (
    <svg viewBox={LOCKUP.viewBox} className={className} aria-hidden="true">
      <g transform={LOCKUP.markTransform}>
        {MARK.strokes.map((part) => (
          <path
            key={part.d}
            d={part.d}
            fill="none"
            stroke="currentColor"
            strokeWidth={part.width}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ))}
        <circle cx={MARK.dot.cx} cy={MARK.dot.cy} r={MARK.dot.r} fill={BRAND_COLORS.marigold} />
      </g>
      <g transform={LOCKUP.wordmarkTransform}>
        <path d={WORDMARK.d} fill="currentColor" />
      </g>
    </svg>
  );
}
