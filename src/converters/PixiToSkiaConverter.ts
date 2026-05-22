import type { Canvas, CanvasKit, Paint, Path as SkPath, Image as SkImage } from '@rollerbird/canvaskit-wasm-pdf';
import * as PIXI from 'pixi.js-legacy';
import type {
  GraphicsCommand,
  PixiContainerNode,
  PixiDisplayObjectNode,
  PixiDisplayObjectTree,
  PixiGraphicsNode,
  PixiSpriteNode,
  PixiToSkiaConverter as IPixiToSkiaConverter,
  Transform,
  WorldTransform,
} from '../types/skiaconverter';
import { buildDeviceMatrix, transformGraphicsCommands } from './pixiCommandTransform';
import { extractGraphicsCommands, graphicsDataItemToCommands } from './pixiGraphicsParser';
import { pixMatrixToSkia9, readLocalTransform, readWorldTransform } from './pixiTransform';

/** Цвет фона канваса по умолчанию (#e6e6e6) */
const DEFAULT_CLEAR = 0xe6e6e6;

export interface PixiToSkiaConverterOptions {
  /** Цвет заливки фона перед отрисовкой (0xRRGGBB) */
  clearColor?: number;
}

export interface ConvertOptions {
  /** Очистить canvas перед рисованием (false для PDF — фон рисуем отдельно) */
  clearBackground?: boolean;
}

/**
 * Ядро конвертера Pixi → Skia (CanvasKit).
 *
 * Алгоритм:
 * 1. Рекурсивный обход дерева PIXI.Container (контейнеры без лишнего concat).
 * 2. PIXI.Graphics: graphicsData → команды → PIXI.Matrix.apply → Skia Path + Paint.
 * 3. PIXI.Sprite: worldTransform на canvas + drawImageRect (текстуры из кэша).
 * 4. Тот же код используется для превью (HTML canvas) и векторного PDF (PDF canvas).
 * 5. Параллельно строится PixiDisplayObjectTree для отладки (getLastTree).
 */
export class PixiToSkiaConverter implements IPixiToSkiaConverter {
  private lastTree: PixiDisplayObjectTree | null = null;

  /** Кэш SkImage по uid baseTexture (или URL) */
  private readonly imageCache: Map<string, SkImage>;

  constructor(
    private readonly ck: CanvasKit,
    private readonly canvas: Canvas,
    private readonly options: PixiToSkiaConverterOptions = {},
    imageCache?: Map<string, SkImage>,
  ) {
    this.imageCache = imageCache ?? new Map();
  }

  // -------------------------------------------------------------------------
  // Публичный API (интерфейс PixiToSkiaConverter)
  // -------------------------------------------------------------------------

  /**
   * Главная точка входа: очищает canvas, обходит container и рисует в Skia.
   */
  convert(container: PIXI.Container, convertOptions: ConvertOptions = {}): void {
    if (convertOptions.clearBackground !== false) {
      this.clearCanvas();
    }
    // moveTo/lineTo попадают в graphicsData только после finishPoly (обычно при Pixi render)
    this.flushPendingGraphics(container);
    // Обновить матрицы с корня сцены (родитель — pixi-wrapper на stage)
    if (container.parent) {
      container.parent.updateTransform();
    } else {
      container.updateTransform();
    }
    this.lastTree = this.buildTree(container);
    this.visit(container);
  }

  /** Сбросить незавершённые POLY (линии) в graphicsData до обхода Skia */
  private flushPendingGraphics(obj: PIXI.DisplayObject): void {
    if (obj instanceof PIXI.Graphics) {
      obj.finishPoly();
    }
    if (obj instanceof PIXI.Container) {
      for (const child of obj.children) {
        this.flushPendingGraphics(child);
      }
    }
  }

  getLastTree(): PixiDisplayObjectTree | null {
    return this.lastTree;
  }

  /** Очистить кэш изображений (вызывать при destroy приложения) */
  dispose(ownsCache = false): void {
    if (!ownsCache) return;
    for (const img of this.imageCache.values()) {
      img.delete();
    }
    this.imageCache.clear();
  }

  getImageCache(): Map<string, SkImage> {
    return this.imageCache;
  }

  // -------------------------------------------------------------------------
  // Обход дерева DisplayObject
  // -------------------------------------------------------------------------

