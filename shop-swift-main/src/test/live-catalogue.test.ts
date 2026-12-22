import { describe, expect, it, vi } from 'vitest';
import { createHandler, liveDocument } from '../../server/catalogue.mjs';
const template = '<html><body><div id="root"><!--LIVE-CATALOGUE--></div><!--CATALOGUE-BOOTSTRAP--></body></html>';
const origin = 'https://backend.example';
const product = { id: 'one', name: 'New product', price: 12, stock: 1, image: '', category: 'Art' };
function response() {
  return { statusCode: 0, setHeader: vi.fn(), end: vi.fn() };
}
describe('live HTML regeneration', () => {
  it('shows additions, edits and deletions without recompiling the template', async () => {
    let products: unknown[] = [];
    const load = async () => ({ origin, generatedAt: Date.now(), products });
    const handler = createHandler({ template, origin, load });
    const first = response();
    await handler({ method: 'GET' }, first);
    expect(first.end).toHaveBeenCalledWith(expect.stringContaining('Aucun produit trouve'));
    products = [product];
    const added = response();
    await handler({ method: 'GET' }, added);
    expect(added.end).toHaveBeenCalledWith(expect.stringContaining('New product'));
    products = [{ ...product, name: 'Edited product', price: 20 }];
    const edited = response();
    await handler({ method: 'GET' }, edited);
    expect(edited.end).toHaveBeenCalledWith(expect.stringContaining('20.00 DT'));
    products = [];
    const deleted = response();
    await handler({ method: 'GET' }, deleted);
    expect(deleted.end).toHaveBeenCalledWith(expect.not.stringContaining('Edited product'));
  });
  it('escapes the JSON bootstrap so catalogue names cannot close the script tag', () => {
    const html = liveDocument(template, { origin, generatedAt: 1, products: [{ ...product, name: '</script><script>alert(1)</script>' }] });
    const root = document.createElement('div');
    root.innerHTML = html;
    expect(root.querySelectorAll('script')).toHaveLength(1);
    expect(JSON.parse(root.querySelector('script')!.textContent!).products[0].name).toBe('</script><script>alert(1)</script>');
  });
  it('returns an uncacheable failure so ISR retains the last good version', async () => {
    const res = response();
    await createHandler({ template, origin, load: async () => { throw new Error('Offline'); } })({ method: 'GET' }, res);
    expect(res.statusCode).toBe(503);
    expect(res.setHeader).toHaveBeenCalledWith('Cache-Control', 'no-store');
  });
  it('rejects writes to the public render function', async () => {
    const load = vi.fn();
    const res = response();
    await createHandler({ template, origin, load })({ method: 'POST' }, res);
    expect(res.statusCode).toBe(405);
    expect(load).not.toHaveBeenCalled();
  });
});
