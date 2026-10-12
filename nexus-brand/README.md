# Nexus brand pack

Symbol = your reader-with-ponytail artwork, traced to clean vector. Wordmark "Nexus" is outlined
(Poppins Medium), so no font install is needed anywhere.

## 1. PWA + favicon (copy to your app's `public/` folder)
Copy everything in `pwa/` (except `*.svg` sources if you like) into `public/`:
`icon-192.png, icon-512.png, icon-maskable-192.png, icon-maskable-512.png, apple-touch-icon.png,
favicon.svg, favicon.ico, manifest.webmanifest`. Then paste `pwa/head-snippet.html` into index.html.
- `icon-*` = rounded square, `icon-maskable-*` = full-bleed with the artwork inside Android's safe zone.
- Favicon uses a simplified solid version of the symbol so it stays readable at 16-32 px.

## 2. React logo + watermark (copy `react/` to `src/components/brand/`)
```jsx
import NexusLogo from './brand/NexusLogo';
import NexusWatermark from './brand/NexusWatermark';

<NexusLogo variant="horizontal" height={36} />            // header
<NexusLogo variant="stacked" height={220} />              // splash / about (with KIUT STUDY HUB)
<NexusLogo variant="symbol" height={28} />                // bottom nav, avatars
<NexusLogo variant="wordmark" height={28} />
<NexusLogo variant="horizontal" mono />                   // single colour via currentColor

<div style={{ position: 'relative' }}>                    // document viewer
  <DocumentViewer />
  <NexusWatermark variant="full" opacity={0.06} label={user.name} />
</div>
```
Themes: the logo follows CSS variables from `nexus-logo.css`. Set `data-theme="dark|light|golden|neon"`
on `<html>` (or use classes `.theme-dark` etc). Or force one with `<NexusLogo theme="golden" />`.
**Please adjust the 4 colour sets in `nexusThemes.js` and `nexus-logo.css` to your real theme palettes.**
Needs React 17+ (uses `useId` when available). The CSS import works in Vite and CRA.

## 3. Static files
- `svg/` and `png/`: bronze, black and white versions of symbol, wordmark, stacked and horizontal logos.
- `watermark/`: black and white transparent versions (symbol, full, horizontal) for baking into images or PDFs.
- `preview-themes.png`: how the React components look in the four themes.
