// Draws a dark night-city skyline (sky, stars, moon, three layers of buildings
// with lit windows) onto a canvas. Everything is procedural, from a seed.

export const W = 1080;
export const H = 1920;

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Layer = {
  minH: number;
  maxH: number;
  minW: number;
  maxW: number;
  body: string;
  edge: string;
  litChance: number;
  windowAlpha: number;
  win: number; // window size
  gap: number;
};

const WARM = ["255,206,120", "255,184,92", "255,225,170"];
const COOL = ["160,210,255", "190,225,255", "120,190,255"];

function drawLayer(ctx: CanvasRenderingContext2D, rnd: () => number, L: Layer, sideBias: boolean) {
  let x = -40;
  while (x < W + 40) {
    const bw = L.minW + rnd() * (L.maxW - L.minW);
    // taller towers near the edges for the near layer, so the middle stays open for the person
    let hMul = 1;
    if (sideBias) {
      const cx = (x + bw / 2) / W;
      const fromCenter = Math.abs(cx - 0.5) * 2; // 0 center, 1 edge
      hMul = 0.55 + fromCenter * 0.75;
    }
    const bh = (L.minH + rnd() * (L.maxH - L.minH)) * hMul;
    const top = H - bh;

    // body
    ctx.fillStyle = L.body;
    ctx.fillRect(x, top, bw, bh);

    // roof detail
    const roof = rnd();
    if (roof < 0.25) {
      const sw = bw * (0.35 + rnd() * 0.3);
      const sh = 20 + rnd() * 50;
      ctx.fillRect(x + (bw - sw) / 2, top - sh, sw, sh);
    } else if (roof < 0.45) {
      const ax = x + bw * (0.3 + rnd() * 0.4);
      const ah = 40 + rnd() * 120;
      ctx.fillRect(ax - 2, top - ah, 4, ah);
      // red aviation light
      const g = ctx.createRadialGradient(ax, top - ah, 0, ax, top - ah, 14);
      g.addColorStop(0, "rgba(255,60,60,0.95)");
      g.addColorStop(1, "rgba(255,60,60,0)");
      ctx.fillStyle = g;
      ctx.fillRect(ax - 14, top - ah - 14, 28, 28);
      ctx.fillStyle = L.body;
    }

    // faint edge light on one side
    ctx.fillStyle = L.edge;
    ctx.fillRect(x + bw - 2, top, 2, bh);

    // windows
    const cols = Math.max(1, Math.floor((bw - L.gap) / (L.win + L.gap)));
    const rows = Math.floor((bh - L.gap) / (L.win * 1.4 + L.gap));
    const offX = (bw - cols * (L.win + L.gap) + L.gap) / 2;
    const palette = rnd() < 0.65 ? WARM : COOL;
    const buildingLit = L.litChance * (0.4 + rnd() * 1.2);
    for (let r = 0; r < rows; r++) {
      const rowLit = rnd() < 0.12 ? 0.85 : buildingLit;
      for (let c = 0; c < cols; c++) {
        if (rnd() > rowLit) continue;
        const col = palette[Math.floor(rnd() * palette.length)];
        const a = L.windowAlpha * (0.45 + rnd() * 0.55);
        ctx.fillStyle = `rgba(${col},${a})`;
        const wx = x + offX + c * (L.win + L.gap);
        const wy = top + L.gap + r * (L.win * 1.4 + L.gap);
        ctx.fillRect(wx, wy, L.win, L.win * 1.4);
      }
    }
    x += bw + (rnd() < 0.3 ? rnd() * 18 : 0);
  }
}

export const BRAND = "faizmulla";

function drawBrand(ctx: CanvasRenderingContext2D) {
  ctx.save();
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = "700 40px ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif";
  const c = ctx as CanvasRenderingContext2D & { letterSpacing?: string };
  if ("letterSpacing" in c) c.letterSpacing = "14px";
  ctx.shadowColor = "rgba(255,190,120,0.65)";
  ctx.shadowBlur = 22;
  ctx.fillStyle = "rgba(255,226,190,0.92)";
  ctx.fillText(BRAND.toUpperCase(), W / 2 + 7, 92);
  ctx.shadowBlur = 0;
  // thin glowing line under the name
  const g = ctx.createLinearGradient(W / 2 - 150, 0, W / 2 + 150, 0);
  g.addColorStop(0, "rgba(255,200,150,0)");
  g.addColorStop(0.5, "rgba(255,200,150,0.7)");
  g.addColorStop(1, "rgba(255,200,150,0)");
  ctx.fillStyle = g;
  ctx.fillRect(W / 2 - 150, 128, 300, 2);
  ctx.restore();
}

