import type { CanvasKit } from '@rollerbird/canvaskit-wasm-pdf';
import * as PIXI from 'pixi.js-legacy';
import { PixiToSkiaConverter } from '../converters/PixiToSkiaConverter';
import type { Image as SkImage } from '@rollerbird/canvaskit-wasm-pdf';
import { createPdfDocumentDirect, patchMakePDFDocument } from './canvasKitPdfPatch';

export interface SkiaPdfExportOptions {
  width: number;
  height: number;
  background?: number;
  title?: string;
}

/**
 * Векторный PDF через Skia Document + PDF canvas backend.
 */
export function exportPixiContainerToSkiaPdf(
  ck: CanvasKit,
  container: PIXI.Container,
  imageCache: Map<string, SkImage>,
  options: SkiaPdfExportOptions,
): Blob {
  const { width, height } = options;
  const background = options.background ?? 0xe6e6e6;
  const title = options.title ?? 'Pixi → Skia Export';

  // Патч перед каждым экспортом (на случай prebundle / повторной инициализации)
  patchMakePDFDocument(ck);

  const pdfDoc = createPdfDocumentDirect(ck, {
    title,
    author: '',
    subject: '',
    keywords: '',
    creator: 'pixi-skia-converter',
    producer: 'Skia CanvasKit PDF',
    language: 'ru',
    rasterDPI: 72,
    PDFA: false,
    rootTag: {
      type: 'Document',
      id: 1,
      alt: title,
    },
  });

  const pdfCanvas = pdfDoc.beginPage(width, height);

  const bgPaint = new ck.Paint();
  bgPaint.setColor(ck.Color(
    (background >> 16) & 0xff,
    (background >> 8) & 0xff,
    background & 0xff,
    1,
  ));
  bgPaint.setStyle(ck.PaintStyle.Fill);
  pdfCanvas.drawRect(ck.XYWHRect(0, 0, width, height), bgPaint);
  bgPaint.delete();

  const converter = new PixiToSkiaConverter(ck, pdfCanvas, { clearColor: background }, imageCache);
  converter.convert(container, { clearBackground: false });

  pdfDoc.endPage();

  const pdfBytes = pdfDoc.close();
  return new Blob([Uint8Array.from(pdfBytes)], { type: 'application/pdf' });
}
