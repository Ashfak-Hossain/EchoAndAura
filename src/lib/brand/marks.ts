/**
 * The brand (docs/BRAND.md): one source of truth for every rendering of the
 * mark and the wordmark: the site, generated icons and share images, emails
 * and the ticket PDF. Plain data: no React, no fonts, safe on server and client.
 * The artwork here is not under the AGPL: TRADEMARKS.md (ADR-087).
 */

/** Charcoal ink, warm paper and the marigold accent (globals.css tokens). */
export const BRAND_COLORS = { ink: '#1C1A17', paper: '#FBFAF8', marigold: '#EDA43C' } as const;

export interface Stroke {
  d: string;
  width: number;
}
export interface Mark {
  viewBox: string;
  /** Round-capped strokes, drawn in the ink colour. */
  strokes: readonly Stroke[];
  /** The aura: the marigold dot, the only accent in the identity. */
  dot: { cx: number; cy: number; r: number };
}

/**
 * The full mark, "Pulse r", for 32 px and up: a lowercase r drawn as one
 * stroke, a thinner echo of it outside, and the marigold dot. The two
 * shoulders share one centre (52, 50), which is what makes the outer stroke
 * read as an echo; their caps end level at the bottom. The viewBox hugs the
 * ink with a 2-unit margin, so centring the viewBox centres the mark.
 */
export const MARK: Mark = {
  viewBox: '8 6 78 88',
  strokes: [
    { d: 'M30 86 L30 50 A22 22 0 0 1 52 28', width: 12 },
    { d: 'M14 88 L14 50 A38 38 0 0 1 52 12', width: 8 },
  ],
  dot: { cx: 74, cy: 30, r: 10 },
};

/**
 * The small cut, for favicons and anything under 32 px: no echo, a heavier
 * stroke, and the dot set further off so a 1 px gap survives at 16 px.
 */
export const MARK_SMALL: Mark = {
  viewBox: '21 19 77 78',
  strokes: [{ d: 'M32 86 L32 52 A22 22 0 0 1 54 30', width: 18 }],
  dot: { cx: 84, cy: 35, r: 12 },
};

/**
 * "ryyvex" outlined from Archivo Bold 2.001 (SIL OFL, the site heading font):
 * 100 units per em, kerning on, the site wordmark tracking of -0.02em, via
 * opentype.js. Outlines, so no renderer needs the font. One path, all ink:
 * the dot is the only accent. How to regenerate: docs/BRAND.md.
 */
export const WORDMARK = {
  viewBox: '6.4 -53.9 299.9 72.7',
  d: 'M20.30 0L6.40 0L6.40-52.60L17.90-52.60L19-44.40L19.70-44.40Q21.20-48.30 24.15-51.10Q27.10-53.90 31.90-53.90L31.90-53.90Q33.60-53.90 35-53.55Q36.40-53.20 37.10-52.90L37.10-52.90L37.10-40.30L32.80-40.30Q20.30-40.30 20.30-26.30L20.30-26.30L20.30 0ZM50 18.80L50 18.80Q46.20 18.80 43.80 18.25Q41.40 17.70 40.70 17.50L40.70 17.50L40.70 8.10L46.80 8.10Q50.50 8.10 53.20 5.65Q55.90 3.20 57 0L57 0L36.40-52.60L51.10-52.60L60.10-28.30Q60.70-26.60 61.45-24Q62.20-21.40 62.95-18.70Q63.70-16 64.30-13.90L64.30-13.90L64.80-13.90Q65.30-15.80 66.05-18.45Q66.80-21.10 67.55-23.70Q68.30-26.30 68.80-28.20L68.80-28.20L76.30-52.60L90.30-52.60L72.40-2.50Q70.30 3.40 67.55 8.20Q64.80 13 60.55 15.90Q56.30 18.80 50 18.80ZM102.70 18.80L102.70 18.80Q98.90 18.80 96.50 18.25Q94.10 17.70 93.40 17.50L93.40 17.50L93.40 8.10L99.50 8.10Q103.20 8.10 105.90 5.65Q108.60 3.20 109.70 0L109.70 0L89.10-52.60L103.80-52.60L112.80-28.30Q113.40-26.60 114.15-24Q114.90-21.40 115.65-18.70Q116.40-16 117-13.90L117-13.90L117.50-13.90Q118-15.80 118.75-18.45Q119.50-21.10 120.25-23.70Q121-26.30 121.50-28.20L121.50-28.20L129-52.60L143-52.60L125.10-2.50Q123 3.40 120.25 8.20Q117.50 13 113.25 15.90Q109 18.80 102.70 18.80ZM176 0L161.40 0L141.80-52.60L156.50-52.60L164.20-30.40Q164.80-28.70 165.65-25.90Q166.50-23.10 167.35-20Q168.20-16.90 168.90-14.40L168.90-14.40L169.40-14.40Q170.10-16.70 170.90-19.75Q171.70-22.80 172.55-25.65Q173.40-28.50 174-30.40L174-30.40L181.70-52.60L195.70-52.60L176 0ZM224.40 1.20L224.40 1.20Q211.40 1.20 204.65-5.45Q197.90-12.10 197.90-26.30L197.90-26.30Q197.90-40.40 204.60-47.10Q211.30-53.80 224.10-53.80L224.10-53.80Q236.10-53.80 242.40-47.35Q248.70-40.90 248.70-26.80L248.70-26.80L248.70-23.20L212.00-23.20Q212.20-16.20 215.00-12.65Q217.80-9.10 224.40-9.10L224.40-9.10Q229.20-9.10 232.15-11.50Q235.10-13.90 235.10-18.60L235.10-18.60L248.70-18.60Q248.70-12 245.60-7.60Q242.50-3.20 237.05-1Q231.60 1.20 224.40 1.20ZM212.20-32L212.20-32L234.40-32Q234.40-38.10 231.65-40.80Q228.90-43.50 224.30-43.50L224.30-43.50Q218.60-43.50 215.75-40.65Q212.90-37.80 212.20-32ZM266.60 0L250.90 0L270-27.30L252.30-52.60L269-52.60L279-36.80L279.50-36.80L289.60-52.60L305.30-52.60L287.50-27.40L306.30 0L289.90 0L278.50-17.90L278-17.90L266.60 0Z',
} as const;

