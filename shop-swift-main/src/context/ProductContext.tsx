import React, { createContext, useContext, useEffect, useState, type ReactNode } from "react";

import catalogueSnapshot from "virtual:catalogue-snapshot";
import type { Product } from "@/types";
import { toast } from "@/hooks/use-toast";
import { resolveProductImage } from "@/lib/product-image";

const API_URL = (import.meta.env.VITE_API_URL || "http://localhost:9000").trim().replace(/\/+$/, "");
const CACHE_KEY = `touch-of-art:products:v3:${API_URL}`;

export interface ProductImportResult {
  created: Product[];
  skipped: { row: number; message: string }[];
  categories: string[];
  generatedBarcodeCount: number;
}

interface ProductContextType {
  products: Product[];
  loading: boolean;
  addProduct: (product: Omit<Product, "id">, imageFile?: File | null) => Promise<void>;
  updateProduct: (id: string, product: Partial<Product>, imageFile?: File | null) => Promise<void>;
  deleteProduct: (id: string) => Promise<void>;
  deleteAllProducts: () => Promise<void>;
  importProducts: (file: File) => Promise<ProductImportResult>;
  refreshProducts: () => Promise<void>;
  categories: string[];
  addCategory: (name: string) => Promise<void>;
  updateCategory: (oldName: string, newName: string) => Promise<void>;
  deleteCategory: (name: string) => Promise<void>;
  deleteAllCategories: () => Promise<void>;
}

const ProductContext = createContext<ProductContextType | undefined>(undefined);

const getErrorMessage = async (response: Response, fallback: string) => {
  const errorPayload = await response.json().catch(() => ({}));
  return errorPayload.message || fallback;
};


const warnIfPublicationPending = (response: Response) => {
  if (response.headers?.get("X-Catalogue-Publication") === "pending") toast({
    title: "Enregistre, publication en attente",
    description: "Le catalogue public sera mis a jour automatiquement. Ne renvoyez pas le formulaire.",
  });
};

const mutateCatalogue = async (url: string, options: RequestInit): Promise<Response> => {
  const response = await fetch(url, options);
  if (response.ok) warnIfPublicationPending(response);
  return response;
};

const normalizeProduct = (product: Product): Product => ({
  ...product,
  image: resolveProductImage(product.image),
});

