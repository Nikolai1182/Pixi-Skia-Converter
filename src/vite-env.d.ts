/// <reference types="vite/client" />

declare module '@rollerbird/canvaskit-wasm-pdf/bin/canvaskit.js' {
  import type { CanvasKit } from '@rollerbird/canvaskit-wasm-pdf';

  type CanvasKitInitFn = (opts?: {
    locateFile?: (file: string) => string;
  }) => Promise<CanvasKit>;

  const init: CanvasKitInitFn;
  export default init;
}

declare module '@rollerbird/canvaskit-wasm-pdf/bin/canvaskit.wasm?url' {
  const url: string;
  export default url;
}
