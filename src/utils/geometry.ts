export function degToRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

export function randomInRange(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

export function uid(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}
