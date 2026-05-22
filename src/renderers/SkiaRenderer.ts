import type { Canvas, CanvasKit, Surface } from '@rollerbird/canvaskit-wasm-pdf';
import * as PIXI from 'pixi.js-legacy';
import { PixiToSkiaConverter } from '../converters/PixiToSkiaConverter';
import { loadCanvasKit } from '../utils/canvasKitLoader';
import { exportPixiContainerToSkiaPdf } from '../utils/skiaPdfExport';

const DEFAULT_WIDTH = 480;
const DEFAULT_HEIGHT = 360;
const DEFAULT_CLEAR = 0xe6e6e6;

export interface SkiaRendererOptions {
  width?: number;
  height?: number;
  clearColor?: number;
}

/**
 * Обёртка Skia (CanvasKit WASM) для превью и PDF.
 *
 * - `render()` — очищает surface и рисует PIXI.Container через PixiToSkiaConverter
 * - `exportToPDF()` — векторный PDF из того же дерева сцены
 * - pointer events на Skia canvas → hit-test → emit на Pixi-объектах (g1, g2…)
 */
export class SkiaRenderer {
  private canvasKit: CanvasKit | null = null;
  private surface: Surface | null = null;
  private converter: PixiToSkiaConverter | null = null;

  private readonly width: number;
  private readonly height: number;
  private readonly clearColor: number;

  constructor(
    private readonly htmlCanvas: HTMLCanvasElement,
    options: SkiaRendererOptions = {},
  ) {
    this.width = options.width ?? DEFAULT_WIDTH;
    this.height = options.height ?? DEFAULT_HEIGHT;
    this.clearColor = options.clearColor ?? DEFAULT_CLEAR;

    htmlCanvas.width = this.width;
    htmlCanvas.height = this.height;
  }

  // -------------------------------------------------------------------------
  // Жизненный цикл
  // -------------------------------------------------------------------------

  /** Загрузка CanvasKit WASM и создание GPU/CPU surface на HTML canvas */
  async init(): Promise<void> {
    this.canvasKit = await loadCanvasKit();
    const ck = this.canvasKit;

    this.surface = ck.MakeCanvasSurface(this.htmlCanvas);
    if (!this.surface) {
      throw new Error('SkiaRenderer: MakeCanvasSurface failed');
    }

    this.converter = new PixiToSkiaConverter(ck, this.surface.getCanvas(), {
      clearColor: this.clearColor,
    });
  }

  // -------------------------------------------------------------------------
  // Рендер
  // -------------------------------------------------------------------------

  /**
   * Очищает Skia-canvas и перерисовывает Pixi-контейнер через конвертер.
   */
  render(container: PIXI.Container): void {
    this.ensureReady();
    this.converter!.convert(container);
    this.surface!.flush();
  }

  // -------------------------------------------------------------------------
  // PDF (вектор)
  // -------------------------------------------------------------------------

  /**
   * Векторный PDF через Skia Document (MakePDFDocument) + PDF Canvas backend.
   * Тот же PixiToSkiaConverter: цвета, линии, вложенные transform.
   */
  async exportToPDF(container: PIXI.Container): Promise<Blob> {
    this.ensureReady();
    const ck = this.canvasKit!;
    const cache = this.converter!.getImageCache();

    return exportPixiContainerToSkiaPdf(ck, container, cache, {
      width: this.width,
      height: this.height,
      background: this.clearColor,
      title: 'Pixi Skia Export',
    });
  }

  // -------------------------------------------------------------------------
  // Доступ к CanvasKit (для отладки / расширений)
  // -------------------------------------------------------------------------

  getCanvas(): HTMLCanvasElement {
    return this.htmlCanvas;
  }

  getCanvasKit(): CanvasKit {
    this.ensureReady();
    return this.canvasKit!;
  }

  getSkiaCanvas(): Canvas {
    this.ensureReady();
    return this.surface!.getCanvas();
  }

  flush(): void {
    this.surface?.flush();
  }

  destroy(): void {
    this.converter?.dispose(true);
    this.converter = null;
    this.surface?.delete();
    this.surface = null;
    this.canvasKit = null;
  }

  private ensureReady(): void {
    if (!this.canvasKit || !this.surface || !this.converter) {
      throw new Error('SkiaRenderer not initialized — call init() first');
    }
  }
}
