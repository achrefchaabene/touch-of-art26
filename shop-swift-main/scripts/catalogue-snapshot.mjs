import { inlineStorefront } from "./storefront-html.mjs";

// Only public storefront fields belong in the initial JavaScript bundle.
export function publicProduct(product, origin) {
  const id = product.id || product._id;
  if (typeof id !== "string" || typeof product.name !== "string" ||
      !Number.isFinite(product.price) || !Number.isFinite(product.stock)) {
    throw new Error("Invalid product in build-time catalogue");
  }
  const image = typeof product.image === "string" && product.image
    ? new URL(product.image, `${origin}/`).href : "";
  return {
    id, name: product.name, description: product.description || "",
    barcode: product.barcode, barcodes: product.barcodes,
    price: product.price, salePrice: product.salePrice ?? null,
    image, category: product.category || "", stock: product.stock,
    rating: product.rating ?? 0,
  };
}

export async function buildCatalogue(origin, request = fetch) {
  const response = await request(`${origin}/api/products`, {
    // A sleeping backend should delay the build, never the first visitor.
    signal: AbortSignal.timeout(120_000),
    headers: { Accept: "application/json" },
  });
  if (!response.ok) throw new Error(`Catalogue build failed: HTTP ${response.status}`);
  const products = await response.json();
  if (!Array.isArray(products)) throw new Error("Catalogue build returned invalid JSON");
  return { origin, generatedAt: Date.now(), products: products.map(p => publicProduct(p, origin)) };
}

export function catalogueSnapshotPlugin() {
  let config;
  let snapshotPromise;
  const getSnapshot = origin => snapshotPromise ??= buildCatalogue(origin);
  const id = "virtual:catalogue-snapshot";
  return {
    name: "catalogue-snapshot",
    enforce: "post",
    configResolved(resolved) { config = resolved; },
    resolveId(source) { if (source === id) return `\0${id}`; },
    async load(source) {
      if (source !== `\0${id}`) return;
      const origin = (config.env.VITE_API_URL || "").trim().replace(/\/+$/, "");
      if (config.command !== "build" || !origin) {
        if (config.command === "build" && process.env.VERCEL) {
          throw new Error("Set VITE_API_URL to build the first-visit catalogue");
        }
        return "export default null;";
      }
      const url = new URL(origin);
      if (!["http:", "https:"].includes(url.protocol)) throw new Error("Invalid VITE_API_URL");
      const snapshot = await getSnapshot(origin);
      this.info(`Bundled ${snapshot.products.length} public products for first visits`);
      return `export default ${JSON.stringify(snapshot)};`;
    },
    async generateBundle(_options, bundle) {
      const html = bundle["index.html"];
      if (!html || html.type !== "asset") throw new Error("Missing storefront HTML");
      const origin = (config.env.VITE_API_URL || "").trim().replace(/\/+$/, "");
      const snapshot = origin ? await getSnapshot(origin) : null;
      html.source = inlineStorefront(String(html.source), snapshot, bundle);
    },
  };
}
