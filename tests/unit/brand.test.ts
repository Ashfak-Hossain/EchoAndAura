import { readFileSync } from 'node:fs';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { render } from '@react-email/components';
import { describe, expect, it } from 'vitest';
import { BrandLogo, BrandMark } from '@/components/brand';
import {
  BRAND_COLORS,
  EMAIL_LOGO,
  LOCKUP,
  MARK,
  MARK_SMALL,
  tileTransform,
  WORDMARK,
  type Mark,
} from '@/lib/brand/marks';
import { APP_ICON_FILL } from '@/lib/brand/og';
import {
  BRAND_NOTICE,
  docsBrandModule,
  FAVICON_FILL,
  faviconSvg,
  lockupSvg,
  README_LOGOS,
  readmeLogoSvg,
} from '@/lib/brand/svg';
import manifest from '@/app/manifest';
import { EmailLayout } from '@/server/email/templates/layout';
import type { EmailSender } from '@/server/email/templates/view';

const box = (viewBox: string) => viewBox.split(' ').map(Number);
const marigoldFills = (svg: string) =>
  svg.match(new RegExp(`fill="${BRAND_COLORS.marigold}"`, 'g')) ?? [];

/** Where a mark's viewBox lands in the 100-unit tile under tileTransform. */
function placed(mark: Mark, fill: number) {
  const m = /translate\(([-\d.]+) ([-\d.]+)\) scale\(([\d.]+)\)/.exec(tileTransform(mark, fill));
  const [tx, ty, s] = (m ?? []).slice(1).map(Number) as [number, number, number];
  const [x, y, w, h] = box(mark.viewBox) as [number, number, number, number];
  return { left: tx + x * s, top: ty + y * s, right: tx + (x + w) * s, bottom: ty + (y + h) * s };
}

// docs/BRAND.md: one source of truth for the mark and the wordmark.
describe('brand data', () => {
  it('has a full mark with the r and its echo, and a small cut with the r alone', () => {
    expect(MARK.strokes).toHaveLength(2);
    expect(MARK_SMALL.strokes).toHaveLength(1);
    for (const mark of [MARK, MARK_SMALL]) expect(box(mark.viewBox)).toHaveLength(4);
  });

  it('keeps the small cut heavier than the full mark, so it holds at 16 px', () => {
    const heaviest = Math.max(...MARK.strokes.map((s) => s.width));
    expect(MARK_SMALL.strokes[0]!.width).toBeGreaterThan(heaviest);
  });

  it('outlines "ryyvex" as one ink path: the dot is the only accent', () => {
    expect(WORDMARK.d).toMatch(/^M[\d.-]/);
    expect(lockupSvg({ width: 3, height: 1 })).toContain(
      `<path d="${WORDMARK.d}" fill="${BRAND_COLORS.ink}"`,
    );
  });

  it('derives the lockup from the parts: mark 1.8x the wordmark height, centred', () => {
    const [, wy, , wh] = box(WORDMARK.viewBox) as [number, number, number, number];
    const [, top, , height] = box(LOCKUP.viewBox) as [number, number, number, number];
    expect(height).toBeCloseTo(1.8 * wh, 1);
    expect(top + height / 2).toBeCloseTo(wy + wh / 2, 1);
  });
});

describe('web components', () => {
  it('draw the ink in currentColor and only the dot in marigold', () => {
    const logo = renderToStaticMarkup(h(BrandLogo, {}));
    expect(logo).toContain('stroke="currentColor"');
    expect(marigoldFills(logo)).toHaveLength(1);
    expect(logo).toContain(`<path d="${WORDMARK.d}" fill="currentColor"`);
    expect(logo).toContain(`viewBox="${LOCKUP.viewBox}"`);
  });

  it('go one colour when mono', () => {
    const logo = renderToStaticMarkup(h(BrandLogo, { mono: true }));
    expect(logo).not.toContain(BRAND_COLORS.marigold);
  });

  it('are decorative unless given a title, then a named image', () => {
    expect(renderToStaticMarkup(h(BrandMark, {}))).toContain('aria-hidden="true"');
    const named = renderToStaticMarkup(h(BrandLogo, { title: 'ryyvex' }));
    expect(named).toContain('role="img"');
    expect(named).toContain('aria-label="ryyvex"');
    expect(named).not.toContain('aria-hidden');
  });

  it('use the small cut, without the echo, when asked', () => {
    const small = renderToStaticMarkup(h(BrandMark, { small: true }));
    expect(small).toContain(MARK_SMALL.strokes[0]!.d);
    for (const s of MARK.strokes) expect(small).not.toContain(s.d);
  });
});

