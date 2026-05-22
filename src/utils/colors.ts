/** Pack RGB into 0xRRGGBB (Skia / scene format) */
export function rgb(r: number, g: number, b: number): number {
  return ((r & 0xff) << 16) | ((g & 0xff) << 8) | (b & 0xff);
}

/** Random vivid color */
export function randomColor(): number {
  const palette = [
    rgb(46, 125, 50),
    rgb(255, 152, 0),
    rgb(25, 118, 210),
    rgb(198, 40, 40),
    rgb(123, 31, 162),
    rgb(0, 0, 0),
  ];
  return palette[Math.floor(Math.random() * palette.length)]!;
}
