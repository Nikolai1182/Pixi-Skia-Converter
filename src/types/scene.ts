export type ShapeKind = 'rect' | 'triangle' | 'polygon' | 'line' | 'image';

export interface BaseObject {
  id: string;
  kind: ShapeKind;
  x: number;
  y: number;
  rotation: number;
  alpha: number;
}

export interface RectObject extends BaseObject {
  kind: 'rect';
  width: number;
  height: number;
  fill: number;
}

export interface TriangleObject extends BaseObject {
  kind: 'triangle';
  size: number;
  fill: number;
}

export interface PolygonObject extends BaseObject {
  kind: 'polygon';
  radius: number;
  sides: number;
  fill: number;
}

export interface LineObject extends BaseObject {
  kind: 'line';
  x2: number;
  y2: number;
  strokeWidth: number;
  stroke: number;
}

export interface ImageObject extends BaseObject {
  kind: 'image';
  width: number;
  height: number;
  src: string;
}

export type SceneObject =
  | RectObject
  | TriangleObject
  | PolygonObject
  | LineObject
  | ImageObject;

export interface Scene {
  width: number;
  height: number;
  background: number;
  objects: SceneObject[];
}
