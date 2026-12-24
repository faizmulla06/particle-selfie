// Fallback renderer for phones/browsers without WebGL. Same look as the shader
// in scene.ts, computed on the CPU and drawn at half resolution.
import { W, H, drawCity } from "./city";
import type { ParticleData } from "./particles";
import type { ColorMode, SceneLike } from "./scene";
import { makeShadow } from "./shadow";

const TINTS: Record<Exclude<ColorMode, "photo">, [number, number, number]> = {
  gold: [1.0, 0.78, 0.42],
  ice: [0.55, 0.85, 1.0],
  neon: [1.0, 0.45, 0.85],
  white: [1.0, 1.0, 1.0],
};

const fract = (x: number) => x - Math.floor(x);
const hash = (n: number) => fract(Math.sin(n) * 43758.5453123);
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const smoothstep = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

const S = 2; // downscale factor
const LW = W / S;
const LH = H / S;

export class Canvas2DScene implements SceneLike {
  ctx: CanvasRenderingContext2D;
  bgCanvas = document.createElement("canvas");
  layer = document.createElement("canvas");
  lctx: CanvasRenderingContext2D;
  img: ImageData;
  acc = new Float32Array(LW * LH * 3);
  data: ParticleData | null = null;
  shadow: HTMLCanvasElement | null = null;
  raf = 0;
  start = performance.now();
  introStart = performance.now();
  introDuration = 2400;
  dissolveOverride: number | null = null;
  dissolve = 0.3;
  onFrame: ((t: number) => void) | null = null;
  mono = 0;
  tint: [number, number, number] = [1, 1, 1];
  pointer = { x: -9999, y: -9999, on: false };
  repelStrength = 140;
  repelRadius = 190;

  constructor(public canvas: HTMLCanvasElement) {
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("no 2d context");
    this.ctx = ctx;
    drawCity(this.bgCanvas, 7);
    this.layer.width = LW;
    this.layer.height = LH;
    this.lctx = this.layer.getContext("2d")!;
    this.img = this.lctx.createImageData(LW, LH);
    this.loop = this.loop.bind(this);
    this.raf = requestAnimationFrame(this.loop);
  }

  setCity(seed: number) {
    drawCity(this.bgCanvas, seed);
  }
  setParticles(data: ParticleData) {
    this.data = data;
    this.shadow = makeShadow(data);
    this.replayIntro();
  }
  replayIntro() {
    this.introStart = performance.now();
  }
  setColorMode(mode: ColorMode) {
    if (mode === "photo") this.mono = 0;
    else {
      this.mono = 1;
      this.tint = TINTS[mode];
    }
  }
  setPointer(x: number, y: number, on: boolean) {
    this.pointer = { x, y, on };
  }
  setScatter(amount: number, size: number) {
    this.repelStrength = amount * 320;
    this.repelRadius = 80 + size * 340;
  }

