import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ProductProvider, useProducts } from "./ProductContext";

const snapshot = vi.hoisted(() => ({ current: null as null | { origin: string; generatedAt: number; products: unknown[] } }));
vi.mock("virtual:catalogue-snapshot", () => ({ get default() { return snapshot.current; } }));
vi.mock("@/hooks/use-toast", () => ({ toast: vi.fn() }));
const product = { id: "1", name: "Tableau", image: "", price: 20, category: "Art", stock: 2 };
const response = (value: unknown) => ({ ok: true, json: async () => value });
function Grid() {
  const { products, loading } = useProducts();
  return <div>{loading ? "Loading" : products.map(p => p.name).join(",")}</div>;
}
beforeEach(() => { localStorage.clear(); snapshot.current = null; window.history.replaceState({}, "", "/"); document.getElementById("catalogue-bootstrap")?.remove(); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
describe("catalogue loading", () => {
  it("uses regenerated HTML data instead of the catalogue compiled at deployment", () => {
    snapshot.current = { origin: "http://localhost:9000", generatedAt: Date.now() - 1000, products: [{ ...product, name: "Old deployment" }] };
    const bootstrap = document.createElement("script");
    bootstrap.id = "catalogue-bootstrap";
    bootstrap.type = "application/json";
    bootstrap.textContent = JSON.stringify({ origin: "http://localhost:9000", generatedAt: Date.now(), products: [{ ...product, name: "New admin product" }] });
    document.head.append(bootstrap);
    vi.stubGlobal("fetch", vi.fn(() => new Promise(() => {})));
    render(<ProductProvider><Grid /></ProductProvider>);
    expect(screen.getByText("New admin product")).toBeInTheDocument();
    expect(screen.queryByText("Old deployment")).not.toBeInTheDocument();
  });
  it("shows products on a first visit even when all API requests remain pending", () => {
    snapshot.current = { origin: "http://localhost:9000", generatedAt: Date.now(), products: [product] };
    vi.stubGlobal("fetch", vi.fn(() => new Promise(() => {})));
    render(<ProductProvider><Grid /></ProductProvider>);
    expect(screen.getByText("Tableau")).toBeInTheDocument();
    expect(screen.queryByText("Loading")).not.toBeInTheDocument();
  });
  it("replaces the deployment catalogue with fresh server data, including deletions", async () => {
    snapshot.current = { origin: "http://localhost:9000", generatedAt: Date.now(), products: [product] };
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response([])));
    render(<ProductProvider><Grid /></ProductProvider>);
    expect(screen.getByText("Tableau")).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText("Tableau")).not.toBeInTheDocument());
  });
  it("does not use a deployment snapshot for the admin catalogue", () => {
    window.history.replaceState({}, "", "/admin");
    snapshot.current = { origin: "http://localhost:9000", generatedAt: Date.now(), products: [product] };
    vi.stubGlobal("fetch", vi.fn(() => new Promise(() => {})));
    render(<ProductProvider><Grid /></ProductProvider>);
    expect(screen.getByText("Loading")).toBeInTheDocument();
  });
  it("ignores snapshots built for a different backend", () => {
    snapshot.current = { origin: "https://other.example", generatedAt: Date.now(), products: [product] };
    vi.stubGlobal("fetch", vi.fn(() => new Promise(() => {})));
    render(<ProductProvider><Grid /></ProductProvider>);
    expect(screen.getByText("Loading")).toBeInTheDocument();
  });
  it("displays products without waiting for categories", async () => {
    vi.stubGlobal("fetch", vi.fn((url: string) => url.endsWith("/products")
      ? Promise.resolve(response([product])) : new Promise(() => {})));
    render(<ProductProvider><Grid /></ProductProvider>);
    expect(await screen.findByText("Tableau")).toBeInTheDocument();
  });
  it("shows the saved catalogue immediately and replaces it after refresh", async () => {
    localStorage.setItem("touch-of-art:products:v3:http://localhost:9000", JSON.stringify({ savedAt: Date.now(), products: [product] }));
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