  /**
   * Обход дерева.
   * Graphics: экранные координаты через buildDeviceMatrix + transformGraphicsCommands.
   * Sprite: canvas.concat(worldTransform), затем drawImageRect с учётом anchor.
   * Container: только дети (Graphics ⊂ Container — без двойной матрицы на узле).
   */
  private visit(obj: PIXI.DisplayObject): void {
    if (!obj.visible || obj.worldAlpha <= 0) {
      return;
    }

    if (obj instanceof PIXI.Graphics) {
      this.drawGraphicsAtWorld(obj);
      if (obj instanceof PIXI.Container) {
        for (const child of obj.children) {
          this.visit(child);
        }
      }
      return;
    }

    if (obj instanceof PIXI.Sprite) {
      this.canvas.save();
      this.canvas.concat(pixMatrixToSkia9(obj.worldTransform));
      this.drawSprite(obj);
      this.canvas.restore();
      if (obj instanceof PIXI.Container) {
        for (const child of obj.children) {
          this.visit(child);
        }
      }
      return;
    }

    if (obj instanceof PIXI.Container) {
      for (const child of obj.children) {
        this.visit(child);
      }
    }
  }

  // -------------------------------------------------------------------------
  // PIXI.Graphics → Skia Path + Paint
  // -------------------------------------------------------------------------

  /**
   * Graphics: координаты через PIXI.Matrix.apply → Skia path в экранном пространстве.
   */
  private drawGraphicsAtWorld(graphics: PIXI.Graphics): void {
    const geometry = graphics.geometry;
    if (!geometry?.graphicsData?.length) {
      return;
    }

    for (const data of geometry.graphicsData) {
      const localCommands = graphicsDataItemToCommands(data);
      const device = buildDeviceMatrix(graphics.worldTransform, data.matrix);
      const commands = transformGraphicsCommands(localCommands, device);
      const { fillPath, strokePath, fillPaint, strokePaint } = this.buildPathsAndPaints(
        commands,
        graphics.worldAlpha,
      );

      if (fillPath && fillPaint) {
        this.canvas.drawPath(fillPath, fillPaint);
      }
      if (strokePath && strokePaint) {
        this.canvas.drawPath(strokePath, strokePaint);
      }

      fillPath?.delete();
      strokePath?.delete();
      fillPaint?.delete();
      strokePaint?.delete();
    }
  }

