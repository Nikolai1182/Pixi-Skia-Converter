import * as PIXI from 'pixi.js-legacy';

/**
 * Тестовая сцена из задания: вложенные контейнеры, Graphics, трансформации, события.
 */
export function createTestScene(): PIXI.Container {
  const mainContainer = new PIXI.Container();
  const subContainer = new PIXI.Container();

  const g1 = new PIXI.Graphics();
  const g2 = new PIXI.Graphics();
  const g3 = new PIXI.Graphics();
  const g4 = new PIXI.Graphics();

  // g1 — красный эллипс
  g1.beginFill(0xff0000);
  g1.drawEllipse(0, 0, 200, 100);
  g1.endFill();
  g1.position.set(200, 100);
  g1.angle = 30;
  g1.name = 'g1';
  g1.eventMode = 'static';
  g1.cursor = 'pointer';

  // g2 — синий прямоугольник
  g2.beginFill(0x0000ff);
  g2.drawRect(-50, -75, 100, 150);
  g2.endFill();
  g2.position.set(120, 60);
  g2.angle = 15;
  g2.scale.set(1.5, 1.7);
  g2.name = 'g2';
  g2.eventMode = 'static';
  g2.cursor = 'pointer';

  // g3 — белая линия (в subContainer)
  g3.lineStyle(10, 0xffffff, 1);
  g3.moveTo(0, 0);
  g3.lineTo(150, 100);
  g3.angle = -20;

  // g4 — жёлтая линия (в subContainer)
  g4.lineStyle(10, 0xffff00, 1);
  g4.moveTo(0, 70);
  g4.lineTo(150, -30);
  g4.angle = 20;

  subContainer.position.set(75, 50);
  subContainer.addChild(g3, g4);

  mainContainer.addChild(subContainer, g1, g2);

  return mainContainer;
}
