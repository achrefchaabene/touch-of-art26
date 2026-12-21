import test from "node:test";
import assert from "node:assert/strict";
import express from "express";
import Product from "../models/Product.js";
import productRoutes from "../routes/productRoutes.js";
import businessRoutes from "../routes/businessRoutes.js";

const app = express();
app.use("/api/products", productRoutes);
app.use("/api/business", businessRoutes);

async function withServer(run) {
  const server = app.listen(0, "127.0.0.1");
  await new Promise(resolve => server.once("listening", resolve));
  try { await run(`http://127.0.0.1:${server.address().port}`); }
  finally { await new Promise(resolve => server.close(resolve)); }
}

test("lean catalogue preserves product fields, ordering and string ids", async () => {
  const product = new Product({ name: "Art", barcode: "ART-1", price: 12, stock: 3 });
  const expected = JSON.parse(JSON.stringify(product));
  const originalFind = Product.find;
  Product.find = (query) => {
    assert.deepEqual(query, {});
    return { sort(order) {
      assert.deepEqual(order, { _id: -1 });
      return { lean: async () => [product.toObject()] };
    } };
  };
  try {
    await withServer(async origin => {
      const response = await fetch(`${origin}/api/products`);
      assert.equal(response.status, 200);
      assert.deepEqual(await response.json(), [expected]);
    });
  } finally { Product.find = originalFind; }
});

test("spreadsheet import still works after loading XLSX on demand", async () => {
  await withServer(async origin => {
    const body = new FormData();
    body.append("file", new Blob(["name,email\nAtelier,atelier@example.com\n"], { type: "text/csv" }), "profile.csv");
    const response = await fetch(`${origin}/api/business/profile/import`, { method: "POST", body });
    assert.equal(response.status, 200);
    const result = await response.json();
    assert.equal(result.extracted.name, "Atelier");
    assert.equal(result.extracted.email, "atelier@example.com");
  });
});
