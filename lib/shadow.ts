// A soft dark silhouette drawn behind the particles, so the city windows don't
// show through the figure and the glow reads clearly.
import { W, H } from "./city";
import type { ParticleData } from "./particles";

const Q = 4; // quarter resolution

export function makeShadow(data: ParticleData): HTMLCanvasElement {
  const a = document.createElement("canvas");
  a.width = W / Q;
  a.height = H / Q;
  const ctx = a.getContext("2d")!;
  ctx.fillStyle = "#000";
  for (let i = 0; i < data.count; i++) {
    if (data.kinds[i] > 0.5) continue;
    const x = data.positions[i * 3] / Q;
    const y = (H - data.positions[i * 3 + 1]) / Q;
    const r = Math.max(1.5, data.sizes[i] / Q);
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  const b = document.createElement("canvas");
  b.width = a.width;
  b.height = a.height;
  const bctx = b.getContext("2d")!;
  // ctx.filter is missing on older Safari; the dots alone still work there
  bctx.filter = "blur(5px)";
  bctx.drawImage(a, 0, 0);
  bctx.filter = "none";
  return b;
}
