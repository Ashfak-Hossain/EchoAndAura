# Brand

The name, the mark and the wordmark are all rights reserved, like the code:
see [LICENSE](../LICENSE).

The Ryyvex identity: one mark, one wordmark, three colours. Everything
that draws them reads [src/lib/brand/marks.ts](../src/lib/brand/marks.ts), so
a change there reaches the site, the icons and the share image together.

## The mark

**Pulse r**: the lowercase **r** of the name, drawn as one round-capped
stroke, a thinner **echo** of it outside, and the marigold dot, the
**aura**. The two shoulders share one centre, which is what makes the outer
stroke read as an echo; both strokes end level at the bottom. Each cut's
`viewBox` hugs its ink, so centring the `viewBox` centres the mark.

| Cut                  | Use                                     | Shapes                                       |
| -------------------- | --------------------------------------- | -------------------------------------------- |
| Full (`MARK`)        | 32 px and up: headers, cards, app icons | the r, its echo, the dot                     |
| Small (`MARK_SMALL`) | under 32 px: favicons, tiny UI          | the r alone, heavier, with the dot set apart |

The small cut keeps a gap of about one pixel between the r and the dot at
16 px. Without it the dot merges into the stroke and the mark reads as a
plain r.

## The wordmark

`ryyvex`, lowercase, in **Archivo Bold** (the site's heading font, SIL OFL)
with the site's -0.02em tracking, all in the ink colour: the dot is the only
accent. It is stored as **outlines**, one path, not text, so icons, images
and emails never depend on the font.

**The lockup** puts the full mark left of the wordmark: the mark 1.8× the
wordmark's height, centred on it, with a gap of 0.54× that height.

## Colours

| Name     | Hex       | Role                                                                                |
| -------- | --------- | ----------------------------------------------------------------------------------- |
| Charcoal | `#1C1A17` | Ink on paper; the background for dark uses                                          |
| Paper    | `#FBFAF8` | Background; ink on charcoal                                                         |
| Marigold | `#EDA43C` | The dot only, or the whole mark on the app icon and favicon; the share card (below) |

One-colour versions (charcoal, paper or marigold throughout) are allowed for
single-ink uses such as prints; `mono` on the components draws them.

## In code

- **Web:** `BrandLogo` (lockup) and `BrandMark` (`small` for the cut) in
  [src/components/brand.tsx](../src/components/brand.tsx). The ink follows
  `currentColor`; size them by height (`h-6 w-auto`). Decorative by default:
  give `title` where the logo is the only label.
- **App icon** (`/icon` 512 px, `/apple-icon` 180 px): the full mark, all
  marigold, centred on full-bleed charcoal, its longer side 64% of the square
  (`APP_ICON_FILL`). That keeps the ink inside the maskable safe zone (a
  40%-radius circle), so the manifest lists it for both `any` and
  `maskable`. At 66% the echo's bottom cap would cross it.
- **Favicon** (`src/app/favicon.ico`, 16/32/48 px): the small cut, all
  marigold, centred on a rounded charcoal tile at 74% (`FAVICON_FILL`).
- **Share image** (`opengraph-image`, ADR-092): a ticket stub. A charcoal
  ticket, 44 px inside a **marigold ground**, with a perforation 845 px in:
  the headline on the main part (Archivo ExtraBold, the only place that
  face is used), and the full mark all marigold with `ryyvex.org` on the
  stub. This is the one place marigold may be a ground or a line of text
  (the small line above the headline), and only in this layout.
- **Email header** (`public/brand/email-logo-ryyvex.png`, `EMAIL_LOGO`): the lockup
  on white, shown 28 px high and drawn at 3x. A hosted PNG because mail apps
  drop SVG; white, not transparent, so dark-mode apps never put charcoal on
  charcoal. Its alt text, `ryyvex`, is what shows with images blocked.
  Gmail caches images by URL: if the logo changes, give the file a new name.
- **Ticket PDF**: the lockup in black, as vector paths, top right. The ticket
  is black on white so it prints the same everywhere.
- **Developer docs site**: the same favicon (`docs-site/app/icon.svg`) and
  the lockup in the nav (`docs-site/components/brand-logo.tsx`). The docs
  site is its own package, so it reads a generated copy of the brand data
  (`docs-site/lib/brand.generated.ts`).

**After changing the mark or the wordmark**, run `pnpm brand:assets`. It
rewrites the favicon, the email PNG and the docs site's icon and data copy.
`tests/unit/brand.test.ts` fails while any of them is stale.

## Don't

- Stretch, rotate, outline or add effects (shadows, gradients, glows).
- Recolour beyond the three colours, or use marigold for anything but the dot,
  the all-marigold icons and the share card. The wordmark stays one colour.
- Use the full mark under 32 px; use the small cut.
- Set the wordmark in live text in place of the outlines.

## Regenerating the wordmark outlines

Only needed if the font, weight or tracking changes. Download the static
**Archivo-Bold.ttf, version 2.001**, from `fonts/ttf/` in the
[Omnibus-Type/Archivo](https://github.com/Omnibus-Type/Archivo) repository
(not the variable font Google Fonts serves, whose outlines differ). With
`opentype.js`, lay out `ryyvex` glyph by glyph at 100 units per em: advance
by each glyph's width minus `0.02 × 100` tracking, plus the kerning to the
next glyph. Join every glyph's `toPathData(2)` into `WORDMARK.d` in
`marks.ts`, and set its `viewBox` to the union of the glyphs' bounding
boxes; `LOCKUP` is derived from it. Then run `pnpm brand:assets`.
