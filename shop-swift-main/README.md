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

A new region with an empty edge cache still waits for the backend. If the backend
sleeps, use an always-on backend plan to avoid that first-request cold start.
Verify a Preview deployment before merging: check `/api/catalog/products` returns
JSON, then compare repeated requests using the `x-vercel-cache` response header.
The repository homepage points to `touch-of-art26.vercel.app`; verify that the
separately supplied `touch-of-art25.vercel.app` is connected to this repository
before expecting these changes there.
