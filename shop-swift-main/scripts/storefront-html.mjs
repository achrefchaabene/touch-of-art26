const escape = value => String(value ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const imageUrl = value => {
  try {
    const url = new URL(value);
    return ["https:", "http:"].includes(url.protocol) ? escape(url.href) : "/placeholder.svg";
  } catch { return "/placeholder.svg"; }
};

// Real deployment data, visible before React, fonts or an API can finish loading.
export function renderStorefront(snapshot) {
  const products = snapshot?.products ?? [];
  const cards = products.slice(0, 24).map((p, i) => {
    const sale = p.salePrice > 0 && p.salePrice < p.price;
    const price = sale ? p.salePrice : p.price;
    const link = `/product/${encodeURIComponent(p.id)}`;
    return `<article class="overflow-hidden rounded-lg border bg-card"><a href="${link}" class="block"><div class="aspect-square overflow-hidden bg-muted"><img src="${imageUrl(p.image)}" alt="${escape(p.name)}" width="640" height="640" loading="${i < 4 ? "eager" : "lazy"}" fetchpriority="${i === 0 ? "high" : "auto"}" decoding="async" class="h-full w-full object-cover"></div></a><div class="p-4"><p class="text-xs font-medium uppercase tracking-wider text-muted-foreground">${escape(p.category)}</p><h3 class="mt-1 font-display text-lg font-semibold"><a href="${link}">${escape(p.name)}</a></h3><p class="mt-3 text-lg font-bold">${sale ? `<del class="text-xs text-muted-foreground">${Number(p.price).toFixed(2)} DT</del> ` : ""}${Number(price).toFixed(2)} DT</p>${p.stock === 0 ? '<p class="text-sm text-destructive">Rupture</p>' : ""}</div></article>`;
  }).join("");
  return `<div id="storefront-preview" data-initial-product-count="${products.length}" class="min-h-screen bg-background text-foreground"><header class="border-b bg-card"><div class="container mx-auto flex items-center justify-between px-4 py-3"><a href="/" class="flex items-center gap-3 text-primary"><img src="/logo-small.webp" alt="Touch of Art" width="44" height="44" class="h-11 w-11 rounded-full object-cover"><div><p class="text-xs uppercase tracking-wider text-muted-foreground">Boutique</p><p class="font-display text-xl font-bold">Touch of Art</p></div></a><nav class="flex items-center gap-4 text-sm"><a href="/">Boutique</a><a href="/cart">Panier</a><a href="/login">Connexion</a></nav></div></header><section class="border-b bg-primary px-4 py-10 text-center text-primary-foreground sm:py-12 md:py-14"><h1 class="font-display text-3xl font-bold sm:text-4xl md:text-5xl">Touch of Art</h1><p class="mx-auto mt-3 max-w-lg text-sm sm:text-base">L'art qui vous ressemble</p><div class="mx-auto mt-8 max-w-xl"><input disabled aria-label="Rechercher un produit" placeholder="Rechercher un produit, une categorie ou un code-barres..." class="flex h-12 w-full rounded-full bg-background px-4 text-sm text-foreground"></div></section><main class="container mx-auto px-4 py-8"><p class="mb-8 text-sm text-muted-foreground">${products.length} produit${products.length === 1 ? "" : "s"}</p>${products.length ? `<div class="grid gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">${cards}</div>` : '<p class="py-24 text-center text-lg text-muted-foreground">Aucun produit trouve</p>'}</main></div>`;
}

export const firstPaintScript = `
try {
  const theme = localStorage.getItem('theme');
  document.documentElement.classList.toggle('dark', theme === 'dark' || (!theme && matchMedia('(prefers-color-scheme: dark)').matches));
} catch {}
if (location.pathname !== '/') document.documentElement.classList.add('app-route');
try {
  new PerformanceObserver(list => {
    for (const entry of list.getEntries()) {
      if (entry.name === 'first-contentful-paint') document.documentElement.dataset.firstContentfulPaintMs = String(Math.round(entry.startTime));
    }
  }).observe({type:'paint', buffered:true});
} catch {}
`;

export function inlineStorefront(html, snapshot, bundle, live = false) {
  let css = "";
  html = html.replace(/<link\b[^>]*rel="stylesheet"[^>]*>/g, tag => {
    const href = tag.match(/href="([^"]+)"/)?.[1]?.replace(/^\//, "");
    const asset = bundle[href];
    if (!asset || asset.type !== "asset") throw new Error(`Cannot inline critical CSS: ${href}`);
    css += String(asset.source);
    return "";
  });
  html = html.replace('</head>', `<style data-storefront-css>${css.replace(/<\/style/gi, "<\\/style")}html.app-route #storefront-preview{display:none}</style><script>${firstPaintScript}</script></head>`);
  const content = live ? "<!--LIVE-CATALOGUE-->" : renderStorefront(snapshot);
  return html.replace('<div id="root"></div>', `<div id="root">${content}</div>`)
    .replace('</body>', `${live ? "<!--CATALOGUE-BOOTSTRAP-->" : ""}</body>`);
}
