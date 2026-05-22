import type { Canvas } from '@rollerbird/canvaskit-wasm-pdf';
import * as PIXI from 'pixi.js-legacy';
import type { Transform, Vec2, WorldTransform } from '../types/skiaconverter';

/** Локальные трансформации DisplayObject → структура Transform */
export function readLocalTransform(obj: PIXI.DisplayObject): Transform {
  return {
    position: { x: obj.position.x, y: obj.position.y },
    rotation: obj.angle,
    scale: { x: obj.scale.x, y: obj.scale.y },
    alpha: obj.alpha,
  };
}

/** Мировые трансформации с учётом накопленной иерархии (через worldTransform) */
export function readWorldTransform(obj: PIXI.DisplayObject): WorldTransform {
  const wt = obj.worldTransform;
  return {
    position: { x: wt.tx, y: wt.ty },
    rotation: obj.angle,
    scale: { x: obj.scale.x, y: obj.scale.y },
    alpha: obj.worldAlpha,
    pivot: { x: obj.pivot.x, y: obj.pivot.y },
  };
}

/**
 * Синхронизирует внутреннюю матрицу Pixi перед чтением transform.
 */
export function syncPixiTransform(obj: PIXI.DisplayObject): void {
  if (obj.parent) {
    obj.transform.updateTransform(obj.parent.transform);
  } else {
    obj.updateTransform();
  }
}

/**
 * Применяет localTransform к CanvasKit (canvas.concat).
 * Для Graphics не используется — там координаты через Matrix.apply в pixiCommandTransform.
 */
export function applyPixiLocalTransform(canvas: Canvas, obj: PIXI.DisplayObject): void {
  syncPixiTransform(obj);
  const m = obj.transform.localTransform;
  canvas.concat(pixMatrixToSkia9(m));
}

/** worldTransform на canvas — используется для PIXI.Sprite в visit(). */
export function applyPixiWorldTransform(canvas: Canvas, obj: PIXI.DisplayObject): void {
  canvas.concat(pixMatrixToSkia9(obj.worldTransform));
}

/** Дополнительная матрица на отдельной фигуре GraphicsData (если задана) */
export function applyGraphicsDataMatrix(
  canvas: Canvas,
  matrix: PIXI.Matrix | null | undefined,
): void {
  if (!matrix) return;
  canvas.concat(pixMatrixToSkia9(matrix));
}

/** Pixi Matrix (a,b,c,d,tx,ty) → массив 3×3 для CanvasKit (совпадает с Matrix.toArray) */
export function pixMatrixToSkia9(m: PIXI.Matrix): number[] {
  return Array.from(m.toArray(false));
}

export function vec2FromPoint(p: PIXI.IPointData): Vec2 {
  return { x: p.x, y: p.y };
}
