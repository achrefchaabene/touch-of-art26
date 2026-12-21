# Touch of Art storefront

The Vite/React storefront runs on Vercel; the Express/MongoDB backend runs on Render.
The production storefront is https://touch-of-art25.vercel.app/.

## Live catalogue without application redeploys

Production builds emit Vercel Build Output API ISR functions for the homepage and
`/api/catalog/products`, with public build-time fallback responses. Product names,
prices and the first 24 cards are present in HTML before JavaScript starts. CSS is
inlined, fonts use system fallbacks, and the logo thumbnail is 1.3 KB.

After successful product/category/stock mutations, the backend requests on-demand
regeneration of both HTML and JSON. It waits for confirmed fresh responses before
sending `X-Catalogue-Publication: published`. Each request carries a server-only
revalidation secret and a unique publication id; the response must echo the latter,
so an old cache hit is not mistaken for completed publication. Failed publication
returns `pending` while preserving the successful database write. The admin shows
that status without suggesting a duplicate save. Requests are coalesced, pending
work retries every 30 seconds, and startup requests a fresh publication. A 60-second
ISR expiration also covers changes made outside these application routes.

The live HTML includes an escaped JSON bootstrap. React reads it instead of the
old catalogue compiled at deployment and continues refreshing public data in the
background. Public bootstrap data excludes purchase prices and authentication data.
Admin catalogue loads bypass public caches. Old browser catalogue caches use a new
version key. Regeneration errors return uncacheable 503 responses so ISR can retain
the last successful page.

## One-time deployment setup

Configure `VITE_API_URL` as the absolute Render backend origin in the intended Vercel
project and environments. Set a strong random `CATALOGUE_REVALIDATE_TOKEN` as a Secret
in Vercel and the same server-only value in Render. Set Render's
`PUBLIC_STOREFRONT_URL=https://touch-of-art25.vercel.app`. Never prefix the secret
with `VITE_` and never commit it. Preview environments should use a separate token;
Render publishes only to the configured production origin.

Deploy the ISR functions and backend integration once, then verify successful
on-demand publication and an edge/ISR cache hit. Subsequent catalogue edits do not
require builds. Generated `.vercel/output` files include private prerender settings
and are gitignored. Vercel builds intentionally fail if the publication secret is
missing, rather than deploying an unconfigured integration.

## Validation

Frontend: `npm test`, `npx tsc --noEmit -p tsconfig.app.json`.
Backend: `node --test test/cataloguePublisher.test.js test/catalogue.test.js`.
Local build: configure the backend origin and a local-only revalidation token,
then run `npm run build`. Do not commit generated output or environment files.

Tests cover regenerated additions/edits/deletions, live bootstrap precedence,
escaping, upstream failure handling, failed-publication retries, concurrent edits,
and waiting for publication before completing mutation responses. Production test
products are not required and the removed demo catalogue is not recreated.

## Performance and free-tier limits

ISR serves persisted HTML from Vercel's CDN without requiring each new visitor to
wait for Render. The prior static implementation measured 696 ms First Contentful
Paint in one fresh Chrome Incognito session with an empty catalogue; this is not
a performance guarantee for ISR, real product images, every region or every device.
Publication takes time after a save; new visitors see the updated page after that
publication succeeds. Revalidation failures preserve old content and retry.
Vercel and Render free-tier usage limits still apply. No paid plans are enabled.
