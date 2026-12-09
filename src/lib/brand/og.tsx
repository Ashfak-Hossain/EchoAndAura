import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { BRAND_COLORS, LOCKUP, MARK, tileTransform, WORDMARK } from './marks';

/**
 * ADR-042: the site's generated images: the default share card and the
 * icons. Rendered once at build time (the files are static), with the Noto
 * Sans the ticket PDF already ships, so no font is fetched from the network.
 */
export const BRAND_DARK = '#1c1a17';
export const BRAND_LIGHT = '#fbfaf8';

const FONT_DIR = join(process.cwd(), 'src/server/pdf/fonts');

export async function brandFonts() {
  const [regular, bold] = await Promise.all([
    readFile(join(FONT_DIR, 'NotoSans-Regular.ttf')),
    readFile(join(FONT_DIR, 'NotoSans-Bold.ttf')),
  ]);
  return [
    { name: 'Noto Sans', data: regular, weight: 400 as const, style: 'normal' as const },
    { name: 'Noto Sans', data: bold, weight: 700 as const, style: 'normal' as const },
  ];
}

/**
 * The app icon (docs/BRAND.md): the full mark, all marigold, on a full-bleed
 * charcoal square; platforms round the corners themselves. The mark's longer
 * side fills 64% of the square: at 66% the echo's bottom cap would cross the
 * maskable safe zone (a 40%-radius circle) by 0.75 units; at 64% the ink
 * reaches 39.5.
 */
export const APP_ICON_FILL = 64;

export function AppIcon() {
  return (
    <div style={{ width: '100%', height: '100%', display: 'flex', background: BRAND_DARK }}>
      <svg width="100%" height="100%" viewBox="0 0 100 100">
        <g transform={tileTransform(MARK, APP_ICON_FILL)}>{markElements(BRAND_COLORS.marigold)}</g>
      </svg>
    </div>
  );
}

/**
 * The full mark's strokes in `ink` and its dot in marigold, as plain
 * elements: next/og (Satori) accepts only intrinsic elements inside <svg>,
 * not a component.
 */
function markElements(ink: string) {
  return [
    ...MARK.strokes.map((s) => (
      <path
        key={s.d}
        d={s.d}
        fill="none"
        stroke={ink}
        strokeWidth={s.width}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    )),
    <circle
      key="dot"
      cx={MARK.dot.cx}
      cy={MARK.dot.cy}
      r={MARK.dot.r}
      fill={BRAND_COLORS.marigold}
    />,
  ];
}

/** The lockup in paper and marigold, for the charcoal share card. */
export function LogoOnDark({ height }: { height: number }) {
  const [, , w, h] = LOCKUP.viewBox.split(' ').map(Number) as [number, number, number, number];
  return (
    <svg width={Math.round((height * w) / h)} height={height} viewBox={LOCKUP.viewBox}>
      <g transform={LOCKUP.markTransform}>{markElements(BRAND_LIGHT)}</g>
      <g transform={LOCKUP.wordmarkTransform}>
        <path d={WORDMARK.d} fill={BRAND_LIGHT} />
      </g>
    </svg>
  );
}
