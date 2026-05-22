import * as PIXI from 'pixi.js-legacy';
import { SkiaHitTester } from '../renderers/SkiaHitTester';

export type PointerSource = 'pixi' | 'skia';

export type PointerHitHandler = (
  target: PIXI.DisplayObject,
  type: 'pointerdown' | 'pointerup',
  source: PointerSource,
) => void;

/**
 * Синхронизация pointerDown / pointerUp между Pixi и Skia канвасами.
 * Один hit-test на общей сцене — обработчик вызывается один раз с указанием источника.
 */
export class PointerEventBridge {
  private readonly hitTester = new SkiaHitTester();
  private getScene: (() => PIXI.Container) | null = null;
  private handler: PointerHitHandler | null = null;
  private activePointerId: number | null = null;
  private pressedTarget: PIXI.DisplayObject | null = null;

  constructor(
    private readonly pixiCanvas: HTMLCanvasElement,
    private readonly skiaCanvas: HTMLCanvasElement,
  ) {}

  bind(getScene: () => PIXI.Container, handler: PointerHitHandler): void {
    this.getScene = getScene;
    this.handler = handler;
  }

  attach(): void {
    this.attachCanvas(this.pixiCanvas, 'pixi');
    this.attachCanvas(this.skiaCanvas, 'skia');
  }

  detach(): void {
    // Listeners остаются на время жизни приложения (демо)
  }

  private attachCanvas(canvas: HTMLCanvasElement, source: PointerSource): void {
    canvas.style.touchAction = 'none';

    canvas.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      if (this.activePointerId !== null) return;
      this.activePointerId = e.pointerId;
      canvas.setPointerCapture(e.pointerId);

      const { x, y } = this.coords(canvas, e);
      const target = this.hitTest(x, y);
      this.pressedTarget = target;

      if (target && this.handler) {
        this.handler(target, 'pointerdown', source);
        this.dispatchToTarget(target, 'pointerdown', x, y);
      }
    });

    canvas.addEventListener('pointerup', (e) => {
      e.stopPropagation();
      if (this.activePointerId !== e.pointerId) return;
      this.activePointerId = null;

      const { x, y } = this.coords(canvas, e);
      const target = this.hitTest(x, y) ?? this.pressedTarget;
      this.pressedTarget = null;

      if (target && this.handler) {
        this.handler(target, 'pointerup', source);
        this.dispatchToTarget(target, 'pointerup', x, y);
      }

      try {
        canvas.releasePointerCapture(e.pointerId);
      } catch {
        /* already released */
      }
    });

    canvas.addEventListener('pointercancel', (e) => {
      e.stopPropagation();
      this.activePointerId = null;
      this.pressedTarget = null;
    });
  }

  private hitTest(x: number, y: number): PIXI.DisplayObject | null {
    const root = this.getScene?.();
    if (!root) return null;
    this.hitTester.bindRoot(root);
    return this.hitTester.hitTest(x, y);
  }

  private coords(canvas: HTMLCanvasElement, e: PointerEvent): { x: number; y: number } {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  }

  private dispatchToTarget(
    target: PIXI.DisplayObject,
    type: 'pointerdown' | 'pointerup',
    x: number,
    y: number,
  ): void {
    const event = {
      type,
      pointerType: 'mouse',
      global: { x, y },
    };
    target.emit(type, event as unknown as PIXI.FederatedPointerEvent);
  }
}
