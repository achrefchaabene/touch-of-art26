# Welcome to your Lovable project

TODO: Document your project here


## Catalogue loading on Vercel

Deploy with this directory (`shop-swift-main`) as the Vercel Root Directory.
Set `VITE_API_URL` to the absolute backend origin in both Preview and Production
and redeploy. The `/api/catalog/products` function uses the same variable at runtime.
Public GET responses are cached at the Vercel edge for 60 seconds, with up to
300 seconds of stale-while-revalidate. Errors and mutations are never cached.
Admin initial loads and explicit stock refreshes use the backend directly.
The browser also restores a catalogue saved within the last five minutes and
refreshes it in the background. Prices/stock shown from cache can be temporarily
outdated; checkout must validate current stock/prices on the backend.

An empty edge cache can delay the background refresh, while the deployment snapshot
below handles the initial display. Use an always-on backend to avoid API cold starts.
Verify a Preview deployment before merging: check `/api/catalog/products` returns
JSON, then compare repeated requests using the `x-vercel-cache` response header.
The repository homepage points to `touch-of-art26.vercel.app`; verify that the
separately supplied `touch-of-art25.vercel.app` is connected to this repository
before expecting these changes there.


## First visit without an API wait

Production Vite builds fetch the real catalogue from `VITE_API_URL` and embed its
public storefront fields in a virtual module. No generated product data is committed.
New visitors render this snapshot immediately after JavaScript loads, even while
all API requests are pending. Background refresh replaces it, including empty lists
and deletions. A newer browser cache takes precedence; admin pages skip the snapshot.
The original fetch timestamp is preserved so merely opening the page does not renew
an old cache. Relative upload images become absolute backend URLs at build time.

The snapshot represents the last deployment, not a guarantee of current inventory.
Redeploy after major catalogue changes to update the initial display; live API
refresh still updates it at runtime. A configured backend failure fails the build
instead of deploying an empty catalogue. A cold backend can take up to two minutes
to answer during the build. Vercel builds require `VITE_API_URL`.

Backend changes defer PDF/OCR/Excel/image-processing imports until those features
are used and use lean MongoDB reads for catalogue lists while preserving string ids.
These reduce application work; they cannot override Render Free service suspension.
Use an always-on Render instance to remove hosting spin-up delays for live API calls,
login and checkout. This change does not alter the hosting plan or incur charges.

Validation: `npm test`, `npx tsc --noEmit -p tsconfig.app.json`, and
`VITE_API_URL=<backend-origin> npm run build`; backend:
`node --test test/catalogue.test.js`.

Deployment order: wait until the Render backend rollout is live and verify its
catalogue, then rebuild the Vercel frontend. Concurrent rollouts can capture a
transient empty catalogue during backend initialization. Rebuilding the frontend
after the backend is ready synchronizes the first-visit snapshot with current data.


## Paint before the React bundle

Production HTML includes a read-only storefront with the real deployment catalogue
(first 24 cards), so names, prices and first images can paint before the React bundle
or background API requests finish. React replaces this markup when it mounts and
provides search, cart and account interactions. Non-storefront routes hide the
preview. The full compiled stylesheet is inlined in HTML to avoid a render-blocking
CSS request. System fonts replace the external Google Fonts stylesheet; the 84 KB
logo is served as a 1.3 KB WebP thumbnail, and favicon URLs no longer change per visit.

The browser records First Contentful Paint locally in the HTML element's
`data-first-contentful-paint-ms` attribute for verification; this sends no telemetry.
FCP measures first visible content, not completed downloads or app interactivity.
It cannot guarantee sub-second rendering on every connection or device, especially
for external product images. The current production catalogue is empty following
the owner's demo-product removal, so populated-catalogue markup is tested with local
fixtures rather than recreating demo products in production.
