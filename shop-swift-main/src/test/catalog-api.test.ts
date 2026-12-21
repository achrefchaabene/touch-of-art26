import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import handler from "../../api/catalog/products.js";
beforeEach(() => { vi.stubGlobal("AbortSignal", { timeout: () => new AbortController().signal }); });
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });
function reply() {
  const res = { setHeader: vi.fn(), status: vi.fn(), json: vi.fn() };
  res.status.mockReturnValue(res);
  return res;
}
describe("public edge catalogue", () => {
  it("caches only valid successful catalogue responses", async () => {
    vi.stubEnv("VITE_API_URL", "https://backend.example/");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => [] }));
    const res = reply();
    await handler({ method: "GET" }, res);
    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.setHeader).toHaveBeenCalledWith("Vercel-CDN-Cache-Control", expect.stringContaining("s-maxage=60"));
    expect(fetch).toHaveBeenCalledWith("https://backend.example/api/products", expect.any(Object));
  });
  it("does not cache backend failures", async () => {
    vi.stubEnv("VITE_API_URL", "https://backend.example");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false }));
    const res = reply();
    await handler({ method: "GET" }, res);
    expect(res.status).toHaveBeenCalledWith(502);
    expect(res.setHeader).not.toHaveBeenCalledWith("Vercel-CDN-Cache-Control", expect.anything());
  });
  it("rejects mutations without contacting the backend", async () => {
    vi.stubGlobal("fetch", vi.fn());
    const res = reply();
    await handler({ method: "POST" }, res);
    expect(res.status).toHaveBeenCalledWith(405);
    expect(fetch).not.toHaveBeenCalled();
  });
});


