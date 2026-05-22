import type * as PIXI from 'pixi.js-legacy';

// ---------------------------------------------------------------------------
// Трансформации
// ---------------------------------------------------------------------------

export interface Vec2 {
  x: number;
  y: number;
}

/** Локальные трансформации DisplayObject (как в Pixi: position, angle, scale) */
export interface Transform {
  position: Vec2;
  /** Угол в градусах (Pixi `angle`) */
  rotation: number;
  scale: Vec2;
  alpha?: number;
}

/** Накопленная мировая матрица после обхода родительских контейнеров */
export interface WorldTransform extends Transform {
  pivot?: Vec2;
}

// ---------------------------------------------------------------------------
// Команды PIXI.Graphics → нормализованное представление для Skia
// ---------------------------------------------------------------------------

export type GraphicsCommand =
  | { cmd: 'beginFill'; color: number; alpha?: number }
  | { cmd: 'endFill' }
  | { cmd: 'lineStyle'; width: number; color: number; alpha?: number }
  | { cmd: 'moveTo'; x: number; y: number }
  | { cmd: 'lineTo'; x: number; y: number }
  | { cmd: 'drawRect'; x: number; y: number; width: number; height: number }
  | { cmd: 'drawRoundedRect'; x: number; y: number; width: number; height: number; radius: number }
  | { cmd: 'drawEllipse'; x: number; y: number; radiusX: number; radiusY: number }
  | { cmd: 'drawCircle'; x: number; y: number; radius: number }
  | { cmd: 'drawPolygon'; points: readonly number[] }
  | { cmd: 'drawShape'; shape: GraphicsShapeRef }
  | { cmd: 'closePath' }
  | { cmd: 'clear' };

/** Ссылка на произвольную фигуру (PIXI.Graphics#drawShape) */
export interface GraphicsShapeRef {
  type: string;
  data?: unknown;
}

// ---------------------------------------------------------------------------
// Рекурсивное дерево DisplayObject (результат обхода PIXI.Container)
// ---------------------------------------------------------------------------

export interface PixiNodeBase {
  /** Имя из displayObject.name, если задано */
  name?: string;
  transform: Transform;
  worldTransform: WorldTransform;
  visible: boolean;
}

export interface PixiContainerNode extends PixiNodeBase {
  kind: 'container';
  children: PixiDisplayObjectNode[];
}

export interface PixiGraphicsNode extends PixiNodeBase {
  kind: 'graphics';
  commands: GraphicsCommand[];
}

export interface PixiSpriteNode extends PixiNodeBase {
  kind: 'sprite';
  textureUrl: string;
  width: number;
  height: number;
  anchor: Vec2;
}

export interface PixiTextNode extends PixiNodeBase {
  kind: 'text';
  text: string;
}

export interface PixiUnknownNode extends PixiNodeBase {
  kind: 'unknown';
  pixiType: string;
}

/** Рекурсивный union всех поддерживаемых / неизвестных узлов дерева */
export type PixiDisplayObjectNode =
  | PixiContainerNode
  | PixiGraphicsNode
  | PixiSpriteNode
  | PixiTextNode
  | PixiUnknownNode;

/** Корень дерева — всегда контейнер (обычно mainContainer из задания) */
export type PixiDisplayObjectTree = PixiContainerNode;

// ---------------------------------------------------------------------------
// Skia renderer (обёртка над CanvasKit / Skia PDF backend)
// ---------------------------------------------------------------------------

export interface SkiaRenderOptions {
  width: number;
  height: number;
  background?: number;
}

export interface SkiaRenderer {
  /** Инициализация поверхности (canvas или PDF document) */
  init(options: SkiaRenderOptions): Promise<void>;

  clear(): void;

  /** Сохранить текущую матрицу трансформации */
  pushTransform(transform: WorldTransform): void;

  /** Восстановить предыдущую матрицу */
  popTransform(): void;

  /** Отрисовать набор Graphics-команд в текущей системе координат */
  drawGraphics(commands: readonly GraphicsCommand[]): void;

  /** Отрисовать спрайт (PNG и др.) */
  drawSprite(node: PixiSpriteNode): void;

  /** Отрисовать всё дерево Pixi рекурсивно */
  renderTree(tree: PixiDisplayObjectTree): void;

  /** Завершить кадр / сбросить surface */
  flush(): void;

  /** HTML canvas (для превью) или null при рендере только в PDF */
  getCanvas(): HTMLCanvasElement | null;
}

// ---------------------------------------------------------------------------
// Конвертер Pixi → Skia
// ---------------------------------------------------------------------------

export interface PixiToSkiaConverter {
  /**
   * Обходит PIXI.Container, строит PixiDisplayObjectTree
   * и передаёт результат в SkiaRenderer.
   */
  convert(container: PIXI.Container): void;

  /** Последнее сконвертированное дерево (для отладки / тестов) */
  getLastTree(): PixiDisplayObjectTree | null;
}
