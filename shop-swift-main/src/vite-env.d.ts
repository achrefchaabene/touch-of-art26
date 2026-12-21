/// <reference types="vite/client" />
declare module "virtual:catalogue-snapshot" {
  const snapshot: { origin: string; generatedAt: number; products: import("@/types").Product[] } | null;
  export default snapshot;
}
