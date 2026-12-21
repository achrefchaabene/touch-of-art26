// Public catalogue only. Never forward cookies, credentials or mutation requests.
export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ message: "Method not allowed" });
  }
  const origin = (process.env.VITE_API_URL || "").trim().replace(/\/+$/, "");
  if (!/^https?:\/\//.test(origin)) {
    return res.status(503).json({ message: "VITE_API_URL must point to the backend" });
  }
  try {
    const upstream = await fetch(`${origin}/api/products`, {
      signal: AbortSignal.timeout(15000),
      headers: { Accept: "application/json" },
    });
    if (!upstream.ok) return res.status(502).json({ message: "Catalogue unavailable" });
    const products = await upstream.json();
    if (!Array.isArray(products)) throw new Error("Invalid catalogue");
    // Browsers revalidate; Vercel shares the cached response across visitors.
    // A stale response can cover a sleeping backend while it refreshes.
    res.setHeader("Cache-Control", "public, max-age=0, must-revalidate");
    res.setHeader("Vercel-CDN-Cache-Control", "public, s-maxage=60, stale-while-revalidate=300");
    return res.status(200).json(products);
  } catch {
    return res.status(502).json({ message: "Catalogue unavailable" });
  }
}
