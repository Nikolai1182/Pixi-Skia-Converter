import { SHAPES, type Circle, type Ellipse, type Polygon, type Rectangle, type RoundedRectangle } from '@pixi/math';
import type { GraphicsData } from '@pixi/graphics';
import * as PIXI from 'pixi.js-legacy';
import type { GraphicsCommand } from '../types/skiaconverter';

/** Точки POLY: до Pixi render/updateBatches лежат в shape.points, не в data.points */
export function getPolyPoints(data: GraphicsData): number[] {
  if (data.points.length >= 4) {
    return data.points;
  }
  const shapePts = (data.shape as Polygon | undefined)?.points;
  return shapePts && shapePts.length >= 4 ? shapePts : [];
}

/**
 * Читает накопленную геометрию PIXI.Graphics (GraphicsGeometry.graphicsData)
 * и переводит её в нормализованный список команд для Skia Path + Paint.
 */
export function extractGraphicsCommands(graphics: PIXI.Graphics): GraphicsCommand[] {
  const commands: GraphicsCommand[] = [];
  const geometry = graphics.geometry;

  if (!geometry?.graphicsData?.length) {
    return commands;
  }

  for (const data of geometry.graphicsData) {
    commands.push(...graphicsDataItemToCommands(data));
  }

  return commands;
}

/** Команды из одной записи GraphicsGeometry.graphicsData */
export function graphicsDataItemToCommands(data: GraphicsData): GraphicsCommand[] {
  const out: GraphicsCommand[] = [];
  const line = data.lineStyle;
  const fill = data.fillStyle;

  // --- Стили (аналог beginFill / lineStyle в Pixi) ---
  if (line?.visible && line.width > 0) {
    out.push({
      cmd: 'lineStyle',
      width: line.width,
      color: line.color,
      alpha: line.alpha,
    });
  }

  const hasFill = fill?.visible && (fill.alpha ?? 0) > 0;
  const hasStroke = line?.visible && (line.width ?? 0) > 0;

  if (hasFill) {
    out.push({
      cmd: 'beginFill',
      color: fill.color,
      alpha: fill.alpha,
    });
  }

  // --- Геометрия (shape типизируется по SHAPES) ---
  switch (data.type) {
    case SHAPES.RECT: {
      const shape = data.shape as Rectangle;
      out.push({
        cmd: 'drawRect',
        x: shape.x,
        y: shape.y,
        width: shape.width,
        height: shape.height,
      });
      break;
    }

    case SHAPES.ELIP: {
      const shape = data.shape as Ellipse;
      out.push({
        cmd: 'drawEllipse',
        x: shape.x,
        y: shape.y,
        radiusX: shape.width,
        radiusY: shape.height,
      });
      break;
    }

    case SHAPES.CIRC: {
      const shape = data.shape as Circle;
      out.push({
        cmd: 'drawCircle',
        x: shape.x,
        y: shape.y,
        radius: shape.radius,
      });
      break;
    }

    case SHAPES.RREC: {
      const shape = data.shape as RoundedRectangle;
      out.push({
        cmd: 'drawRoundedRect',
        x: shape.x,
        y: shape.y,
        width: shape.width,
        height: shape.height,
        radius: shape.radius,
      });
      break;
    }

    case SHAPES.POLY:
      appendPolyCommands(out, data, hasFill, hasStroke);
      break;
  }

  if (hasFill) {
    out.push({ cmd: 'endFill' });
  }

  return out;
}

/**
 * POLY в Pixi — и заливки (drawPolygon), и ломаные линии (moveTo/lineTo).
 */
function appendPolyCommands(
  out: GraphicsCommand[],
  data: GraphicsData,
  hasFill: boolean,
  hasStroke: boolean,
): void {
  const pts = getPolyPoints(data);
  if (pts.length < 4) return;

  // Один отрезок moveTo→lineTo (4 числа): всегда stroke, даже если fillStyle.visible
  const isSingleSegment = pts.length === 4;

  if (hasStroke && (!hasFill || isSingleSegment)) {
    out.push({ cmd: 'moveTo', x: pts[0]!, y: pts[1]! });
    for (let i = 2; i < pts.length; i += 2) {
      out.push({ cmd: 'lineTo', x: pts[i]!, y: pts[i + 1]! });
    }
    if (!hasFill || isSingleSegment) return;
  }

  if (hasFill) {
    out.push({ cmd: 'drawPolygon', points: pts });
  }
}
