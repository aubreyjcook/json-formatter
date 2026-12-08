# JSON Formatter & Validator

A free, fast, privacy-friendly JSON formatter and validator that runs 100% in the browser —
and is ready to be monetized with Google AdSense.

## Features

- **Format** — pretty-print JSON with 2-space, 4-space, or tab indentation and optional key sorting
- **Validate** — strict RFC 8259 checking with the exact line, column, and character offset of the
  first error, plus warnings for duplicate keys and numbers that exceed JavaScript's safe integer range
- **Minify** — compact JSON for payloads and storage
- **Tree view** — collapsible interactive tree with type badges (capped at 20,000 nodes to stay responsive)
- **Syntax highlighting** in the output pane
- **Copy / Download**, a loadable sample, live validation while you type, error click-to-jump,
  Ctrl+Enter to format, dark/light themes
- **Privacy**: input never leaves the browser (important for AdSense policy and for users)

## Quick start

Node.js 22.12+ and pnpm 11 required.

```powershell
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
pnpm install
pnpm dev        # http://localhost:5173
```

```powershell
pnpm typecheck  # TypeScript only
pnpm build      # typecheck, then write dist/
pnpm preview    # serve the production build locally
```

Run the validator's test suite (uses Node's built-in type stripping):

```powershell
node --experimental-strip-types scripts/test-core.mts
```

## Monetizing with Google AdSense

The site is structured for AdSense approval and serving:

| File | Purpose |
| --- | --- |
| `index.html` | `<meta name="google-adsense-account">` tag, labeled ad slot, crawlable content |
| `src/ads.ts` | Consent gate + AdSense loader (no ad request before consent) |
| `privacy.html` | Privacy policy page (required by AdSense policy) |
| `public/ads.txt` | Publisher declaration (required for AdSense) |
| `public/robots.txt` / `public/sitemap.xml` | Crawling and indexing |

### Step-by-step setup

1. **Deploy first, apply second.** Build the site (`pnpm build` → `dist/`) and deploy it to a public
   HTTPS host (Netlify, Vercel, Cloudflare Pages, GitHub Pages, or any static hosting). AdSense
   reviews the live site, and ads only work on HTTPS.
2. **Apply for AdSense** at [adsense.google.com](https://adsense.google.com). A site with original
   content and a privacy policy has the best chance of approval. The tool page already includes a
   real "About JSON" article; add more unique content if you want to strengthen the application.
3. **Get your publisher ID** (`ca-pub-XXXXXXXXXXXXXXXX`) after approval (the "Sites" page shows it)
   and create a **display ad unit** to get a slot ID.
4. **Configure the build:**
   - `.env` (development) and/or `.env.production` (production build):
     `VITE_ADSENSE_CLIENT=ca-pub-XXXXXXXXXXXX`, `VITE_ADSENSE_SLOT=1234567890`
   - `public/ads.txt`: replace `pub-XXXXXXXXXXXXXXXX` with your publisher ID.
   - `public/robots.txt` and `public/sitemap.xml`: replace `https://example.com`.
   - `index.html` and `privacy.html`: replace the canonical URLs and the contact address.
5. **Rebuild and redeploy.** With a real client ID configured, the consent banner appears on first
   visit and the ad slot fills after the visitor accepts.
6. **More ad units?** Copy the ad-slot block in `index.html` (or add `ins.adsbygoogle` elements in
   `src/ads.ts` for more units), or enable **Auto ads** in the AdSense dashboard.

### Cookie consent notes

- The built-in banner (Accept / Decline) gates **all** ad requests until the visitor chooses, and
  the choice is stored in `localStorage`. A "Reset advertising consent" link is in the footer and
  on the privacy page.
- For visitors in the EEA, UK, and Switzerland, Google requires a **certified consent management
  platform (CMP)** for personalized ads. For production traffic from those regions, use Google's
  own CMP ("Privacy & messaging" in the AdSense dashboard, formerly Funding Choices) and replace
  the banner logic in `src/ads.ts` with its consent API.

## Configuration

| Variable | Meaning |
| --- | --- |
| `VITE_APP_TITLE` | Site title used in `<title>` and branding |
| `VITE_ADSENSE_CLIENT` | Google AdSense publisher ID (`ca-pub-…`) |
| `VITE_ADSENSE_SLOT` | Ad unit slot ID for the tool page display ad |

Leave `VITE_ADSENSE_CLIENT` at its `ca-pub-XXXXXXXXXXXXXXXX` placeholder and the ad slot renders a
neutral placeholder instead of serving ads.

## Project layout

```
index.html                 Tool page: app shell, SEO tags, ad slot, content for AdSense review
privacy.html               Privacy policy (required by AdSense)
src/main.ts                App logic: formatting, validation UX, tabs, copy/download, theme
src/core.ts                Strict JSON validator (line/column errors, warnings)
src/format.ts              Pretty-print / minify / syntax highlighting
src/tree.ts                Collapsible tree view
src/ads.ts                 AdSense consent gate and loader
src/privacy.ts             Privacy page interactions (reset consent)
src/style.css              Shared styles (dark/light themes)
public/ads.txt             AdSense publisher declaration
public/robots.txt          Crawler rules + sitemap reference
public/sitemap.xml         Sitemap for the tool and privacy pages
vite.config.ts             Multi-page build (index + privacy)
```

## Privacy & data

All JSON processing happens client-side; no input is ever sent to a server. The only stored data
is two `localStorage` preferences (theme, ad consent). See `privacy.html` for the full policy.
