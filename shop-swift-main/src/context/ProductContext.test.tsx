import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ProductProvider, useProducts } from "./ProductContext";

vi.mock("@/hooks/use-toast", () => ({ toast: vi.fn() }));
const product = { id: "1", name: "Tableau", image: "", price: 20, category: "Art", stock: 2 };
const response = (value: unknown) => ({ ok: true, json: async () => value });
function Grid() {
  const { products, loading } = useProducts();
  return <div>{loading ? "Loading" : products.map(p => p.name).join(",")}</div>;
}
beforeEach(() => { localStorage.clear(); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
describe("catalogue loading", () => {
  it("displays products without waiting for categories", async () => {
    vi.stubGlobal("fetch", vi.fn((url: string) => url.endsWith("/products")
      ? Promise.resolve(response([product])) : new Promise(() => {})));
    render(<ProductProvider><Grid /></ProductProvider>);
    expect(await screen.findByText("Tableau")).toBeInTheDocument();
  });
  it("shows the saved catalogue immediately and replaces it after refresh", async () => {
    localStorage.setItem("touch-of-art:products:v1:http://localhost:9000", JSON.stringify({ savedAt: Date.now(), products: [product] }));
    let resolveProducts: (value: unknown) => void;
    vi.stubGlobal("fetch", vi.fn((url: string) => url.endsWith("/products")
      ? new Promise(resolve => { resolveProducts = resolve; }) : Promise.resolve(response([]))));
    render(<ProductProvider><Grid /></ProductProvider>);
    expect(screen.getByText("Tableau")).toBeInTheDocument();
    await act(async () => { resolveProducts(response([{ ...product, name: "Nouveau" }])); });
    expect(await screen.findByText("Nouveau")).toBeInTheDocument();
  });
  it("does not cache a failed request as an empty catalogue", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false }));
    render(<ProductProvider><Grid /></ProductProvider>);
    await waitFor(() => expect(screen.queryByText("Loading")).not.toBeInTheDocument());
    expect(localStorage.length).toBe(0);
  });
});
