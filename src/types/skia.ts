import type { SceneObject } from './scene';

/** Normalized draw instructions for Skia renderer */
export type SkiaDrawOp =
  | { type: 'rect'; object: SceneObject & { kind: 'rect' } }
  | { type: 'triangle'; object: SceneObject & { kind: 'triangle' } }
  | { type: 'polygon'; object: SceneObject & { kind: 'polygon' } }
  | { type: 'line'; object: SceneObject & { kind: 'line' } }
  | { type: 'image'; object: SceneObject & { kind: 'image' } };

export interface SkiaScene {
  width: number;
  height: number;
  background: number;
  ops: SkiaDrawOp[];
}
