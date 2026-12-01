# Runtime Ready consultancy relaunch

Updated: 2026-12-01. Aidan approved the visible preview and explicitly requested publication to runtimeready.com.

## Source and preview

Worktree: `C:/Users/Aidan/.codex/worktrees/rr-relaunch/hydrogen-astro`, created from refreshed `origin/main` at `f4ae52d`. The older `hydrogen-astro` checkout has unrelated unfinished changes and was left untouched. The separate projects-hub draft was not merged.

Preview: http://127.0.0.1:8801/ (server left running for review). This is local to this computer.

From this worktree, after installing the pinned dependencies if needed:

```powershell
$env:ASTRO_TELEMETRY_DISABLED='1'
node node_modules/astro/astro.js build
node node_modules/astro/astro.js preview --host 127.0.0.1 --port 8801
```

For live editing, use `node node_modules/astro/astro.js dev --host 127.0.0.1 --port 8801` instead of preview. Stop the existing preview first if reusing the port. Production-preview pages need a rebuild and browser reload after edits.

## Result

- New consultancy homepage with all four service pillars, four expandable portfolio entries, engagement process, consulting/project/managed pricing, interactive ROI calculator and contact section.
- Existing approved RR vector paths and favicon assets retained. Navy, white and restrained rust accent; no external fonts or stock imagery on the new pages.
- Centralized business content and typed optional portfolio fields for future images, outcomes, technologies, case studies and demos. No empty links or invented evidence.
- Business email `arnolda@runtimeready.com` was confirmed by Aidan on 2026-12-01. Consultation links compose an email requesting a free 30-minute call, including availability and time zone. No appointment is booked automatically. Personal contact details are excluded.
- No functioning contact form, booking system or verified legal/privacy routes existed. The template contact page was replaced; no fake legal links were added.
- Blog, category, pagination and elements page generators retired. Original content remains in the repository. Netlify redirects old routes to the homepage or work section; the local Astro preview does not execute Netlify redirect rules.
- Existing public tools, authentication, Netlify functions, DNS, hosting configuration, dependencies and lockfile are unchanged.

## Validation

- Frozen install with pnpm 8.15.9 succeeded; no dependency upgrades.
- Full Astro 4.11.5 production build succeeded (5 Astro routes plus copied public tools). Tested under local Node 24.22.3; existing Netlify Node 20 configuration is preserved. The hosted build has not been run for this change.
- `node --test tests/roi.test.mjs`: 7 tests pass. Covers exact requested defaults, negative benefits, zero investment, zero monthly benefit, seasonal operation, invalid/huge values and near-zero denominators.
- Default result: 624 hours, $21,840 recovered labor value, $7,588 investment, $14,252 net benefit, 2.6 months payback, 188% ROI.
- Scoped TypeScript check for calculator controller and content data passes. Scoped Prettier check passes. No repository ESLint configuration or lint script exists.
- Browser reviewed at approximately 355px, 768px and 1309px CSS viewport widths (browser zoom affects the viewport override). No horizontal overflow. Verified menu open/close and Escape focus, keyboard portfolio expansion, anchors, immediate calculation, invalid-input feedback, negative returns, zero investment and reset. No browser console warnings/errors on the homepage.
- Corrected inherited Tailwind container padding and reset-event timing discovered in browser QA.
- New homepage loads one approximately 3.2 kB minified JavaScript module (1.35 kB gzip), no React hydration or API requests. Social PNG is 1200×630 and was visually reviewed.
- Existing build warnings: outdated Browserslist data, unused swiper safelist, large shared chunks for existing apps. They do not block the build and the large chunks are not referenced by the new homepage.

## Files changed

Modified:

- `package.json` — calculator test script only.
- `public/_redirects` — retired personal/template routes.
- `src/config/config.json`, `src/config/menu.json` — business metadata and navigation.
- `src/pages/index.astro`, `src/pages/contact.astro`, `src/pages/404.astro` — business pages.

Added:

- `src/layouts/Consultancy.astro`
- `src/components/consultancy/Brand.astro`
- `src/components/consultancy/SystemsDiagram.astro`
- `src/components/consultancy/Portfolio.astro`
- `src/components/consultancy/Pricing.astro`
- `src/components/consultancy/RoiCalculator.astro`
- `src/components/consultancy/Contact.astro`
- `src/data/consultancy.ts`
- `src/styles/consultancy.css`
- `src/lib/roi.mjs`
- `src/scripts/roi-calculator.ts`
- `tests/roi.test.mjs`
- `public/images/runtime-ready-social.svg`, `public/images/runtime-ready-social.png`
- `docs/runtime-ready-relaunch.md`

Removed route generators:

- `src/pages/[regular].astro`
- `src/pages/posts/[single].astro`
- `src/pages/categories/[category].astro`
- `src/pages/page/[slug].astro`

## Review and release

No implementation blockers remain. Aidan approved the visible preview and requested production publication on 2026-12-01. Production was refreshed and still points to the implementation base f4ae52d, with no intervening changes. Netlify automatically publishes main. Release only this scoped worktree and verify the resulting deployment and live calculator; do not include other checkout drafts.

After the meeting, prioritize approved case studies and screenshots, then safe demo environments and service pages. The pricing handout and advanced animation remain deferred. An optional spam-protected consultation form can be considered later; keep personal email and phone private.
