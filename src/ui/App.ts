import { APP_CONFIG } from '../config';
import { TEST_SCENES } from '../core/testScenes';
import { PixiRenderer } from '../renderers/PixiRenderer';
import { SkiaRenderer } from '../renderers/SkiaRenderer';
import { PointerEventBridge } from './PointerEventBridge';
import * as PIXI from 'pixi.js-legacy';

/** Конфигурация, передаётся из main.ts */
export type AppConfig = typeof APP_CONFIG;

/**
 * Оркестратор UI: Pixi-канвас, Skia-канвас, кнопки, сцены, события.
 *
 * Не создаёт PIXI.Application напрямую — делегирует в PixiRenderer (forceCanvas).
 * Skia и конвертер инициализируются в SkiaRenderer.init().
 */
export class App {
  /** Pixi.Application (forceCanvas) + отображение PIXI.Container */
  private readonly pixiRenderer: PixiRenderer;
  /** CanvasKit WASM + PixiToSkiaConverter + exportToPDF */
  private readonly skiaRenderer: SkiaRenderer;
  /** Синхронизация pointer между левым и правым канвасом */
  private readonly pointerBridge: PointerEventBridge;

  private activeScene: PIXI.Container;
  private sceneIndex = 0;
  private autoSceneTimer: ReturnType<typeof setInterval> | null = null;

  private readonly config: AppConfig;
  private readonly btnGenerate: HTMLButtonElement;
  private readonly btnExport: HTMLButtonElement;
  private readonly btnNextScene: HTMLButtonElement;
  private readonly autoSceneCheckbox: HTMLInputElement;
  private readonly statusEl: HTMLElement;
  private readonly sceneButtonsHost: HTMLElement;

  constructor(root: HTMLElement, config: AppConfig = APP_CONFIG) {
    this.config = config;

    const pixiHost = root.querySelector<HTMLElement>('#pixi-host');
    const skiaCanvas = root.querySelector<HTMLCanvasElement>('#skia-canvas');
    this.btnGenerate = root.querySelector<HTMLButtonElement>('#btn-generate')!;
    this.btnExport = root.querySelector<HTMLButtonElement>('#btn-export')!;
    this.btnNextScene = root.querySelector<HTMLButtonElement>('#btn-next-scene')!;
    this.autoSceneCheckbox = root.querySelector<HTMLInputElement>('#auto-scene')!;
    this.statusEl = root.querySelector<HTMLElement>('#status')!;
    this.sceneButtonsHost = root.querySelector<HTMLElement>('#scene-buttons')!;

    if (!pixiHost || !skiaCanvas) {
      throw new Error('Canvas hosts not found in DOM');
    }

    // --- Pixi: Application с forceCanvas: true (требование ТЗ) ---
    this.pixiRenderer = new PixiRenderer(
      pixiHost,
      config.canvasWidth,
      config.canvasHeight,
      config.backgroundColor,
    );

    // --- Skia: CanvasKit surface на правом canvas ---
    this.skiaRenderer = new SkiaRenderer(skiaCanvas, {
      width: config.canvasWidth,
      height: config.canvasHeight,
      clearColor: config.backgroundColor,
    });

    this.pointerBridge = new PointerEventBridge(
      this.pixiRenderer.getCanvas(),
      skiaCanvas,
    );

    this.activeScene = TEST_SCENES[0]!.create();
    this.buildSceneButtons();
    this.wireControls();
  }

  /**
   * Асинхронный старт: WASM Skia, мост событий, первая сцена.
   */
  async start(): Promise<void> {
    this.setStatus('Загрузка CanvasKit (WASM)…');
    await this.skiaRenderer.init();

    this.pointerBridge.bind(
      () => this.activeScene,
      (target, type, source) => this.onPointerHit(target, type, source),
    );
    this.pointerBridge.attach();
    this.disablePixiNativePointerDuplication();

    this.loadSceneByIndex(0);
    this.setStatus('Готово. Pixi + Skia синхронизированы. Кликните g1/g2.');
  }

  // -------------------------------------------------------------------------
  // UI: кнопки управления
  // -------------------------------------------------------------------------

