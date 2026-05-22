import type { Scene, SceneObject } from '../types/scene';
import { randomColor, rgb } from '../utils/colors';
import { randomInRange, uid } from '../utils/geometry';

const SCENE_WIDTH = 480;
const SCENE_HEIGHT = 360;

type Listener = (scene: Scene) => void;

export class SceneManager {
  private scene: Scene;
  private listeners = new Set<Listener>();

  constructor() {
    this.scene = {
      width: SCENE_WIDTH,
      height: SCENE_HEIGHT,
      background: rgb(230, 230, 230),
      objects: this.createDemoScene(),
    };
  }

  getScene(): Scene {
    return this.scene;
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    listener(this.scene);
    return () => this.listeners.delete(listener);
  }

  addRandomObject(): void {
    const kind = Math.floor(Math.random() * 4);
    let obj: SceneObject;

    switch (kind) {
      case 0:
        obj = {
          id: uid('rect'),
          kind: 'rect',
          x: randomInRange(40, 320),
          y: randomInRange(40, 240),
          width: randomInRange(40, 120),
          height: randomInRange(30, 90),
          rotation: randomInRange(-45, 45),
          fill: randomColor(),
          alpha: 1,
        };
        break;
      case 1:
        obj = {
          id: uid('tri'),
          kind: 'triangle',
          x: randomInRange(60, 340),
          y: randomInRange(60, 260),
          size: randomInRange(50, 100),
          rotation: randomInRange(0, 360),
          fill: randomColor(),
          alpha: 1,
        };
        break;
      case 2:
        obj = {
          id: uid('poly'),
          kind: 'polygon',
          x: randomInRange(80, 360),
          y: randomInRange(80, 280),
          radius: randomInRange(30, 55),
          sides: 6,
          rotation: randomInRange(0, 360),
          fill: randomColor(),
          alpha: 1,
        };
        break;
      default:
        obj = {
          id: uid('line'),
          kind: 'line',
          x: randomInRange(20, 200),
          y: randomInRange(20, 200),
          x2: randomInRange(200, 460),
          y2: randomInRange(100, 340),
          strokeWidth: randomInRange(4, 10),
          stroke: rgb(0, 0, 0),
          rotation: 0,
          alpha: 1,
        };
    }

    this.scene = {
      ...this.scene,
      objects: [...this.scene.objects, obj],
    };
    this.notify();
  }

  private notify(): void {
    const snapshot = this.getScene();
    for (const listener of this.listeners) {
      listener(snapshot);
    }
  }

  private createDemoScene(): SceneObject[] {
    return [
      {
        id: 'demo-rect',
        kind: 'rect',
        x: 120,
        y: 80,
        width: 140,
        height: 90,
        rotation: -18,
        fill: rgb(76, 175, 80),
        alpha: 1,
      },
      {
        id: 'demo-tri',
        kind: 'triangle',
        x: 200,
        y: 140,
        size: 90,
        rotation: 12,
        fill: rgb(255, 152, 0),
        alpha: 1,
      },
      {
        id: 'demo-hex',
        kind: 'polygon',
        x: 280,
        y: 160,
        radius: 48,
        sides: 6,
        rotation: 8,
        fill: rgb(33, 150, 243),
        alpha: 1,
      },
      {
        id: 'demo-line',
        kind: 'line',
        x: 60,
        y: 280,
        x2: 420,
        y2: 60,
        strokeWidth: 8,
        stroke: rgb(0, 0, 0),
        rotation: 0,
        alpha: 1,
      },
      {
        id: 'demo-img',
        kind: 'image',
        x: 175,
        y: 220,
        width: 90,
        height: 70,
        rotation: 0,
        alpha: 1,
        src: '/images/room.svg',
      },
    ];
  }
}
