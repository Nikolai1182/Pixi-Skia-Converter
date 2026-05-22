/**
 * @file main.ts — точка входа тестового задания Pixi → Skia
 *
 * Порядок инициализации:
 * 1. DOM (кнопки, два канваса из index.html)
 * 2. Pixi.Application с forceCanvas: true (см. PixiRenderer)
 * 3. SkiaRenderer + загрузка CanvasKit WASM
 * 4. PixiToSkiaConverter (внутри SkiaRenderer.render)
 * 5. PointerEventBridge — синхронизация pointerDown/Up между канвасами
 * 6. Тестовая сцена из задания (createTestScene) + переключение сцен
 */

import { APP_CONFIG } from './config';
import { App } from './ui/App';

// ---------------------------------------------------------------------------
// Bootstrap
// ---------------------------------------------------------------------------

/**
 * Запуск приложения: создаёт App, инициализирует Pixi + Skia, вешает обработчики UI.
 */
async function bootstrap(): Promise<void> {
  const root = document.getElementById('app');
  if (!root) {
    throw new Error('Корневой элемент #app не найден. Проверьте index.html.');
  }

  const statusEl = document.getElementById('status');
  if (statusEl) {
    statusEl.textContent = 'Инициализация Pixi и Skia…';
  }

  // App инкапсулирует:
  // - PixiRenderer → PIXI.Application({ forceCanvas: true })
  // - SkiaRenderer → CanvasKit (WASM) + PixiToSkiaConverter
  // - кнопки: генерация фигур, экспорт PDF, смена сцен
  const application = new App(root, APP_CONFIG);

  await application.start();

  if (statusEl && !statusEl.textContent?.startsWith('Ошибка')) {
    // финальный статус выставляет App.start()
  }

  // Освобождение ресурсов при закрытии вкладки (WASM / CanvasKit)
  window.addEventListener('beforeunload', () => {
    application.destroy();
  });
}

// ---------------------------------------------------------------------------
// Entry
// ---------------------------------------------------------------------------

bootstrap().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error('[main] Failed to start application:', error);

  const status = document.getElementById('status');
  if (status) {
    status.textContent = `Ошибка запуска: ${message}`;
  }
});
