// Turns a photo + person mask into particle data placed on the 1080x1920 frame.
import type { Mask } from "./segment";
import { W, H } from "./city";

export type ParticleData = {
  positions: Float32Array; // xyz, z unused
  colors: Float32Array; // rgb 0..1
  sizes: Float32Array; // px
  seeds: Float32Array;
  kinds: Float32Array; // 0 person, 1 floating dust
  count: number;
  bounds: [number, number, number, number]; // minX, minY, maxX, maxY (world)
  foundPerson: boolean;
};

export const DENSITY = { low: 9000, medium: 18000, high: 30000 } as const;
export type Density = keyof typeof DENSITY;

const DUST = 420;

function sampleMask(mask: Mask, u: number, v: number) {
  const x = Math.min(mask.width - 1, Math.max(0, Math.floor(u * mask.width)));
  const y = Math.min(mask.height - 1, Math.max(0, Math.floor(v * mask.height)));
  return mask.data[y * mask.width + x];
}

export function buildParticles(
  photo: HTMLCanvasElement,
  rawMask: Mask,
  density: Density,
  seed = 1,
): ParticleData {
  const pw = photo.width;
  const ph = photo.height;
  const img = photo.getContext("2d")!.getImageData(0, 0, pw, ph).data;

  let rnd = seed * 9301 + 49297;
  const rand = () => {
    rnd = (rnd * 9301 + 49297) % 233280;
    return rnd / 233280;
  };

  // person bounding box and area, in photo pixels
  let mask = rawMask;
  let minX = pw, minY = ph, maxX = -1, maxY = -1, area = 0;
  const scan = (m: Mask) => {
    minX = pw; minY = ph; maxX = -1; maxY = -1; area = 0;
    for (let y = 0; y < ph; y += 2) {
      for (let x = 0; x < pw; x += 2) {
        if (sampleMask(m, x / pw, y / ph) > 0.5) {
          area += 4;
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
  };
  scan(mask);
  let foundPerson = area > pw * ph * 0.02;
  if (!foundPerson) {
    // no person found: use a soft oval in the middle of the photo
    const data = new Float32Array(pw * ph);
    for (let y = 0; y < ph; y++)
      for (let x = 0; x < pw; x++) {
        const dx = (x / pw - 0.5) / 0.38;
        const dy = (y / ph - 0.55) / 0.45;
        data[y * pw + x] = 1 - Math.min(1, Math.sqrt(dx * dx + dy * dy));
      }
    mask = { data, width: pw, height: ph };
    // treat > 0.5 threshold via scaled values
    for (let i = 0; i < data.length; i++) data[i] = data[i] > 0.02 ? 0.9 : 0;
    scan(mask);
  }
  maxX += 2;
  maxY += 2;
  const bw = Math.max(1, maxX - minX);
  const bh = Math.max(1, maxY - minY);

  // fit the person into the frame: up to 78% of the height, anchored to the bottom
  const s = Math.min((H * 0.78) / bh, (W * 0.9) / bw);
  const touchesBottom = maxY >= ph - 6;
  const bottomY = touchesBottom ? 0 : H * 0.07;
  const cx = (minX + maxX) / 2;
  const toWorldX = (x: number) => W / 2 + (x - cx) * s;
  const toWorldY = (y: number) => bottomY + (maxY - y) * s;

  const target = DENSITY[density];
  const step = Math.max(0.6, Math.sqrt(area / (target * 1.35)));
  const spacingWorld = step * s;

  const pos: number[] = [];
  const col: number[] = [];
  const size: number[] = [];
  const seeds: number[] = [];
  const kinds: number[] = [];

  for (let y = minY; y < maxY; y += step) {
    for (let x = minX; x < maxX; x += step) {
      const jx = x + (rand() - 0.5) * step;
      const jy = y + (rand() - 0.5) * step;
      const m = sampleMask(mask, jx / pw, jy / ph);
      if (m < 0.35) continue;
      if (m < 0.6 && rand() > (m - 0.35) / 0.25) continue; // thin out the soft edge
      const ix = Math.min(pw - 1, Math.max(0, Math.round(jx)));
      const iy = Math.min(ph - 1, Math.max(0, Math.round(jy)));
      const o = (iy * pw + ix) * 4;
      let r = img[o] / 255, g = img[o + 1] / 255, b = img[o + 2] / 255;
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      // darker areas get fewer dots: the classic dotted-light portrait look
      if (rand() > 0.4 + lum * 0.85) continue;
      // lift shadows and add a little saturation so the glow reads on a dark sky
      const sat = 1.25;
      r = lum + (r - lum) * sat;
      g = lum + (g - lum) * sat;
      b = lum + (b - lum) * sat;
      const lift = (c: number) => Math.min(1, 0.1 + Math.max(0, c) * 1.05);
      pos.push(toWorldX(jx), toWorldY(jy), 0);
      col.push(lift(r), lift(g), lift(b));
      const sz = spacingWorld * (0.75 + lum * 0.9) * (0.8 + rand() * 0.45);
      size.push(Math.min(16, Math.max(2, sz)));
      seeds.push(rand());
      kinds.push(0);
    }
  }

  // floating dust over the whole scene
  for (let i = 0; i < DUST; i++) {
    pos.push(rand() * W, rand() * H, 0);
    const warm = rand() < 0.6;
    col.push(warm ? 1 : 0.75, warm ? 0.85 : 0.88, warm ? 0.6 : 1);
    size.push(2 + rand() * 4);
    seeds.push(rand());
    kinds.push(1);
  }

  return {
    positions: new Float32Array(pos),
    colors: new Float32Array(col),
    sizes: new Float32Array(size),
    seeds: new Float32Array(seeds),
    kinds: new Float32Array(kinds),
    count: seeds.length,
    bounds: [toWorldX(minX), toWorldY(maxY), toWorldX(maxX), toWorldY(minY)],
    foundPerson,
  };
}