export const ProductProvider = ({ children }: { children: ReactNode }) => {
  const [initial] = useState(() => {
    let liveSnapshot: typeof catalogueSnapshot = null;
    try {
      const text = document.getElementById("catalogue-bootstrap")?.textContent;
      const parsed = text ? JSON.parse(text) : null;
      if (parsed?.origin === API_URL && Array.isArray(parsed.products)) liveSnapshot = parsed;
    } catch { /* A missing bootstrap falls back to the deployment catalogue. */ }
    const candidate = liveSnapshot ?? catalogueSnapshot;
    const snapshot = !window.location.pathname.startsWith("/admin") && candidate?.origin === API_URL
      ? candidate : null;
    try {
      const entry = JSON.parse(localStorage.getItem(CACHE_KEY) || "null");
      if (entry && Date.now() - entry.savedAt < 300_000 && Array.isArray(entry.products)
          && entry.savedAt > (snapshot?.generatedAt ?? 0)) {
        return { products: entry.products as Product[], savedAt: entry.savedAt as number };
      }
    } catch { /* Fall back to the catalogue bundled at deployment. */ }
    return snapshot ? { products: snapshot.products, savedAt: snapshot.generatedAt } : null;
  });
  const [products, setProducts] = useState<Product[]>(() => initial?.products.map(normalizeProduct) ?? []);
  const [categories, setCategories] = useState<string[]>(() => ["Tous", ...new Set((initial?.products ?? []).map(p => p.category).filter(Boolean))]);
  const [savedAt, setSavedAt] = useState(initial?.savedAt ?? 0);
  const [loading, setLoading] = useState(initial === null);

  useEffect(() => {
    if (!savedAt) return;
    try {
      localStorage.setItem(CACHE_KEY, JSON.stringify({ savedAt, products }));
    } catch { /* Storage can be unavailable or full. */ }
  }, [products, savedAt]);

  const loadProducts = async (url: string, signal?: AbortSignal) => {
    const res = await fetch(url, { signal });
    if (!res.ok) throw new Error("Impossible de charger les produits.");
    const prods: Product[] = await res.json();
    if (!Array.isArray(prods)) throw new Error("Catalogue invalide.");
    setProducts(prods.map(normalizeProduct));
    setSavedAt(Date.now());
  };

  const refreshProducts = async () => {
    try {
      // Explicit refreshes after stock changes must bypass the public edge cache.
      await loadProducts(`${API_URL}/api/products`);
    } catch { /* Keep the currently displayed catalogue. */ }
  };

  useEffect(() => {
    const controller = new AbortController();
    const load = async () => {
      try {
        const useEdgeCache = import.meta.env.PROD && !window.location.pathname.startsWith("/admin");
        const url = useEdgeCache ? "/api/catalog/products" : `${API_URL}/api/products`;
        try {
          await loadProducts(url, controller.signal);
        } catch (error) {
          if (controller.signal.aborted || !useEdgeCache) throw error;
          await loadProducts(`${API_URL}/api/products`, controller.signal);
        }
      } catch {
        if (!controller.signal.aborted) toast({
          title: "Erreur",
          description: "Impossible de charger les produits.",
          variant: "destructive",
        });
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    };
    void load();
    // Category latency or failure must never block the product grid.
    fetch(`${API_URL}/api/categories`, { signal: controller.signal })
      .then(async (res) => {
        if (!res.ok) throw new Error("Categories indisponibles");
        const cats = await res.json();
        if (Array.isArray(cats)) setCategories(["Tous", ...cats]);
      })
      .catch(() => {});
    return () => controller.abort();
  }, []);

  const addProduct = async (product: Omit<Product, "id">, imageFile?: File | null) => {
    try {
      const formData = new FormData();
      Object.entries(product).forEach(([key, value]) => formData.append(key, String(value)));
      if (imageFile) formData.append("image", imageFile);

      const res = await mutateCatalogue(`${API_URL}/api/products`, {
        method: "POST",
        body: formData,
      });

      if (!res.ok) {
        throw new Error(await getErrorMessage(res, "Impossible de creer le produit."));
      }

      const newProduct: Product = await res.json();
      setSavedAt(Date.now());
      setProducts((prev) => [normalizeProduct(newProduct), ...prev]);
      toast({ title: "Produit cree", description: `${product.name} a ete ajoute.` });
    } catch (err: any) {
      toast({ title: "Erreur", description: err.message, variant: "destructive" });
    }
  };

  const updateProduct = async (id: string, updates: Partial<Product>, imageFile?: File | null) => {
    try {
      const formData = new FormData();
      Object.entries(updates).forEach(([key, value]) => {
        if (value !== undefined && value !== null) {
          formData.append(key, String(value));
        }
      });
      if (imageFile) formData.append("image", imageFile);

      const res = await mutateCatalogue(`${API_URL}/api/products/${id}`, {
        method: "PUT",
        body: formData,
      });

      if (!res.ok) {
        throw new Error(await getErrorMessage(res, "Impossible de modifier le produit."));
      }

      const updated: Product = await res.json();
      setSavedAt(Date.now());
      setProducts((prev) => prev.map((product) => (product.id === id ? normalizeProduct(updated) : product)));
      toast({ title: "Produit modifie", description: "Les modifications ont ete enregistrees." });
    } catch (err: any) {
      toast({ title: "Erreur", description: err.message, variant: "destructive" });
    }
  };

  const deleteProduct = async (id: string) => {
    try {
      const res = await mutateCatalogue(`${API_URL}/api/products/${id}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Impossible de supprimer le produit.");
      setSavedAt(Date.now());
      setProducts((prev) => prev.filter((product) => product.id !== id));
      toast({ title: "Produit supprime", variant: "destructive" });
    } catch (err: any) {
      toast({ title: "Erreur", description: err.message, variant: "destructive" });
    }
  };

  const deleteAllProducts = async () => {
    try {
      const res = await mutateCatalogue(`${API_URL}/api/products`, { method: "DELETE" });
      if (!res.ok) throw new Error(await getErrorMessage(res, "Impossible de supprimer les produits."));
      setSavedAt(Date.now());
      setProducts([]);
      toast({ title: "Produits supprimes", description: "Tous les produits ont ete supprimes.", variant: "destructive" });
    } catch (err: any) {
      toast({ title: "Erreur", description: err.message, variant: "destructive" });
      throw err;
    }
  };

  const importProducts = async (file: File): Promise<ProductImportResult> => {
    const formData = new FormData();
    formData.append("file", file);

    try {
      const res = await mutateCatalogue(`${API_URL}/api/products/import`, { method: "POST", body: formData });
      if (!res.ok) throw new Error(await getErrorMessage(res, "Impossible d'importer le fichier."));

      const result: ProductImportResult = await res.json();
      setSavedAt(Date.now());
      setProducts((prev) => [...result.created.map(normalizeProduct), ...prev]);
      setCategories((prev) => [...new Set([...prev, ...result.categories])]);
      toast({
        title: "Import termine",
        description: `${result.created.length} produit(s) cree(s), ${result.skipped.length} ignore(s), ${result.generatedBarcodeCount} code(s) genere(s).`,
      });
      return result;
    } catch (err: any) {
      toast({ title: "Erreur d'import", description: err.message, variant: "destructive" });
      throw err;
    }
  };

  const addCategory = async (name: string) => {
    try {
      const res = await mutateCatalogue(`${API_URL}/api/categories`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      });
      if (!res.ok) {
        throw new Error(await getErrorMessage(res, "Impossible de creer la categorie."));
      }
      setCategories((prev) => [...prev, name]);
      toast({ title: "Categorie creee", description: `${name} a ete ajoutee.` });
    } catch (err: any) {
      toast({ title: "Erreur", description: err.message, variant: "destructive" });
    }
  };

  const updateCategory = async (oldName: string, newName: string) => {
    if (oldName === "Tous") return;
    try {
      const res = await mutateCatalogue(`${API_URL}/api/categories/${encodeURIComponent(oldName)}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: newName }),
      });
      if (!res.ok) {
        throw new Error(await getErrorMessage(res, "Impossible de renommer la categorie."));
      }
      setCategories((prev) => prev.map((category) => (category === oldName ? newName : category)));
      setSavedAt(Date.now());
      setProducts((prev) =>
        prev.map((product) => (product.category === oldName ? { ...product, category: newName } : product)),
      );
      toast({ title: "Categorie modifiee", description: `${oldName} -> ${newName}` });
    } catch (err: any) {
      toast({ title: "Erreur", description: err.message, variant: "destructive" });
    }
  };

  const deleteCategory = async (name: string) => {
    if (name === "Tous") return;
    try {
      const res = await mutateCatalogue(`${API_URL}/api/categories/${encodeURIComponent(name)}`, { method: "DELETE" });
      if (!res.ok) {
        throw new Error(await getErrorMessage(res, "Impossible de supprimer la categorie."));
      }
      setCategories((prev) => prev.filter((category) => category !== name));
      toast({ title: "Categorie supprimee", variant: "destructive" });
    } catch (err: any) {
      toast({ title: "Erreur", description: err.message, variant: "destructive" });
    }
  };

  const deleteAllCategories = async () => {
    try {
      const res = await mutateCatalogue(`${API_URL}/api/categories`, { method: "DELETE" });
      if (!res.ok) throw new Error(await getErrorMessage(res, "Impossible de supprimer les categories."));
      setCategories(["Tous"]);
      toast({ title: "Categories supprimees", description: "Toutes les categories ont ete supprimees.", variant: "destructive" });
    } catch (err: any) {
      toast({ title: "Erreur", description: err.message, variant: "destructive" });
      throw err;
    }
  };

  return (
    <ProductContext.Provider
      value={{
        products,
        loading,
        addProduct,
        updateProduct,
        deleteProduct,
        deleteAllProducts,
        importProducts,
        refreshProducts,
        categories,
        addCategory,
        updateCategory,
        deleteCategory,
        deleteAllCategories,
      }}
    >
      {children}
    </ProductContext.Provider>
  );
};

export const useProducts = () => {
  const context = useContext(ProductContext);
  if (!context) {
    throw new Error("useProducts must be used within ProductProvider");
  }
  return context;
};
