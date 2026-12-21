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

export async function buildCatalogue(origin, request = fetch, timeoutMs = 120_000) {
  const response = await request(`${origin}/api/products`, {
    // A sleeping backend should delay the build, never the first visitor.
    signal: AbortSignal.timeout(timeoutMs),
    headers: { Accept: "application/json" },
  });
  if (!response.ok) throw new Error(`Catalogue build failed: HTTP ${response.status}`);
  const products = await response.json();
  if (!Array.isArray(products)) throw new Error("Catalogue build returned invalid JSON");
  return { origin, generatedAt: Date.now(), products: products.map(p => publicProduct(p, origin)) };
}

