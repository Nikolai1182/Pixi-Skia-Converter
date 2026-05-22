import type { CanvasKit } from '@rollerbird/canvaskit-wasm-pdf';
// Статический default-import — надёжный CJS interop в Vite (dynamic import без default ломается)
import CanvasKitInit from '@rollerbird/canvaskit-wasm-pdf';
import wasmUrl from '@rollerbird/canvaskit-wasm-pdf/bin/canvaskit.wasm?url';
import { patchMakePDFDocument } from './canvasKitPdfPatch';

type CanvasKitInitOptions = { locateFile?: (file: string) => string };
type CanvasKitInitFn = (opts?: CanvasKitInitOptions) => Promise<CanvasKit>;

function resolveCanvasKitInit(mod: unknown): CanvasKitInitFn {
  if (typeof mod === 'function') {
    return mod as CanvasKitInitFn;
  }

  if (mod && typeof mod === 'object') {
    const record = mod as Record<string, unknown>;

    if (typeof record.default === 'function') {
      return record.default as CanvasKitInitFn;
    }

    const nested = record.default;
    if (nested && typeof nested === 'object' && typeof (nested as Record<string, unknown>).default === 'function') {
      return (nested as Record<string, unknown>).default as CanvasKitInitFn;
    }
  }

  throw new Error('CanvasKitInit not found in @rollerbird/canvaskit-wasm-pdf');
}

const canvasKitInitFn = resolveCanvasKitInit(CanvasKitInit);

let canvasKitPromise: Promise<CanvasKit> | null = null;

/**
 * CanvasKit с PDF backend (SkDocument::MakePDF).
 */
export async function loadCanvasKit(): Promise<CanvasKit> {
  if (!canvasKitPromise) {
    canvasKitPromise = canvasKitInitFn({ locateFile: () => wasmUrl }).then((ck) => {
      patchMakePDFDocument(ck);
      return ck;
    });
  }
  return canvasKitPromise;
}

/** Проверка наличия PDF API в загруженном CanvasKit */
export function hasPdfBackend(ck: CanvasKit): boolean {
  return typeof (ck as CanvasKit & { MakePDFDocument?: unknown }).MakePDFDocument === 'function';
}
