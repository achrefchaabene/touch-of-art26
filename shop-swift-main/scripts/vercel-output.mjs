import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { resolve, sep } from 'node:path';
import { liveDocument } from '../server/catalogue.mjs';

export async function createVercelOutput({ root, template, snapshot, secret }) {
  if (!template || !snapshot) throw new Error('Cannot emit ISR without a successful catalogue build');
  if (process.env.VERCEL && !secret) throw new Error('Configure CATALOGUE_REVALIDATE_TOKEN before enabling live ISR');
  if (!secret) return; // Local Vite development/build remains available without hosting credentials.
  const output = resolve(root, '.vercel/output');
  if (!output.startsWith(resolve(root) + sep)) throw new Error('Unsafe generated output directory');
  await rm(output, { recursive: true, force: true });
  await mkdir(output, { recursive: true });
  await cp(resolve(root, 'dist'), resolve(output, 'static'), { recursive: true });
  const routes = [
    { src: '^/$', dest: '/index' },
    { handle: 'filesystem' },
    { src: '^/(?!api(?:/|$)).*$', dest: '/index' },
  ];
  await writeFile(resolve(output, 'config.json'), JSON.stringify({ version: 3, routes }));
  for (const [name, json] of [['index', false], ['api/catalog/products', true]]) {
    const fn = resolve(output, `functions/${name}.func`);
    await mkdir(fn, { recursive: true });
    await writeFile(resolve(fn, 'package.json'), '{"type":"module"}');
    await writeFile(resolve(fn, '.vc-config.json'), JSON.stringify({ runtime: 'nodejs22.x', handler: 'index.mjs', launcherType: 'Nodejs', maxDuration: 30 }));
    for (const [source, dest] of [
      ['server/catalogue.mjs', 'catalogue.mjs'],
      ['scripts/catalogue-data.mjs', 'catalogue-data.mjs'],
      ['scripts/storefront-html.mjs', 'storefront-html.mjs'],
    ]) await writeFile(resolve(fn, dest), (await readFile(resolve(root, source), 'utf8')).replaceAll('../scripts/', './'));
    await writeFile(resolve(fn, 'template.html'), template);
    await writeFile(resolve(fn, 'index.mjs'), `import {readFileSync} from 'node:fs';\nimport {createHandler} from './catalogue.mjs';\nexport default createHandler({template:readFileSync(new URL('./template.html',import.meta.url),'utf8'),origin:process.env.VITE_API_URL.trim().replace(/\\/+$/,''),json:${json}});\n`);
    const ext = json ? 'json' : 'html';
    const baseName = name.split('/').at(-1);
    await writeFile(resolve(output, `functions/${name}.prerender-fallback.${ext}`), json ? JSON.stringify(snapshot.products) : liveDocument(template, snapshot));
    await writeFile(resolve(output, `functions/${name}.prerender-config.json`), JSON.stringify({ expiration: 60, bypassToken: secret, fallback: `${baseName}.prerender-fallback.${ext}`, allowQuery: [], allowHeader: ["x-catalogue-publication-id"], initialHeaders: { 'Content-Type': json ? 'application/json; charset=utf-8' : 'text/html; charset=utf-8', 'Cache-Control': 'public, max-age=0, must-revalidate' } }));
  }
}