describe('icons', () => {
  it('build the favicon tile from the small cut, all marigold on charcoal', () => {
    const svg = faviconSvg();
    expect(svg).toContain(MARK_SMALL.strokes[0]!.d);
    expect(svg).toContain(`fill="${BRAND_COLORS.ink}"`);
    expect(svg).toContain(`stroke="${BRAND_COLORS.marigold}"`);
    for (const s of MARK.strokes) expect(svg).not.toContain(s.d);
  });

  it('centre the mark in the favicon and app icon tiles at their fill', () => {
    for (const [mark, fill] of [
      [MARK_SMALL, FAVICON_FILL],
      [MARK, APP_ICON_FILL],
    ] as const) {
      const p = placed(mark, fill);
      expect((p.left + p.right) / 2).toBeCloseTo(50, 1);
      expect((p.top + p.bottom) / 2).toBeCloseTo(50, 1);
      expect(Math.max(p.right - p.left, p.bottom - p.top)).toBeCloseTo(fill, 1);
    }
  });

  it('ship favicon.ico as 16, 32 and 48 px PNG frames (pnpm brand:assets)', () => {
    const ico = readFileSync('src/app/favicon.ico');
    expect(ico.readUInt16LE(2)).toBe(1);
    const count = ico.readUInt16LE(4);
    const sizes = Array.from({ length: count }, (_, i) => ico.readUInt8(6 + 16 * i));
    expect(sizes).toEqual([16, 32, 48]);
    for (let i = 0; i < count; i++) {
      const offset = ico.readUInt32LE(6 + 16 * i + 12);
      expect(ico.subarray(offset + 1, offset + 4).toString('latin1')).toBe('PNG');
    }
  });

  // The manifest lists /icon as maskable; launchers may crop to a circle of
  // radius 40 around the centre. This mark's farthest ink is its round caps
  // and the dot (each shoulder's arc peaks well inside), so check those.
  it('keep the app icon ink inside the maskable safe circle', () => {
    const p = placed(MARK, APP_ICON_FILL);
    const s = (p.right - p.left) / box(MARK.viewBox)[2]!;
    const [x0, y0] = box(MARK.viewBox) as [number, number];
    const reach = (x: number, y: number, r: number) =>
      Math.hypot(p.left + (x - x0) * s - 50, p.top + (y - y0) * s - 50) + r * s;
    const caps = MARK.strokes.flatMap((st) => {
      const n = (st.d.match(/-?[\d.]+/g) ?? []).map(Number);
      return [
        reach(n[0] ?? 0, n[1] ?? 0, st.width / 2),
        reach(n.at(-2) ?? 0, n.at(-1) ?? 0, st.width / 2),
      ];
    });
    expect(Math.max(...caps, reach(MARK.dot.cx, MARK.dot.cy, MARK.dot.r))).toBeLessThanOrEqual(40);
  });

  it('list the app icon for any and maskable use', () => {
    const icons = manifest().icons ?? [];
    expect(icons.filter((i) => i.src === '/icon').map((i) => i.purpose)).toEqual([
      'any',
      'maskable',
    ]);
  });
});

// `pnpm brand:assets` writes these; each test fails when its file is stale.
describe('generated brand files', () => {
  it('ship the emailed logo as a 3x PNG of the size the email shows', () => {
    const png = readFileSync(`public${EMAIL_LOGO.path}`);
    expect(png.subarray(1, 4).toString('latin1')).toBe('PNG');
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([
      EMAIL_LOGO.width * EMAIL_LOGO.scale,
      EMAIL_LOGO.height * EMAIL_LOGO.scale,
    ]);
  });

  it('draw the emailed lockup on white with the marigold dot as its one accent', () => {
    const svg = lockupSvg({ width: 3, height: 1, background: '#ffffff' });
    expect(svg).toContain('fill="#ffffff"');
    expect(marigoldFills(svg)).toHaveLength(1);
  });

  it('name the emailed logo for Ryyvex, so no cached old logo is shown', () => {
    expect(EMAIL_LOGO.path).toBe('/brand/email-logo-ryyvex.png');
  });

  it('give the docs site the same favicon and an exact copy of the brand data', () => {
    expect(readFileSync('docs-site/app/icon.svg', 'utf8')).toBe(faviconSvg());
    expect(readFileSync('docs-site/lib/brand.generated.ts', 'utf8')).toBe(docsBrandModule());
  });

  it('give the README a transparent lockup in charcoal for light and paper for dark', () => {
    for (const theme of ['light', 'dark'] as const) {
      const svg = readmeLogoSvg(theme);
      expect(readFileSync(README_LOGOS[theme].path, 'utf8')).toBe(svg);
      expect(svg).not.toContain('<rect');
      expect(svg).toContain(`stroke="${README_LOGOS[theme].ink}"`);
    }
    expect(README_LOGOS.dark.ink).toBe(BRAND_COLORS.paper);
  });

  it('say in every text file that the artwork is all rights reserved (ADR-091)', () => {
    expect(BRAND_NOTICE).toContain('All rights reserved: see LICENSE.');
    expect(BRAND_NOTICE).not.toMatch(/AGPL|TRADEMARKS/);
    const files = [
      'docs-site/app/icon.svg',
      'docs-site/lib/brand.generated.ts',
      README_LOGOS.light.path,
      README_LOGOS.dark.path,
    ];
    for (const file of files) {
      expect(readFileSync(file, 'utf8'), file).toContain(BRAND_NOTICE);
    }
  });
});

describe('email header', () => {
  it('shows the hosted logo at its display size, named for blocked images', async () => {
    const sender: EmailSender = {
      siteUrl: 'https://echoandaura.com',
      contactEmail: null,
      contactPhone: null,
      organizerName: 'Raj',
      organizerAddress: null,
    };
    const html = await render(h(EmailLayout, { preview: 'p', sender, children: 'body' }));
    const img = /<img[^>]*>/.exec(html)?.[0] ?? '';
    expect(img).toContain(`src="https://echoandaura.com${EMAIL_LOGO.path}"`);
    expect(img).toContain(`width="${EMAIL_LOGO.width}"`);
    expect(img).toContain(`height="${EMAIL_LOGO.height}"`);
    expect(img).toContain('alt="ryyvex"');
  });
});
