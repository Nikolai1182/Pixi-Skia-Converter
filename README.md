# Pixi → Skia Converter

Тестовое задание: TypeScript-приложение с двойным рендером `PIXI.Container` (Pixi.js + Skia/CanvasKit), конвертацией и **векторным** экспортом в PDF через Skia.

## Быстрый старт

```bash
npm install
npm run dev      # http://localhost:5173
npm run build
npm run preview  # проверка production-сборки
```

Требования: **Node.js 18+**, браузер с поддержкой **WebAssembly**.

## Стек

| Технология | Версия | Назначение |
|------------|--------|------------|
| TypeScript | 5.x | Язык проекта |
| Vite | 5.x | Сборка и dev-сервер |
| pixi.js-legacy | **7.2.4** | Левый канвас (`forceCanvas: true`) |
| @rollerbird/canvaskit-wasm-pdf | 0.1.3 | Skia WASM + PDF backend (`MakePDFDocument`) |

## Структура проекта

```
src/
├── main.ts                      # Точка входа
├── config.ts                    # Размеры канвасов (480×360), таймеры
├── core/
│   ├── createTestScene.ts       # Сцена ТЗ: g1–g4, subContainer
│   └── testScenes.ts            # ТЗ, Фигуры, Линии
├── converters/
│   ├── PixiToSkiaConverter.ts   # Обход Container → Skia Path + Paint
│   ├── pixiGraphicsParser.ts    # graphicsData → команды
│   ├── pixiCommandTransform.ts  # Matrix.apply → экранные координаты
│   └── pixiTransform.ts           # Матрицы Pixi ↔ CanvasKit (Sprite, отладка)
├── renderers/
│   ├── PixiRenderer.ts          # PIXI.Application (forceCanvas)
│   ├── SkiaRenderer.ts          # CanvasKit surface + exportToPDF
│   └── SkiaHitTester.ts         # Hit-test для синхронизации pointer
├── ui/
│   ├── App.ts                   # Кнопки, сцены, PDF, события
│   ├── PointerEventBridge.ts
│   └── styles.css
├── types/
│   ├── skiaconverter.ts
│   └── scene.ts
└── utils/
    ├── canvasKitLoader.ts       # Загрузка WASM (статический import)
    ├── canvasKitPdfPatch.ts     # Патч _MakePDFDocument (_rootTag)
    └── skiaPdfExport.ts         # Векторный PDF (тот же конвертер)
```

## Как работает приложение

1. **`main.ts`** → `App.start()`: Pixi + Skia + UI.
2. **`PixiRenderer`**: `PIXI.Application({ forceCanvas: true })`, сцена на левом канвасе.
3. **`SkiaRenderer`**: CanvasKit WASM, surface на правом `<canvas>`.
4. **`PixiToSkiaConverter.convert()`**:
   - `finishPoly()` для незавершённых линий в `Graphics`;
   - `updateTransform()` от родителя на stage;
   - **Graphics**: `graphicsData` → команды → `PIXI.Matrix.apply` (world × dataMatrix) → `drawPath`;
   - **Sprite**: `worldTransform` + `drawImageRect`;
   - контейнеры только группируют детей (без двойной матрицы на `Graphics ⊂ Container`).
5. **`PointerEventBridge`**: один hit-test, события на обоих канвасах.
6. **«Экспорт в PDF»**: `MakePDFDocument` → `beginPage` → **тот же конвертер** на PDF-canvas (не снимок bitmap).

## UI

| Элемент | Действие |
|---------|----------|
| **Сгенерировать случайную линию/фигуру** | Добавляет `PIXI.Graphics` в текущую сцену |
| **Экспорт в PDF** | Скачивает векторный `.pdf` (Skia Document) |
| **ТЗ (g1–g4)** | Сцена из задания |
| **Фигуры** / **Линии** | Дополнительные тестовые сцены |
| **Следующая сцена →** | Циклическое переключение |
| **Авто (5 сек)** | Авто-смена сцен |

Координаты сцены ТЗ задают фигуры в **верхней части** канваса (480×360): g1 около (200, 100), g2 около (120, 60), линии в `subContainer` (75, 50). Нижняя и правая области пустые — это раскладка примера, не ошибка конвертера.

## Соответствие критериям ТЗ

| Критерий | Реализация |
|----------|------------|
| Обёртка Skia | `SkiaRenderer` + `PixiToSkiaConverter` (CanvasKit) |
| Рендер `PIXI.Container` | Рекурсивный обход; Graphics + Sprite |
| Трансформации | position, angle, scale; `worldTransform` + `Matrix.apply` |
| `PIXI.Graphics` | rect, ellipse, circle, polygon, lineStyle, beginFill |
| `PIXI.Sprite` | PNG через `MakeImageFromEncoded` / кэш (в PDF — растровое вложение) |
| pointerDown / pointerUp | `PointerEventBridge`; g1/g2 → `console.log` |
| **PDF (вектор)** | `MakePDFDocument` → `drawPath` / Path+Paint, не `toDataURL` канваса |
| pixi.js 7.2.4-legacy | `package.json` |
| forceCanvas: true | `PixiRenderer` |
| UI для тестирования | Два канваса, кнопки, сцены |

### PDF: вектор, не растровая копия

- Используется **Skia PDF backend** (`@rollerbird/canvaskit-wasm-pdf`).
- Фигуры из `PIXI.Graphics` экспортируются как **векторные path** (fill/stroke), с теми же трансформациями, что и на превью.
- Это **не** экспорт скриншота правого канваса и **не** одна JPEG на всю страницу.
- `PIXI.Sprite` с растровой текстурой в PDF даёт **встроенное изображение** (ожидаемо для PNG).

Проверка: открыть PDF, увеличить масштаб — контуры остаются чёткими; в сценах ТЗ/Фигуры/Линии только Graphics.

## Ограничения / не в scope

| Пункт | Статус |
|-------|--------|
| `drawShape` (произвольные фигуры) | Заглушка, команда пропускается |
| Полный паритет WebGL-фильтров Pixi | Не реализован |
| Демо PNG-sprite в тестовых сценах | Есть `public/images/room.svg`, отдельная сцена не подключена |

## Проверка вручную

1. `npm run dev` → http://localhost:5173  
2. Сцены **ТЗ**, **Фигуры**, **Линии** — левый (Pixi) и правый (Skia) совпадают.  
3. Клик **g1** → `g1 pointerdown!`; отпускание на **g2** → `g2 pointerup!`.  
4. **Экспорт в PDF** — масштабирование без пикселизации (вектор).  

## Деплой

```bash
npm run build
# Содержимое dist/ — на static-хостинг (GitHub Pages, Vercel, Netlify…)
```

## Лицензия

Учебный / тестовый проект.