  /**
   * Строит до двух путей: для заливки и для обводки.
   * beginFill/endFill и lineStyle обрабатываются в одном проходе по командам.
   */
  private buildPathsAndPaints(
    commands: GraphicsCommand[],
    worldAlpha: number,
  ): {
    fillPath: SkPath | null;
    strokePath: SkPath | null;
    fillPaint: Paint | null;
    strokePaint: Paint | null;
  } {
    let fillPath: SkPath | null = null;
    let strokePath: SkPath | null = null;
    let fillPaint: Paint | null = null;
    let strokePaint: Paint | null = null;

    let currentFillColor = 0xffffff;
    let currentFillAlpha = 1;
    let strokeWidth = 0;
    let strokeColor = 0;
    let strokeAlpha = 1;
    let filling = false;

    const ensureFillPath = (): SkPath => {
      if (!fillPath) fillPath = new this.ck.Path();
      return fillPath;
    };
    const ensureStrokePath = (): SkPath => {
      if (!strokePath) strokePath = new this.ck.Path();
      return strokePath;
    };

    for (const cmd of commands) {
      switch (cmd.cmd) {
        case 'beginFill':
          filling = true;
          currentFillColor = cmd.color;
          currentFillAlpha = cmd.alpha ?? 1;
          if (!fillPaint) {
            fillPaint = this.createFillPaint(currentFillColor, currentFillAlpha * worldAlpha);
          } else {
            fillPaint.setColor(this.colorToCk(currentFillColor, currentFillAlpha * worldAlpha));
          }
          break;

        case 'endFill':
          filling = false;
          break;

        case 'lineStyle':
          strokeWidth = cmd.width;
          strokeColor = cmd.color;
          strokeAlpha = cmd.alpha ?? 1;
          if (!strokePaint) {
            strokePaint = this.createStrokePaint(
              strokeWidth,
              strokeColor,
              strokeAlpha * worldAlpha,
            );
          } else {
            strokePaint.setStrokeWidth(strokeWidth);
            strokePaint.setColor(this.colorToCk(strokeColor, strokeAlpha * worldAlpha));
          }
          break;

        case 'moveTo':
          if (strokePaint || strokeWidth > 0) {
            ensureStrokePath().moveTo(cmd.x, cmd.y);
          }
          break;

        case 'lineTo':
          if (strokePaint || strokeWidth > 0) {
            ensureStrokePath().lineTo(cmd.x, cmd.y);
          }
          break;

        case 'drawRect':
          if (filling) {
            ensureFillPath().addRect(
              this.ck.XYWHRect(cmd.x, cmd.y, cmd.x + cmd.width, cmd.y + cmd.height),
            );
          }
          if (strokeWidth > 0) {
            ensureStrokePath().addRect(
              this.ck.XYWHRect(cmd.x, cmd.y, cmd.x + cmd.width, cmd.y + cmd.height),
            );
          }
          break;

        case 'drawRoundedRect': {
          const rrect = this.ck.RRectXY(
            this.ck.XYWHRect(cmd.x, cmd.y, cmd.x + cmd.width, cmd.y + cmd.height),
            cmd.radius,
            cmd.radius,
          );
          if (filling) ensureFillPath().addRRect(rrect);
          if (strokeWidth > 0) ensureStrokePath().addRRect(rrect);
          break;
        }

        case 'drawEllipse':
          if (filling) {
            ensureFillPath().addOval(
              this.ck.LTRBRect(
                cmd.x - cmd.radiusX,
                cmd.y - cmd.radiusY,
                cmd.x + cmd.radiusX,
                cmd.y + cmd.radiusY,
              ),
            );
          }
          if (strokeWidth > 0) {
            ensureStrokePath().addOval(
              this.ck.LTRBRect(
                cmd.x - cmd.radiusX,
                cmd.y - cmd.radiusY,
                cmd.x + cmd.radiusX,
                cmd.y + cmd.radiusY,
              ),
            );
          }
          break;

        case 'drawCircle':
          if (filling) {
            ensureFillPath().addCircle(cmd.x, cmd.y, cmd.radius);
          }
          if (strokeWidth > 0) {
            ensureStrokePath().addCircle(cmd.x, cmd.y, cmd.radius);
          }
          break;

        case 'drawPolygon': {
          const closeStroke = cmd.points.length >= 6;
          this.addPolygonToPath(ensureFillPath(), cmd.points, filling);
          if (strokeWidth > 0) {
            this.addPolygonToPath(ensureStrokePath(), cmd.points, closeStroke);
          }
          break;
        }

        case 'drawShape':
          // drawShape — расширение; пока пропускаем неизвестные фигуры
          break;

        case 'clear':
          break;
      }
    }

    return { fillPath, strokePath, fillPaint, strokePaint };
  }

  private addPolygonToPath(path: SkPath, points: readonly number[], close: boolean): void {
    if (points.length < 2) return;
    path.moveTo(points[0]!, points[1]!);
    for (let i = 2; i < points.length; i += 2) {
      path.lineTo(points[i]!, points[i + 1]!);
    }
    if (close) path.close();
  }

  // -------------------------------------------------------------------------
  // PIXI.Sprite → Skia Image
  // -------------------------------------------------------------------------

  private drawSprite(sprite: PIXI.Sprite): void {
    const texture = sprite.texture;
    if (!texture?.valid) return;

    const skImage = this.resolveSkImage(sprite);
    if (!skImage) return;

    const paint = new this.ck.Paint();
    paint.setAntiAlias(true);
    paint.setAlphaf(sprite.worldAlpha);

    const w = sprite.width;
    const h = sprite.height;
    const ax = sprite.anchor.x;
    const ay = sprite.anchor.y;

    const src = this.ck.XYWHRect(0, 0, skImage.width(), skImage.height());
    const dest = this.ck.XYWHRect(0, 0, w, h);

    this.canvas.save();
    this.canvas.translate(-ax * w, -ay * h);
    this.canvas.drawImageRect(skImage, src, dest, paint);
    this.canvas.restore();
    paint.delete();
  }

  /**
   * Получить или закэшировать SkImage из текстуры Pixi.
   * 1) HTMLImageElement / HTMLCanvasElement на resource.source
   * 2) URL baseTexture → fetch + MakeImageFromEncoded
   */
  private resolveSkImage(sprite: PIXI.Sprite): SkImage | null {
    const base = sprite.texture.baseTexture;
    const cacheKey = String(base.uid);

    const cached = this.imageCache.get(cacheKey);
    if (cached) return cached;

    const resource = base.resource as {
      source?: HTMLImageElement | HTMLCanvasElement;
      url?: string;
      src?: string;
    } | null;

    const source = resource?.source;
    if (source instanceof HTMLImageElement || source instanceof HTMLCanvasElement) {
      if (source.width === 0 || source.height === 0) return null;
      const image = this.ck.MakeImageFromCanvasImageSource(source);
      if (image) {
        this.imageCache.set(cacheKey, image);
        return image;
      }
    }

    const url = resource?.url ?? resource?.src;
    if (url && typeof url === 'string') {
      // Синхронный convert() не ждёт fetch — кэшируем только уже загруженные URL
      // через отдельный preload; здесь пробуем синхронно только canvas/image source.
      void this.preloadImageFromUrl(cacheKey, url);
    }

    return null;
  }