  draw(now: number) {
    const ctx = this.ctx;
    ctx.globalCompositeOperation = "source-over";
    ctx.drawImage(this.bgCanvas, 0, 0);
    const d = this.data;
    if (!d) return;
    const t = (now - this.start) / 1000;
    const intro = Math.min(1, (now - this.introStart) / this.introDuration);
    const dis = this.dissolveOverride ?? this.dissolve;
    if (this.shadow) {
      ctx.globalAlpha = 0.75 * intro * (1 - Math.min(1, dis) * 0.75);
      ctx.drawImage(this.shadow, 0, 0, W, H);
      ctx.globalAlpha = 1;
    }
    const acc = this.acc;
    acc.fill(0);
    const [bx0, by0, bx1, by1] = d.bounds;
    const bwid = Math.max(1, bx1 - bx0);
    const bhei = Math.max(1, by1 - by0);
    const wl = Math.hypot(1, 0.45);
    const wx = 1 / wl, wy = 0.45 / wl;
    const P = this.pointer;
    const { mono, tint } = this;

    for (let i = 0; i < d.count; i++) {
      const hx = d.positions[i * 3];
      const hy = d.positions[i * 3 + 1];
      const seed = d.seeds[i];
      let r = d.colors[i * 3], g = d.colors[i * 3 + 1], b = d.colors[i * 3 + 2];
      let x = hx, y = hy, alpha = 1, sizeMul = 1;
      if (d.kinds[i] < 0.5) {
        const delay = hash(seed * 7.13) * 0.45;
        const tt = clamp01((intro - delay) / 0.55);
        const e = 1 - Math.pow(1 - tt, 3);
        const sx = (hash(seed * 3.31) - 0.5) * 1800;
        const sy = (hash(seed * 5.77) - 0.5) * 2600 + 250;
        x = hx + sx * (1 - e);
        y = hy + sy * (1 - e);
        alpha *= tt;
        x += Math.sin(t * 1.3 + seed * 20) * 1.3;
        y += Math.cos(t * 1.1 + seed * 17) * 1.3;
        const nx = (hx - bx0) / bwid;
        const ny = (hy - by0) / bhei;
        const field = 1 - (nx * 0.72 + ny * 0.28) + (hash(seed * 11.31) - 0.5) * 0.34;
        const p = smoothstep(0, 0.25, dis * 1.6 - 0.2 - field);
        if (p > 0) {
          const speed = 0.55 + hash(seed * 13.1);
          const phase = fract(t * 0.075 * speed + hash(seed * 2.17));
          const sw = t * 0.9 + seed * 30;
          const swx = Math.sin(sw + hy * 0.012), swy = Math.cos(sw * 1.3 + hx * 0.012);
          const dist = p * (120 + phase * 820 * speed);
          const swa = (20 + phase * 90) * p;
          x += wx * dist + swx * swa;
          y += wy * dist + swy * swa;
          const fade = smoothstep(0, 0.08, phase) * (1 - smoothstep(0.55, 1, phase));
          alpha *= 1 + (fade - 1) * p;
          sizeMul *= 1 - 0.35 * p;
          const k = p * 0.45;
          r += (1 - r) * k; g += (0.86 - g) * k; b += (0.62 - b) * k;
        }
        alpha *= 0.78 + 0.22 * Math.sin(t * 2.6 + seed * 53);
      } else {
        const sp = 12 + hash(seed * 4.1) * 30;
        y = ((((hy + t * sp) % (H + 40)) + (H + 40)) % (H + 40)) - 20;
        x = hx + Math.sin(t * 0.4 + seed * 12) * 30;
        alpha = (0.25 + 0.3 * Math.sin(t * 1.7 + seed * 40)) * smoothstep(0, 1, intro);
      }
      if (P.on && this.repelStrength > 0) {
        const dx = x - P.x, dy = y - P.y;
        const dist = Math.hypot(dx, dy);
        const R = this.repelRadius;
        if (dist < R) {
          const k = (R - dist) / R;
          const m = (k * k * this.repelStrength) / Math.max(dist, 0.001);
          x += dx * m;
          y += dy * m;
        }
      }
      if (alpha <= 0.01) continue;
      if (mono > 0) {
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        const f = 0.3 + lum * 1.15;
        r = tint[0] * f; g = tint[1] * f; b = tint[2] * f;
      }
      // rasterize a soft dot into the half-res buffer
      const size = (d.sizes[i] * sizeMul) / S;
      const cx = x / S;
      const cy = (H - y) / S;
      const rad = size / 2;
      const x0 = Math.max(0, Math.floor(cx - rad)), x1 = Math.min(LW - 1, Math.ceil(cx + rad));
      const y0 = Math.max(0, Math.floor(cy - rad)), y1 = Math.min(LH - 1, Math.ceil(cy + rad));
      if (x0 > x1 || y0 > y1) continue;
      const a = alpha * 0.95;
      // keep total energy close to the GPU version when dots are only a few pixels wide
      const norm = size < 2 ? (size * size) / 4 : 1;
      for (let py = y0; py <= y1; py++) {
        for (let px = x0; px <= x1; px++) {
          const ddx = (px + 0.5 - cx) / Math.max(size, 1), ddy = (py + 0.5 - cy) / Math.max(size, 1);
          const dd = Math.sqrt(ddx * ddx + ddy * ddy);
          if (dd > 0.5) continue;
          const w = (Math.exp(-dd * dd * 30) + smoothstep(0.5, 0, dd) * 0.3) * a * norm;
          const o = (py * LW + px) * 3;
          acc[o] += r * w; acc[o + 1] += g * w; acc[o + 2] += b * w;
        }
      }
    }
    const px = this.img.data;
    for (let i = 0, j = 0; i < acc.length; i += 3, j += 4) {
      px[j] = acc[i] * 255;
      px[j + 1] = acc[i + 1] * 255;
      px[j + 2] = acc[i + 2] * 255;
      px[j + 3] = 255;
    }
    this.lctx.putImageData(this.img, 0, 0);
    ctx.globalCompositeOperation = "lighter";
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(this.layer, 0, 0, W, H);
    ctx.globalCompositeOperation = "source-over";
  }

  loop(now: number) {
    this.raf = requestAnimationFrame(this.loop);
    this.onFrame?.(now);
    this.draw(now);
  }

  toBlob(type = "image/jpeg", quality = 0.95): Promise<Blob | null> {
    this.draw(performance.now());
    return new Promise((res) => this.canvas.toBlob(res, type, quality));
  }

  dispose() {
    cancelAnimationFrame(this.raf);
  }
}
