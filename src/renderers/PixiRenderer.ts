import * as PIXI from 'pixi.js-legacy';
import type { Scene, SceneObject } from '../types/scene';

export class PixiRenderer {
  private app: PIXI.Application;
  private container: PIXI.Container;
  private textureCache = new Map<string, PIXI.Texture>();

  constructor(
    host: HTMLElement,
    width: number,
    height: number,
    backgroundColor = 0xe6e6e6,
  ) {
    // Требование ТЗ: forceCanvas: true
    this.app = new PIXI.Application({
      width,
      height,
      backgroundColor,
      antialias: true,
      resolution: window.devicePixelRatio || 1,
      autoDensity: true,
      forceCanvas: true,
    });
    host.appendChild(this.app.view as HTMLCanvasElement);
    this.container = new PIXI.Container();
    this.app.stage.addChild(this.container);
  }

  async render(scene: Scene): Promise<void> {
    this.app.renderer.background.color = scene.background;
    this.container.removeChildren();

    for (const object of scene.objects) {
      const display = await this.createDisplayObject(object);
      this.container.addChild(display);
    }
  }

  getCanvas(): HTMLCanvasElement {
    return this.app.view as HTMLCanvasElement;
  }

  /** Показать PIXI.Container на сцене (тестовая сцена из задания) */
  showContainer(container: PIXI.Container): void {
    this.container.removeChildren();
    this.container.addChild(container);
    // stage без parent — updateTransform на stage падает; обновляем поддерево wrapper
    this.container.updateTransform();
    this.app.renderer.render(this.app.stage);
  }

  getApplication(): PIXI.Application {
    return this.app;
  }

  destroy(): void {
    this.app.destroy(true, { children: true, texture: true, baseTexture: true });
  }

  private async createDisplayObject(object: SceneObject): Promise<PIXI.DisplayObject> {
    switch (object.kind) {
      case 'rect': {
        const g = new PIXI.Graphics();
        g.beginFill(object.fill, object.alpha);
        g.drawRect(0, 0, object.width, object.height);
        g.endFill();
        g.pivot.set(object.width / 2, object.height / 2);
        g.position.set(object.x + object.width / 2, object.y + object.height / 2);
        g.rotation = (object.rotation * Math.PI) / 180;
        return g;
      }
      case 'triangle': {
        const g = new PIXI.Graphics();
        const h = (object.size * Math.sqrt(3)) / 2;
        g.beginFill(object.fill, object.alpha);
        g.moveTo(0, -h * (2 / 3));
        g.lineTo(-object.size / 2, h / 3);
        g.lineTo(object.size / 2, h / 3);
        g.closePath();
        g.endFill();
        g.position.set(object.x, object.y);
        g.rotation = (object.rotation * Math.PI) / 180;
        return g;
      }
      case 'polygon': {
        const g = new PIXI.Graphics();
        g.beginFill(object.fill, object.alpha);
        const points: number[] = [];
        for (let i = 0; i < object.sides; i++) {
          const angle = (i / object.sides) * Math.PI * 2 - Math.PI / 2;
          points.push(Math.cos(angle) * object.radius, Math.sin(angle) * object.radius);
        }
        g.drawPolygon(points);
        g.endFill();
        g.position.set(object.x, object.y);
        g.rotation = (object.rotation * Math.PI) / 180;
        return g;
      }
      case 'line': {
        const g = new PIXI.Graphics();
        g.lineStyle(object.strokeWidth, object.stroke, object.alpha);
        g.moveTo(object.x, object.y);
        g.lineTo(object.x2, object.y2);
        return g;
      }
      case 'image': {
        const texture = await this.loadTexture(object.src);
        const sprite = new PIXI.Sprite(texture);
        sprite.width = object.width;
        sprite.height = object.height;
        sprite.position.set(object.x, object.y);
        sprite.rotation = (object.rotation * Math.PI) / 180;
        sprite.alpha = object.alpha;
        return sprite;
      }
    }
  }

  private async loadTexture(src: string): Promise<PIXI.Texture> {
    const cached = this.textureCache.get(src);
    if (cached) return cached;

    return new Promise((resolve, reject) => {
      const texture = PIXI.Texture.from(src);
      if (texture.baseTexture.valid) {
        this.textureCache.set(src, texture);
        resolve(texture);
        return;
      }
      texture.baseTexture.once('loaded', () => {
        this.textureCache.set(src, texture);
        resolve(texture);
      });
      texture.baseTexture.once('error', reject);
    });
  }
}