  /** Предзагрузка текстур по URL (вызвать до convert, если есть Sprite) */
  async preloadImageFromUrl(cacheKey: string, url: string): Promise<void> {
    if (this.imageCache.has(cacheKey)) return;
    try {
      const response = await fetch(url);
      const buffer = await response.arrayBuffer();
      const image = this.ck.MakeImageFromEncoded(new Uint8Array(buffer));
      if (image) this.imageCache.set(cacheKey, image);
    } catch (e) {
      console.warn('[PixiToSkiaConverter] Failed to preload image:', url, e);
    }
  }

  // -------------------------------------------------------------------------
  // Построение дерева (отладка / getLastTree)
  // -------------------------------------------------------------------------

  private buildTree(container: PIXI.Container): PixiDisplayObjectTree {
    return this.buildContainerNode(container) as PixiDisplayObjectTree;
  }

  private buildContainerNode(obj: PIXI.Container): PixiContainerNode {
    const base = this.nodeBase(obj);
    const children: PixiDisplayObjectNode[] = [];

    for (const child of obj.children) {
      children.push(this.buildNode(child));
    }

    return { ...base, kind: 'container', children };
  }

  private buildNode(obj: PIXI.DisplayObject): PixiDisplayObjectNode {
    if (obj instanceof PIXI.Graphics) {
      return this.buildGraphicsNode(obj);
    }
    if (obj instanceof PIXI.Sprite) {
      return this.buildSpriteNode(obj);
    }
    if (obj instanceof PIXI.Container) {
      return this.buildContainerNode(obj);
    }
    return {
      ...this.nodeBase(obj),
      kind: 'unknown',
      pixiType: obj.constructor.name,
    };
  }

  private buildGraphicsNode(g: PIXI.Graphics): PixiGraphicsNode {
    return {
      ...this.nodeBase(g),
      kind: 'graphics',
      commands: extractGraphicsCommands(g),
    };
  }

  private buildSpriteNode(s: PIXI.Sprite): PixiSpriteNode {
    const base = s.texture.baseTexture.resource as { url?: string; src?: string } | null;
    const textureUrl = base?.url ?? base?.src ?? '';

    return {
      ...this.nodeBase(s),
      kind: 'sprite',
      textureUrl: String(textureUrl),
      width: s.width,
      height: s.height,
      anchor: { x: s.anchor.x, y: s.anchor.y },
    };
  }

  private nodeBase(obj: PIXI.DisplayObject): {
    name?: string;
    transform: Transform;
    worldTransform: WorldTransform;
    visible: boolean;
  } {
    return {
      name: obj.name || undefined,
      transform: readLocalTransform(obj),
      worldTransform: readWorldTransform(obj),
      visible: obj.visible,
    };
  }

  // -------------------------------------------------------------------------
  // Утилиты CanvasKit
  // -------------------------------------------------------------------------

  private clearCanvas(): void {
    const color = this.options.clearColor ?? DEFAULT_CLEAR;
    this.canvas.clear(
      this.ck.Color4f(
        ((color >> 16) & 0xff) / 255,
        ((color >> 8) & 0xff) / 255,
        (color & 0xff) / 255,
        1,
      ),
    );
  }

  private createFillPaint(color: number, alpha: number): Paint {
    const paint = new this.ck.Paint();
    paint.setColor(this.colorToCk(color, alpha));
    paint.setStyle(this.ck.PaintStyle.Fill);
    paint.setAntiAlias(true);
    return paint;
  }

  private createStrokePaint(width: number, color: number, alpha: number): Paint {
    const paint = new this.ck.Paint();
    paint.setColor(this.colorToCk(color, alpha));
    paint.setStyle(this.ck.PaintStyle.Stroke);
    paint.setStrokeWidth(width);
    paint.setAntiAlias(true);
    return paint;
  }

  private colorToCk(color: number, alpha: number) {
    return this.ck.Color((color >> 16) & 0xff, (color >> 8) & 0xff, color & 0xff, alpha);
  }
}