export function drawCity(canvas: HTMLCanvasElement, seed: number) {
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;
  const rnd = mulberry32(seed);

  // sky
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, "#010208");
  sky.addColorStop(0.45, "#050a1c");
  sky.addColorStop(0.72, "#0d1030");
  sky.addColorStop(1, "#1c1236");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);

  // stars
  for (let i = 0; i < 260; i++) {
    const sx = rnd() * W;
    const sy = rnd() * H * 0.6;
    const r = rnd() < 0.92 ? 0.6 + rnd() * 0.9 : 1.6 + rnd();
    ctx.fillStyle = `rgba(230,235,255,${0.25 + rnd() * 0.6})`;
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // moon
  const mx = W * (0.68 + rnd() * 0.18);
  const my = H * (0.08 + rnd() * 0.08);
  const halo = ctx.createRadialGradient(mx, my, 0, mx, my, 260);
  halo.addColorStop(0, "rgba(200,215,255,0.22)");
  halo.addColorStop(1, "rgba(200,215,255,0)");
  ctx.fillStyle = halo;
  ctx.fillRect(mx - 260, my - 260, 520, 520);
  ctx.fillStyle = "rgba(235,240,255,0.92)";
  ctx.beginPath();
  ctx.arc(mx, my, 46, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "rgba(5,10,28,0.9)";
  ctx.beginPath();
  ctx.arc(mx + 18, my - 10, 42, 0, Math.PI * 2);
  ctx.fill();

  // city glow on the horizon
  const glow = ctx.createRadialGradient(W / 2, H * 1.02, 0, W / 2, H * 1.02, H * 0.6);
  glow.addColorStop(0, "rgba(255,140,80,0.32)");
  glow.addColorStop(0.4, "rgba(170,70,140,0.14)");
  glow.addColorStop(1, "rgba(60,40,120,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  // far layer
  drawLayer(ctx, rnd, {
    minH: 520, maxH: 900, minW: 60, maxW: 140,
    body: "#0e1230", edge: "rgba(120,140,220,0.08)",
    litChance: 0.18, windowAlpha: 0.35, win: 5, gap: 6,
  }, false);
  // haze over far layer
  const haze = ctx.createLinearGradient(0, H * 0.5, 0, H);
  haze.addColorStop(0, "rgba(40,30,80,0)");
  haze.addColorStop(1, "rgba(60,30,90,0.35)");
  ctx.fillStyle = haze;
  ctx.fillRect(0, 0, W, H);

  // mid layer
  drawLayer(ctx, rnd, {
    minH: 420, maxH: 820, minW: 90, maxW: 190,
    body: "#080a1d", edge: "rgba(140,160,255,0.10)",
    litChance: 0.22, windowAlpha: 0.6, win: 7, gap: 8,
  }, false);

  // near layer: tall towers framing the person
  drawLayer(ctx, rnd, {
    minH: 700, maxH: 1450, minW: 130, maxW: 260,
    body: "#03040c", edge: "rgba(160,180,255,0.12)",
    litChance: 0.2, windowAlpha: 0.85, win: 10, gap: 11,
  }, true);

  // ground fog
  const fog = ctx.createLinearGradient(0, H * 0.82, 0, H);
  fog.addColorStop(0, "rgba(10,8,25,0)");
  fog.addColorStop(1, "rgba(8,6,20,0.75)");
  ctx.fillStyle = fog;
  ctx.fillRect(0, 0, W, H);

  // vignette
  const vig = ctx.createRadialGradient(W / 2, H * 0.55, H * 0.3, W / 2, H * 0.55, H * 0.85);
  vig.addColorStop(0, "rgba(0,0,0,0)");
  vig.addColorStop(1, "rgba(0,0,0,0.55)");
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, W, H);

  drawBrand(ctx);
}
