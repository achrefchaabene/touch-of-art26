import { inlineStorefront } from "./storefront-html.mjs";
import { buildCatalogue } from "./catalogue-data.mjs";
import { createVercelOutput } from "./vercel-output.mjs";
export { buildCatalogue, publicProduct } from "./catalogue-data.mjs";

export function catalogueSnapshotPlugin() {
  let config;
  let snapshotPromise;
  let template;
  let initialSnapshot;
  const getSnapshot = origin => snapshotPromise ??= buildCatalogue(origin);
  const id = "virtual:catalogue-snapshot";
  return {
    name: "catalogue-snapshot",
    enforce: "post",
    configResolved(resolved) { config = resolved; },
    resolveId(source) { if (source === id) return `\0${id}`; },
    async load(source) {
      if (source !== `\0${id}`) return;
      const origin = (config.env.VITE_API_URL || "").trim().replace(/\/+$/, "");
      if (config.command !== "build" || !origin) {
        if (config.command === "build" && process.env.VERCEL) {
          throw new Error("Set VITE_API_URL to build the first-visit catalogue");
        }
        return "export default null;";
      }
      const url = new URL(origin);
      if (!["http:", "https:"].includes(url.protocol)) throw new Error("Invalid VITE_API_URL");
      const snapshot = await getSnapshot(origin);
      this.info(`Bundled ${snapshot.products.length} public products for first visits`);
      return `export default ${JSON.stringify(snapshot)};`;
    },
    async generateBundle(_options, bundle) {
      const html = bundle["index.html"];
      if (!html || html.type !== "asset") throw new Error("Missing storefront HTML");
      const origin = (config.env.VITE_API_URL || "").trim().replace(/\/+$/, "");
      const snapshot = origin ? await getSnapshot(origin) : null;
      template = inlineStorefront(String(html.source), null, bundle, true);
      initialSnapshot = snapshot;
      html.source = inlineStorefront(String(html.source), snapshot, bundle);
    },
    async closeBundle() {
      if (config.command !== "build" || !template || !initialSnapshot) return;
      await createVercelOutput({ root: config.root, template, snapshot: initialSnapshot,
        secret: process.env.CATALOGUE_REVALIDATE_TOKEN });
    },
  };
}
