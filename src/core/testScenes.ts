import { createTestScene } from './createTestScene';
import * as PIXI from 'pixi.js-legacy';

export type SceneId = 'assignment' | 'shapes' | 'lines';

export interface TestSceneEntry {
  id: SceneId;
  label: string;
  create: () => PIXI.Container;
}

/** Сцена из ТЗ (g1–g4, subContainer) */
function createAssignmentScene(): PIXI.Container {
  const scene = createTestScene();
  scene.name = 'assignment';
  return scene;
}

/** Несколько цветных фигур без вложенности */
function createShapesScene(): PIXI.Container {
  const root = new PIXI.Container();
  root.name = 'shapes';

  const items = [
    { x: 80, y: 90, color: 0xe91e63, draw: (g: PIXI.Graphics) => g.drawCircle(0, 0, 55) },
    { x: 220, y: 120, color: 0x4caf50, draw: (g: PIXI.Graphics) => g.drawRect(-60, -40, 120, 80) },
    { x: 360, y: 80, color: 0x2196f3, draw: (g: PIXI.Graphics) => g.drawEllipse(0, 0, 70, 45) },
  ];

  for (let i = 0; i < items.length; i++) {
    const g = new PIXI.Graphics();
    g.name = `shape-${i}`;
    g.beginFill(items[i]!.color);
    items[i]!.draw(g);
    g.endFill();
    g.position.set(items[i]!.x, items[i]!.y);
    g.angle = i * 18;
    g.eventMode = 'static';
    g.cursor = 'pointer';
    root.addChild(g);
  }

  return root;
}

/** Акцент на линиях и вложенном контейнере */
function createLinesScene(): PIXI.Container {
  const root = new PIXI.Container();
  const group = new PIXI.Container();
  group.position.set(100, 60);
  root.name = 'lines';

  const lines = [
    { color: 0xffffff, x1: 0, y1: 0, x2: 280, y2: 180 },
    { color: 0xffeb3b, x1: 20, y1: 200, x2: 300, y2: 20 },
    { color: 0xff5722, x1: 0, y1: 120, x2: 320, y2: 100 },
  ];

  lines.forEach((line, i) => {
    const g = new PIXI.Graphics();
    g.name = `line-${i}`;
    g.lineStyle(8, line.color, 1);
    g.moveTo(line.x1, line.y1);
    g.lineTo(line.x2, line.y2);
    g.angle = i * 8 - 12;
    g.eventMode = 'static';
    g.cursor = 'pointer';
    group.addChild(g);
  });

  root.addChild(group);
  return root;
}

export const TEST_SCENES: TestSceneEntry[] = [
  { id: 'assignment', label: 'ТЗ (g1–g4)', create: createAssignmentScene },
  { id: 'shapes', label: 'Фигуры', create: createShapesScene },
  { id: 'lines', label: 'Линии', create: createLinesScene },
];

export function createSceneById(id: SceneId): PIXI.Container {
  const entry = TEST_SCENES.find((s) => s.id === id);
  if (!entry) throw new Error(`Unknown scene: ${id}`);
  return entry.create();
}
