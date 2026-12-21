import { buildCatalogue } from '../scripts/catalogue-data.mjs';
import { renderStorefront } from '../scripts/storefront-html.mjs';

export function snapshotScript(snapshot) {
  const json = JSON.stringify(snapshot).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
  return `<script id="catalogue-bootstrap" type="application/json">${json}</script>`;
}

export function liveDocument(template, snapshot) {
  if (!template.includes('<!--LIVE-CATALOGUE-->')) throw new Error('Missing live catalogue marker');
  return template.replace('<!--LIVE-CATALOGUE-->', renderStorefront(snapshot))
    .replace('<!--CATALOGUE-BOOTSTRAP-->', snapshotScript(snapshot));
}

export function createHandler({ template, origin, json = false, load = origin => buildCatalogue(origin, fetch, 20_000) }) {
  return async function handler(req, res) {
    res.setHeader('Cache-Control', 'public, max-age=0, must-revalidate');
    if (!['GET', 'HEAD'].includes(req.method)) {
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('Allow', 'GET, HEAD');
      res.statusCode = 405;
      return res.end('Method not allowed');
    }
    try {
      const snapshot = await load(origin);
      const body = json ? JSON.stringify(snapshot.products) : liveDocument(template, snapshot);
      res.setHeader('Content-Type', json ? 'application/json; charset=utf-8' : 'text/html; charset=utf-8');
      res.setHeader('X-Catalogue-Generated-At', String(snapshot.generatedAt));
      const publicationId = req.headers?.['x-catalogue-publication-id'];
      if (typeof publicationId === 'string' && /^[a-zA-Z0-9-]{1,80}$/.test(publicationId)) res.setHeader('X-Catalogue-Publication-Id', publicationId);
      res.statusCode = 200;
      res.end(req.method === 'HEAD' ? undefined : body);
    } catch {
      // ISR retains the last good page when regeneration fails.
      res.setHeader('Cache-Control', 'no-store');
      res.statusCode = 503;
      res.end('Catalogue temporarily unavailable');
    }
  };
}
