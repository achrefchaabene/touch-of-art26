import { describe, expect, it } from "vitest";
import { inlineStorefront, renderStorefront } from "../../scripts/storefront-html.mjs";
const product = { id: "art-1", name: 'Art <script>alert("x")</script>', image: "https://images.example/art.webp", price: 25, salePrice: 20, stock: 3, category: "Art" };
describe("HTML storefront before JavaScript", () => {
  it("contains the actual catalogue, prices and eager first images with scripts disabled", () => {
    const html = renderStorefront({ products: [product] });
    const root = document.createElement("div");
    root.innerHTML = html;
    expect(root.querySelector("h3")?.textContent).toBe(product.name);
    expect(root.querySelector("article")?.textContent).toContain("20.00 DT");
    expect(root.querySelector("article img")?.getAttribute("loading")).toBe("eager");
    expect(root.querySelector("script")).toBeNull();
    expect(root.querySelector("a[href='/product/art-1']")).not.toBeNull();
  });
  it("renders an honest empty state and rejects executable image URLs", () => {
    expect(renderStorefront({ products: [] })).toContain("Aucun produit trouve");
    const html = renderStorefront({ products: [{ ...product, image: "javascript:alert(1)" }] });
    expect(html).not.toContain('src="javascript:');
  });
  it("inlines the compiled stylesheet and replaces the empty root", () => {
    const html = inlineStorefront('<html><head><link rel="stylesheet" crossorigin href="/assets/app.css"></head><body><div id="root"></div></body></html>', { products: [product] }, { "assets/app.css": { type: "asset", source: "body{color:black}" } });
    expect(html).toContain("body{color:black}");
    expect(html).not.toContain('rel="stylesheet"');
    expect(html).toContain('id="storefront-preview"');
  });
});
