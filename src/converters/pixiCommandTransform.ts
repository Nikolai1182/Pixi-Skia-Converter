import { Matrix, Point } from '@pixi/math';
import type { GraphicsCommand } from '../types/skiaconverter';

const TMP = new Point();

function applyXY(matrix: Matrix, x: number, y: number): { x: number; y: number } {
  matrix.apply({ x, y }, TMP);
  return { x: TMP.x, y: TMP.y };
}

/** Собирает world × dataMatrix так же, как Pixi при отрисовке */
export function buildDeviceMatrix(
  world: Matrix,
  dataMatrix: Matrix | null | undefined,
): Matrix {
  const device = new Matrix();
  device.copyFrom(world);
  if (dataMatrix) {
    device.prepend(dataMatrix);
  }
  return device;
}

/**
 * Переводит координаты команд в экранное пространство через PIXI.Matrix.apply
 * (без canvas.concat / Path.transform — 1:1 с Pixi).
 */
export function transformGraphicsCommands(
  commands: GraphicsCommand[],
  matrix: Matrix,
): GraphicsCommand[] {
  const out: GraphicsCommand[] = [];

  for (const cmd of commands) {
    switch (cmd.cmd) {
      case 'beginFill':
      case 'endFill':
      case 'lineStyle':
      case 'clear':
      case 'drawShape':
        out.push(cmd);
        break;

      case 'moveTo': {
        const p = applyXY(matrix, cmd.x, cmd.y);
        out.push({ cmd: 'moveTo', x: p.x, y: p.y });
        break;
      }

      case 'lineTo': {
        const p = applyXY(matrix, cmd.x, cmd.y);
        out.push({ cmd: 'lineTo', x: p.x, y: p.y });
        break;
      }

      case 'drawRect': {
        const pts = rectToPoints(cmd.x, cmd.y, cmd.width, cmd.height).flatMap(([x, y]) => {
          const p = applyXY(matrix, x, y);
          return [p.x, p.y];
        });
        out.push({ cmd: 'drawPolygon', points: pts });
        break;
      }

      case 'drawRoundedRect': {
        const pts = rectToPoints(cmd.x, cmd.y, cmd.width, cmd.height).flatMap(([x, y]) => {
          const p = applyXY(matrix, x, y);
          return [p.x, p.y];
        });
        out.push({ cmd: 'drawPolygon', points: pts });
        break;
      }

      case 'drawEllipse':
        out.push(curveToPolygon(cmd.x, cmd.y, cmd.radiusX, cmd.radiusY, matrix));
        break;

      case 'drawCircle':
        out.push(curveToPolygon(cmd.x, cmd.y, cmd.radius, cmd.radius, matrix));
        break;

      case 'drawPolygon': {
        const pts: number[] = [];
        for (let i = 0; i < cmd.points.length; i += 2) {
          const p = applyXY(matrix, cmd.points[i]!, cmd.points[i + 1]!);
          pts.push(p.x, p.y);
        }
        out.push({ cmd: 'drawPolygon', points: pts });
        break;
      }
    }
  }

  return out;
}

function rectToPoints(x: number, y: number, w: number, h: number): [number, number][] {
  return [
    [x, y],
    [x + w, y],
    [x + w, y + h],
    [x, y + h],
  ];
}

function curveToPolygon(
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  matrix: Matrix,
  segments = 48,
): GraphicsCommand {
  const pts: number[] = [];
  for (let i = 0; i < segments; i++) {
    const t = (i / segments) * Math.PI * 2;
    const p = applyXY(matrix, cx + Math.cos(t) * rx, cy + Math.sin(t) * ry);
    pts.push(p.x, p.y);
  }
  return { cmd: 'drawPolygon', points: pts };
}
