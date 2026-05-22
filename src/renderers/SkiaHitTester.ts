import * as PIXI from 'pixi.js-legacy';

/** Результат hit-test на канвасе Skia (координаты = пиксели canvas) */
export interface SkiaHitResult {
  target: PIXI.DisplayObject;
  /** pointerdown | pointerup */
  eventType: 'pointerdown' | 'pointerup';
}

/**
 * Hit-testing для Skia-канваса.
 *
 * Координатная система совпадает с Pixi (тот же container на stage),
 * но события слушаются на HTML canvas Skia — как требует задание.
 */
export class SkiaHitTester {
  private root: PIXI.Container | null = null;
  private readonly tempPoint = new PIXI.Point();

  bindRoot(container: PIXI.Container): void {
    this.root = container;
  }

  /**
   * Ищет верхний интерактивный объект под курсором.
   * Обход в обратном порядке children (как z-order Pixi).
   */
  hitTest(canvasX: number, canvasY: number): PIXI.DisplayObject | null {
    if (!this.root) return null;
    this.tempPoint.set(canvasX, canvasY);
    return this.hitTestRecursive(this.root, this.tempPoint);
  }

  private hitTestRecursive(
    container: PIXI.Container,
    globalPoint: PIXI.Point,
  ): PIXI.DisplayObject | null {
    for (let i = container.children.length - 1; i >= 0; i--) {
      const child = container.children[i]!;
      if (!child.visible || child.worldAlpha <= 0) continue;

      if (child instanceof PIXI.Container) {
        const nested = this.hitTestRecursive(child, globalPoint);
        if (nested) return nested;
      }

      if (this.isInteractive(child) && this.containsGlobalPoint(child, globalPoint)) {
        return child;
      }
    }
    return null;
  }

  private isInteractive(obj: PIXI.DisplayObject): boolean {
    if (obj.eventMode === 'none') return false;
    if (obj.eventMode === 'static' || obj.eventMode === 'auto') return true;
    return Boolean(obj.name);
  }

  /** globalPoint → local + containsPoint / bounds fallback */
  private containsGlobalPoint(obj: PIXI.DisplayObject, globalPoint: PIXI.Point): boolean {
    const local = obj.worldTransform.applyInverse(globalPoint, new PIXI.Point());

    if (obj instanceof PIXI.Graphics || obj instanceof PIXI.Sprite) {
      if (obj.containsPoint(local)) return true;
    }

    const bounds = obj.getLocalBounds();
    return (
      local.x >= bounds.x &&
      local.x <= bounds.x + bounds.width &&
      local.y >= bounds.y &&
      local.y <= bounds.y + bounds.height
    );
  }

  /** Проброс pointer-события в Pixi-объект (как на левом канвасе) */
  dispatchPointerEvent(
    target: PIXI.DisplayObject,
    type: 'pointerdown' | 'pointerup',
    canvasX: number,
    canvasY: number,
  ): void {
    const event = {
      type,
      pointerType: 'mouse',
      global: { x: canvasX, y: canvasY },
      getLocalPosition: (container: PIXI.Container) =>
        container.worldTransform.applyInverse(new PIXI.Point(canvasX, canvasY)),
    };
    // Упрощённое событие для console.log в createTestScene (g1/g2)
    target.emit(type, event as unknown as PIXI.FederatedPointerEvent);
  }
}
