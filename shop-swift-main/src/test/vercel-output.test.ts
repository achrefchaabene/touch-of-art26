import { afterEach, describe, expect, it } from 'vitest';
import { mkdtemp, mkdir, readFile, cp, rm, access } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { createVercelOutput } from '../../scripts/vercel-output.mjs';

const roots: string[] = [];
afterEach(async () => { await Promise.all(roots.splice(0).map(root => rm(root, { recursive: true, force: true }))); });

async function fixture() {
  const root = await mkdtemp(resolve(tmpdir(), 'catalogue-output-'));
  roots.push(root);
  await mkdir(resolve(root, 'dist'));
  for (const directory of ['server', 'scripts']) await cp(resolve(directory), resolve(root, directory), { recursive: true });
  const template = '<html><div id="root"><!--LIVE-CATALOGUE--></div><!--CATALOGUE-BOOTSTRAP--></html>';
  const snapshot = { origin: 'https://backend.example', generatedAt: 123, products: [] };
  await createVercelOutput({ root, template, snapshot, secret: 'local-test-token' });
  return resolve(root, '.vercel/output');
}

describe('Vercel catalogue output', () => {
  it('owns both ISR routes without a competing automatic API function', async () => {
    await expect(access(resolve('api/catalog/products.js'))).rejects.toThrow();
    const output = await fixture();
    const config = JSON.parse(await readFile(resolve(output, 'config.json'), 'utf8'));
    expect(config.routes[0]).toEqual({ src: '^/$', dest: '/index' });
    for (const name of ['index', 'api/catalog/products']) {
      const fn = JSON.parse(await readFile(resolve(output, `functions/${name}.func/.vc-config.json`), 'utf8'));
      expect(fn.handler).toBe('index.mjs');
      const entry = await readFile(resolve(output, `functions/${name}.func/index.mjs`), 'utf8');
      expect(entry).toContain(`json:${name !== 'index'}`);
    }
  });
  it('keeps publication authentication out of public static assets', async () => {
    const output = await fixture();
    for (const name of ['index', 'api/catalog/products']) {
      const config = JSON.parse(await readFile(resolve(output, `functions/${name}.prerender-config.json`), 'utf8'));
      expect(config.bypassToken).toBe('local-test-token');
      expect(config.allowHeader).toContain('x-catalogue-publication-id');
      const fallback = await readFile(resolve(output, 'functions', name.slice(0, name.lastIndexOf('/') + 1), config.fallback), 'utf8');
      expect(fallback).not.toContain('local-test-token');
    }
  });
  it('includes public HTML and JSON fallbacks for the first request', async () => {
    const output = await fixture();
    expect(await readFile(resolve(output, 'functions/index.prerender-fallback.html'), 'utf8')).toContain('id="catalogue-bootstrap"');
    expect(JSON.parse(await readFile(resolve(output, 'functions/api/catalog/products.prerender-fallback.json'), 'utf8'))).toEqual([]);
  });
});
