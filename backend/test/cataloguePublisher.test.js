import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { createCataloguePublisher, cataloguePublicationMiddleware } from '../services/cataloguePublisher.js';

const config = () => ({ origin: 'https://shop.example', secret: 'test-only-revalidation-token' });
const ok = (url, options) => ({ ok: true, headers: { get: () => options.headers['x-catalogue-publication-id'] }, text: async () => String(url).endsWith('/api/catalog/products') ? '[]' : '<script id="catalogue-bootstrap"></script>' });

test('publishes both HTML and catalogue data, using a server-only header', async () => {
  const calls = [];
  const publisher = createCataloguePublisher({ getConfig: config, request: async (url, options) => { calls.push({ url: String(url), options }); return ok(url, options); } });
  assert.equal(await publisher.publish(), 'published');
  assert.deepEqual(calls.map(c => c.url), ['https://shop.example/', 'https://shop.example/api/catalog/products']);
  assert.equal(calls[0].options.headers['x-prerender-revalidate'], config().secret);
  assert.equal(calls[0].options.redirect, 'error');
});

test('retains a failed publication for automatic retry', async () => {
  let fails = true;
  const publisher = createCataloguePublisher({ getConfig: config, request: async (url, options) => { if (fails) throw new Error('Offline'); return ok(url, options); } });
  assert.equal(await publisher.publish(), 'pending');
  fails = false;
  assert.equal(await publisher.retry(), 'published');
});

test('reports a save as pending when publishing is not configured', async () => {
  const publisher = createCataloguePublisher({ getConfig: () => ({}) });
  assert.equal(await publisher.publish(), 'pending');
});

test('coalesces overlapping edits and runs another refresh for newer changes', async () => {
  let release;
  let calls = 0;
  const publisher = createCataloguePublisher({ getConfig: config, request: async (url, options) => {
    calls++;
    if (calls === 1) await new Promise(resolve => { release = resolve; });
    return ok(url, options);
  } });
  const first = publisher.publish();
  const second = publisher.publish();
  release();
  assert.equal(await first, 'published');
  assert.equal(await second, 'published');
  assert.equal(calls, 4);
});

test('waits for publication before completing successful mutation responses', async () => {
  let published = false;
  const app = express();
  app.use('/api', cataloguePublicationMiddleware({ publish: async () => { published = true; return 'published'; } }));
  app.post('/api/products', (_req, res) => res.status(201).json({ id: 'new' }));
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  try {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api/products`, { method: 'POST' });
    assert.equal(response.status, 201);
    assert.equal(response.headers.get('X-Catalogue-Publication'), 'published');
    assert.deepEqual(await response.json(), { id: 'new' });
    assert.equal(published, true);
  } finally { await new Promise(resolve => server.close(resolve)); }
});