  private buildSceneButtons(): void {
    this.sceneButtonsHost.replaceChildren();

    TEST_SCENES.forEach((entry, index) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn btn--scene';
      btn.textContent = entry.label;
      btn.dataset.sceneId = entry.id;
      btn.addEventListener('click', () => this.loadSceneByIndex(index));
      this.sceneButtonsHost.appendChild(btn);
    });
  }

  private wireControls(): void {
    // ТЗ: кнопка случайной фигуры/линии
    this.btnGenerate.addEventListener('click', () => {
      this.addRandomGraphic();
      this.refreshCanvases();
      this.setStatus('Добавлена случайная фигура/линия.');
    });

    // ТЗ: экспорт векторного PDF
    this.btnExport.addEventListener('click', () => {
      void this.exportPdf();
    });

    this.btnNextScene.addEventListener('click', () => {
      this.loadSceneByIndex((this.sceneIndex + 1) % TEST_SCENES.length);
    });

    this.autoSceneCheckbox.addEventListener('change', () => {
      if (this.autoSceneCheckbox.checked) {
        this.startAutoScene();
      } else {
        this.stopAutoScene();
      }
    });
  }

  private updateSceneButtonsUi(): void {
    const buttons = this.sceneButtonsHost.querySelectorAll<HTMLButtonElement>('.btn--scene');
    buttons.forEach((btn, i) => {
      btn.classList.toggle('is-active', i === this.sceneIndex);
    });
  }

  private setStatus(text: string): void {
    this.statusEl.textContent = text;
  }

  // -------------------------------------------------------------------------
  // Сцены (ТЗ + доп. тестовые)
  // -------------------------------------------------------------------------

  private loadSceneByIndex(index: number): void {
    this.sceneIndex = index;
    const entry = TEST_SCENES[index]!;
    this.activeScene = entry.create();
    this.registerAssignmentHandlers(this.activeScene);
    this.refreshCanvases();
    this.updateSceneButtonsUi();
    this.setStatus(`Сцена: ${entry.label}`);
  }

  private startAutoScene(): void {
    this.stopAutoScene();
    this.autoSceneTimer = setInterval(() => {
      this.loadSceneByIndex((this.sceneIndex + 1) % TEST_SCENES.length);
    }, this.config.autoSceneIntervalMs);
    this.setStatus(`Авто-смена сцен (${this.config.autoSceneIntervalMs / 1000} с)`);
  }

  private stopAutoScene(): void {
    if (this.autoSceneTimer) {
      clearInterval(this.autoSceneTimer);
      this.autoSceneTimer = null;
    }
  }

  /** Обработчики из примера ТЗ (g1 pointerdown, g2 pointerup) */
  private registerAssignmentHandlers(root: PIXI.Container): void {
    const g1 = root.getChildByName('g1');
    const g2 = root.getChildByName('g2');

    if (g1) {
      g1.off('pointerdown');
      g1.on('pointerdown', () => console.log('g1 pointerdown!'));
    }
    if (g2) {
      g2.off('pointerup');
      g2.on('pointerup', () => console.log('g2 pointerup!'));
    }
  }

  private addRandomGraphic(): void {
    const g = new PIXI.Graphics();
    const colors = [0xff0000, 0x0000ff, 0xffff00, 0x00ff00];
    const color = colors[Math.floor(Math.random() * colors.length)]!;

    const kind = Math.floor(Math.random() * 3);
    if (kind === 0) {
      g.beginFill(color);
      g.drawEllipse(0, 0, 40 + Math.random() * 60, 20 + Math.random() * 40);
      g.endFill();
    } else if (kind === 1) {
      g.beginFill(color);
      g.drawRect(-30, -40, 60, 80);
      g.endFill();
    } else {
      g.lineStyle(6, color, 1);
      g.moveTo(0, 0);
      g.lineTo(80 + Math.random() * 70, 50 + Math.random() * 80);
    }

    g.position.set(50 + Math.random() * 300, 50 + Math.random() * 200);
    g.angle = Math.random() * 60 - 30;
    g.eventMode = 'static';
    g.cursor = 'pointer';
    g.name = `random-${Date.now()}`;
    this.activeScene.addChild(g);
  }

  /** Синхронное обновление обоих канвасов из одного PIXI.Container */
  private refreshCanvases(): void {
    this.pixiRenderer.showContainer(this.activeScene);
    this.skiaRenderer.render(this.activeScene);
  }

  // -------------------------------------------------------------------------
  // Pointer: Pixi ↔ Skia (требование ТЗ)
  // -------------------------------------------------------------------------

  /** Отключаем встроенный Pixi hit-test, чтобы не дублировать bridge */
  private disablePixiNativePointerDuplication(): void {
    const events = this.pixiRenderer.getApplication().renderer.events;
    events.features.click = false;
    events.features.move = false;
  }

  private onPointerHit(
    target: PIXI.DisplayObject,
    type: 'pointerdown' | 'pointerup',
    source: 'pixi' | 'skia',
  ): void {
    const name = target.name || target.constructor.name;
    this.flashTarget(target);
    this.setStatus(`${type} → ${name} (${source === 'pixi' ? 'Pixi' : 'Skia'})`);
  }

  private flashTarget(target: PIXI.DisplayObject): void {
    const el = target as PIXI.DisplayObject & { alpha: number };
    const prev = el.alpha;
    el.alpha = Math.min(1, prev + 0.25);
    setTimeout(() => {
      el.alpha = prev;
      this.refreshCanvases();
    }, 120);
  }

  // -------------------------------------------------------------------------
  // PDF: векторный экспорт (Skia MakePDFDocument + PixiToSkiaConverter)
  // -------------------------------------------------------------------------

  private async exportPdf(): Promise<void> {
    this.setStatus('Экспорт векторного PDF…');
    this.btnExport.disabled = true;

    try {
      const blob = await this.skiaRenderer.exportToPDF(this.activeScene);
      this.downloadBlob(blob, `pixi-skia-${TEST_SCENES[this.sceneIndex]!.id}.pdf`);
      this.setStatus('PDF скачан (векторная графика).');
    } catch (err) {
      console.error('[App] PDF export failed:', err);
      this.setStatus('Ошибка экспорта PDF.');
    } finally {
      this.btnExport.disabled = false;
    }
  }

  private downloadBlob(blob: Blob, filename: string): void {
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  destroy(): void {
    this.stopAutoScene();
    this.skiaRenderer.destroy();
    this.pixiRenderer.destroy();
  }
}
