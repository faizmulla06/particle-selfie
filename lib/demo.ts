// A drawn head-and-shoulders figure, used as the live demo on the start screen.
import type { Mask } from "./segment";

export function makeDemo(): { photo: HTMLCanvasElement; mask: Mask } {
  const w = 480;
  const h = 640;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, w, h);

  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, "#ffe3b8");
  grad.addColorStop(0.5, "#ffb37a");
  grad.addColorStop(1, "#c77dff");
  ctx.fillStyle = grad;

  // shoulders
  ctx.beginPath();
  ctx.moveTo(30, h);
  ctx.bezierCurveTo(40, 470, 120, 440, 190, 430);
  ctx.lineTo(290, 430);
  ctx.bezierCurveTo(360, 440, 440, 470, 450, h);
  ctx.closePath();
  ctx.fill();
  // neck
  ctx.fillRect(195, 330, 90, 120);
  // head
  ctx.beginPath();
  ctx.ellipse(240, 250, 105, 135, 0, 0, Math.PI * 2);
  ctx.fill();
  // hair
  ctx.fillStyle = "#6a4cff";
  ctx.beginPath();
  ctx.ellipse(240, 175, 115, 80, 0, Math.PI, Math.PI * 2);
  ctx.fill();
  // face shading for depth
  const shade = ctx.createRadialGradient(200, 230, 10, 240, 260, 150);
  shade.addColorStop(0, "rgba(255,255,255,0.35)");
  shade.addColorStop(1, "rgba(0,0,0,0.35)");
  ctx.fillStyle = shade;
  ctx.beginPath();
  ctx.ellipse(240, 250, 105, 135, 0, 0, Math.PI * 2);
  ctx.fill();

  const px = ctx.getImageData(0, 0, w, h).data;
  const data = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const o = i * 4;
    data[i] = px[o] + px[o + 1] + px[o + 2] > 30 ? 1 : 0;
  }
  return { photo: c, mask: { data, width: w, height: h } };
}
