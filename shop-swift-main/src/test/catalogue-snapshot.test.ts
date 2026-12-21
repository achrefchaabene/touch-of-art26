import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buildCatalogue, publicProduct } from "../../scripts/catalogue-snapshot.mjs";
beforeEach(() => vi.stubGlobal("AbortSignal", { timeout: () => new AbortController().signal }));
afterEach(() => vi.unstubAllGlobals());
const product = { _id: "1", name: "Art", price: 10, stock: 3, image: "/uploads/art.jpg", purchasePrice: 4 };
describe("deployment catalogue", () => {
  it("retains public fields and resolves images without publishing purchase costs", () => {
    const output = publicProduct(product, "https://backend.example");
    expect(output.id).toBe("1");
    expect(output.image).toBe("https://backend.example/uploads/art.jpg");
    expect(output).not.toHaveProperty("purchasePrice");
  });
  it("fails the build instead of publishing a fake empty catalogue after an upstream error", async () => {
    await expect(buildCatalogue("https://backend.example", vi.fn().mockResolvedValue({ ok: false, status: 503 }))).rejects.toThrow("HTTP 503");
  });
  it("supports a genuinely empty catalogue", async () => {
    const output = await buildCatalogue("https://backend.example", vi.fn().mockResolvedValue({ ok: true, json: async () => [] }));
    expect(output.products).toEqual([]);
    expect(output.generatedAt).toBeGreaterThan(0);
  });
  it("rejects malformed upstream products", () => {
    expect(() => publicProduct({ name: "Broken" }, "https://backend.example")).toThrow();
  });
});