/**
 * The horizontal lockup: the mark 1.8× the wordmark height, centred on it,
 * a gap of 0.54× the height between them (the approved artwork).
 */
export const LOCKUP = (() => {
  const [wx, wy, ww, wh] = WORDMARK.viewBox.split(' ').map(Number) as [
    number,
    number,
    number,
    number,
  ];
  const [mx, my, mw, mh] = MARK.viewBox.split(' ').map(Number) as [number, number, number, number];
  const height = 1.8 * wh;
  const scale = height / mh;
  const markWidth = mw * scale;
  const gap = 0.54 * wh;
  const top = wy + wh / 2 - height / 2;
  return {
    viewBox: `0 ${round(top)} ${round(markWidth + gap + ww)} ${round(height)}`,
    /** Places the mark's own coordinates in the lockup (SVG transform). */
    markTransform: `translate(0 ${round(top)}) scale(${round(scale, 4)}) translate(${-mx} ${-my})`,
    /** Places the wordmark's own coordinates in the lockup (SVG transform). */
    wordmarkTransform: `translate(${round(markWidth + gap - wx)} 0)`,
  };
})();

/**
 * The emailed logo (docs/BRAND.md): a hosted PNG, since mail clients drop
 * SVG. Shown 28 px high; the file is drawn at 3x for sharp screens.
 * `pnpm brand:assets` writes it to `public${EMAIL_LOGO.path}`. Gmail caches
 * images by URL, so a changed logo gets a new file name.
 */
export const EMAIL_LOGO = (() => {
  const [, , w, h] = LOCKUP.viewBox.split(' ').map(Number) as [number, number, number, number];
  const height = 28;
  return {
    path: '/brand/email-logo-ryyvex.png',
    width: Math.round((height * w) / h),
    height,
    scale: 3,
  };
})();

/**
 * Places a mark in the middle of a 100-unit square tile, its longer side
 * filling `fill` units (SVG transform). The favicon and the app icon use it,
 * so a change to a mark's viewBox keeps both centred.
 */
export function tileTransform(mark: Mark, fill: number): string {
  const [x, y, w, h] = mark.viewBox.split(' ').map(Number) as [number, number, number, number];
  const scale = fill / Math.max(w, h);
  const tx = 50 - (w * scale) / 2 - x * scale;
  const ty = 50 - (h * scale) / 2 - y * scale;
  return `translate(${round(tx)} ${round(ty)}) scale(${round(scale, 4)})`;
}

function round(n: number, places = 2): number {
  const f = 10 ** places;
  return Math.round(n * f) / f;
}
