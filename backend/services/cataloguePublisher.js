import { randomUUID } from "node:crypto";

// Coalesce edits and retry publication without rebuilding the application.
export function createCataloguePublisher({ getConfig, request = fetch, timeout = 25_000 }) {
  let requested = 0;
  let completed = 0;
  let running;
  const flush = () => {
    if (running) return running;
    running = (async () => {
      try {
        while (completed < requested) {
          const version = requested;
          const { origin, secret } = getConfig();
          if (!origin || !secret) return 'pending';
          const base = new URL(origin);
          if (base.protocol !== 'https:') return 'pending';
          const publicationId = randomUUID();
          await Promise.all(['/', '/api/catalog/products'].map(async path => {
            const res = await request(new URL(path, base), {
              method: 'GET', redirect: 'error',
              headers: { 'x-prerender-revalidate': secret, 'x-catalogue-publication-id': publicationId },
              signal: AbortSignal.timeout(timeout),
            });
            // Consume the response so regeneration is finished before success.
            const body = await res.text();
            if (!res.ok || res.headers.get('x-catalogue-publication-id') !== publicationId || (path === '/' && !body.includes('id="catalogue-bootstrap"'))
                || (path !== '/' && !Array.isArray(JSON.parse(body)))) {
              throw new Error('Catalogue publication failed');
            }
          }));
          completed = version;
        }
        return 'published';
      } catch { return 'pending'; }
    })().finally(() => { running = undefined; });
    return running;
  };
  return {
    publish() { requested++; return flush(); },
    retry() { return completed < requested ? flush() : Promise.resolve('published'); },
  };
}

export function cataloguePublicationMiddleware(publisher) {
  return (req, res, next) => {
    const mutatesCatalogue = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)
      && /^\/(products|categories|orders|purchases|documents)(\/|$)/.test(req.path);
    if (!mutatesCatalogue) return next();
    const send = res.json.bind(res);
    res.json = body => {
      if (res.statusCode < 200 || res.statusCode >= 300) return send(body);
      res.json = send;
      void publisher.publish().then(status => {
        res.setHeader('X-Catalogue-Publication', status);
        send(body);
      }).catch(() => {
        res.setHeader('X-Catalogue-Publication', 'pending');
        send(body);
      });
      return res;
    };
    next();
  };
}
