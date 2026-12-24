// Three.js scene: city background plane + glowing particle cloud with a shader
// for the assemble intro, breathing, stardust dissolve and touch repel.
import * as THREE from "three";
import { W, H, drawCity } from "./city";
import type { ParticleData } from "./particles";
import { makeShadow } from "./shadow";

const vertex = /* glsl */ `
uniform float uTime;
uniform float uDissolve;
uniform float uIntro;
uniform vec2 uPointer;
uniform float uPointerOn;
uniform float uRepelRadius;
uniform float uRepelStrength;
uniform vec4 uBounds;
attribute vec3 aColor;
attribute float aSize;
attribute float aSeed;
attribute float aKind;
varying vec3 vColor;
varying float vAlpha;

float hash(float n) { return fract(sin(n) * 43758.5453123); }

void main() {
  vec2 home = position.xy;
  vec2 pos = home;
  float alpha = 1.0;
  float sizeMul = 1.0;
  vec3 color = aColor;

  if (aKind < 0.5) {
    // assemble from a scattered cloud
    float delay = hash(aSeed * 7.13) * 0.45;
    float t = clamp((uIntro - delay) / 0.55, 0.0, 1.0);
    float e = 1.0 - pow(1.0 - t, 3.0);
    vec2 scatter = (vec2(hash(aSeed * 3.31), hash(aSeed * 5.77)) - 0.5) * vec2(1800.0, 2600.0) + vec2(0.0, 250.0);
    pos = mix(home + scatter, home, e);
    alpha *= t;

    // gentle breathing
    pos += vec2(sin(uTime * 1.3 + aSeed * 20.0), cos(uTime * 1.1 + aSeed * 17.0)) * 1.3;

    // stardust dissolve: the right and top of the figure blow away first
    vec2 bmin = uBounds.xy;
    vec2 bmax = uBounds.zw;
    float nx = (home.x - bmin.x) / max(1.0, bmax.x - bmin.x);
    float ny = (home.y - bmin.y) / max(1.0, bmax.y - bmin.y);
    float field = 1.0 - (nx * 0.72 + ny * 0.28) + (hash(aSeed * 11.31) - 0.5) * 0.34;
    float p = smoothstep(0.0, 0.25, uDissolve * 1.6 - 0.2 - field);

    float speed = 0.55 + hash(aSeed * 13.1);
    float phase = fract(uTime * 0.075 * speed + hash(aSeed * 2.17));
    vec2 wind = normalize(vec2(1.0, 0.45));
    float sw = uTime * 0.9 + aSeed * 30.0;
    vec2 swirl = vec2(sin(sw + home.y * 0.012), cos(sw * 1.3 + home.x * 0.012));
    pos += wind * p * (120.0 + phase * 820.0 * speed) + swirl * (20.0 + phase * 90.0) * p;
    float fade = smoothstep(0.0, 0.08, phase) * (1.0 - smoothstep(0.55, 1.0, phase));
    alpha *= mix(1.0, fade, p);
    sizeMul *= 1.0 - 0.35 * p;
    color = mix(color, vec3(1.0, 0.86, 0.62), p * 0.45);

    // twinkle
    alpha *= 0.78 + 0.22 * sin(uTime * 2.6 + aSeed * 53.0);
  } else {
    // floating dust drifting up
    float sp = 12.0 + hash(aSeed * 4.1) * 30.0;
    pos.y = mod(home.y + uTime * sp, ${H.toFixed(1)} + 40.0) - 20.0;
    pos.x = home.x + sin(uTime * 0.4 + aSeed * 12.0) * 30.0;
    alpha = (0.25 + 0.3 * sin(uTime * 1.7 + aSeed * 40.0)) * smoothstep(0.0, 1.0, uIntro);
  }

  // push particles away from a finger
  if (uPointerOn > 0.5 && uRepelStrength > 0.0) {
    vec2 d = pos - uPointer;
    float dist = length(d);
    float R = uRepelRadius;
    if (dist < R) {
      float k = (R - dist) / R;
      pos += (d / max(dist, 0.001)) * k * k * uRepelStrength;
    }
  }

  vColor = color;
  vAlpha = alpha;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 0.0, 1.0);
  gl_PointSize = aSize * sizeMul;
}
`;

const fragment = /* glsl */ `
uniform float uMono;
uniform vec3 uTint;
uniform float uGain;
varying vec3 vColor;
varying float vAlpha;

void main() {
  vec2 c = gl_PointCoord - 0.5;
  float d = length(c);
  if (d > 0.5) discard;
  float core = exp(-d * d * 30.0);
  float halo = smoothstep(0.5, 0.0, d) * 0.3;
  vec3 col = vColor;
  float lum = dot(col, vec3(0.299, 0.587, 0.114));
  col = mix(col, uTint * (0.3 + lum * 1.15), uMono);
  gl_FragColor = vec4(col * (core + halo) * vAlpha * uGain, 1.0);
}
`;

export type ColorMode = "photo" | "gold" | "ice" | "neon" | "white";
const TINTS: Record<Exclude<ColorMode, "photo">, [number, number, number]> = {
  gold: [1.0, 0.78, 0.42],
  ice: [0.55, 0.85, 1.0],
  neon: [1.0, 0.45, 0.85],
  white: [1.0, 1.0, 1.0],
};

export interface SceneLike {
  canvas: HTMLCanvasElement;
  dissolve: number;
  dissolveOverride: number | null;
  onFrame: ((t: number) => void) | null;
  setCity(seed: number): void;
  setParticles(data: ParticleData): void;
  replayIntro(): void;
  setColorMode(mode: ColorMode): void;
  setPointer(x: number, y: number, on: boolean): void;
  setScatter(amount: number, size: number): void;
  toBlob(type?: string, quality?: number): Promise<Blob | null>;
  dispose(): void;
}

export function hasWebGL() {
  try {
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
}

export class ParticleScene implements SceneLike {
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera = new THREE.OrthographicCamera(0, W, H, 0, -10, 10);
  material: THREE.ShaderMaterial;
  points: THREE.Points | null = null;
  bgTexture: THREE.CanvasTexture;
  bgCanvas: HTMLCanvasElement;
  shadow: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  raf = 0;
  start = performance.now();
  introStart = performance.now();
  introDuration = 2400;
  /** When set, overrides the dissolve value (used while recording). */
  dissolveOverride: number | null = null;
  dissolve = 0.3;
  onFrame: ((t: number) => void) | null = null;

  constructor(public canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      alpha: false,
      preserveDrawingBuffer: true,
      powerPreference: "high-performance",
    });
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(W, H, false);

    this.bgCanvas = document.createElement("canvas");
    drawCity(this.bgCanvas, 7);
    this.bgTexture = new THREE.CanvasTexture(this.bgCanvas);
    this.bgTexture.colorSpace = THREE.SRGBColorSpace;
    const bg = new THREE.Mesh(
      new THREE.PlaneGeometry(W, H),
      new THREE.MeshBasicMaterial({ map: this.bgTexture, depthWrite: false }),
    );
    bg.position.set(W / 2, H / 2, -5);
    this.scene.add(bg);

    this.shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(W, H),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, depthTest: false }),
    );
    this.shadow.position.set(W / 2, H / 2, -4);
    this.shadow.renderOrder = 1;
    this.scene.add(this.shadow);

    this.material = new THREE.ShaderMaterial({
      vertexShader: vertex,
      fragmentShader: fragment,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uDissolve: { value: 0.3 },
        uIntro: { value: 0 },
        uPointer: { value: new THREE.Vector2(-9999, -9999) },
        uPointerOn: { value: 0 },
        uRepelRadius: { value: 190 },
        uRepelStrength: { value: 140 },
        uBounds: { value: new THREE.Vector4(0, 0, W, H) },
        uMono: { value: 0 },
        uTint: { value: new THREE.Vector3(1, 1, 1) },
        uGain: { value: 0.95 },
      },
    });
    this.loop = this.loop.bind(this);
    this.raf = requestAnimationFrame(this.loop);
  }

  setCity(seed: number) {
    drawCity(this.bgCanvas, seed);
    this.bgTexture.needsUpdate = true;
  }

  setParticles(data: ParticleData) {
    if (this.points) {
      this.scene.remove(this.points);
      this.points.geometry.dispose();
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(data.positions, 3));
    g.setAttribute("aColor", new THREE.BufferAttribute(data.colors, 3));
    g.setAttribute("aSize", new THREE.BufferAttribute(data.sizes, 1));
    g.setAttribute("aSeed", new THREE.BufferAttribute(data.seeds, 1));
    g.setAttribute("aKind", new THREE.BufferAttribute(data.kinds, 1));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(W / 2, H / 2, 0), 1e5);
    this.points = new THREE.Points(g, this.material);
    this.points.frustumCulled = false;
    this.points.renderOrder = 2;
    const old = this.shadow.material.map;
    const tex = new THREE.CanvasTexture(makeShadow(data));
    this.shadow.material.map = tex;
    this.shadow.material.needsUpdate = true;
    old?.dispose();
    this.scene.add(this.points);
    const [a, b, c, d] = data.bounds;
    (this.material.uniforms.uBounds.value as THREE.Vector4).set(a, b, c, d);
    this.replayIntro();
  }

  replayIntro() {
    this.introStart = performance.now();
  }

  setColorMode(mode: ColorMode) {
    const u = this.material.uniforms;
    if (mode === "photo") {
      u.uMono.value = 0;
    } else {
      u.uMono.value = 1;
      (u.uTint.value as THREE.Vector3).set(...TINTS[mode]);
    }
  }

  setPointer(x: number, y: number, on: boolean) {
    (this.material.uniforms.uPointer.value as THREE.Vector2).set(x, y);
    this.material.uniforms.uPointerOn.value = on ? 1 : 0;
  }

  /** amount 0..1 (0 = off), size 0..1 */
  setScatter(amount: number, size: number) {
    this.material.uniforms.uRepelStrength.value = amount * 320;
    this.material.uniforms.uRepelRadius.value = 80 + size * 340;
  }

  loop(now: number) {
    this.raf = requestAnimationFrame(this.loop);
    const u = this.material.uniforms;
    const t = (now - this.start) / 1000;
    u.uTime.value = t;
    u.uIntro.value = Math.min(1, (now - this.introStart) / this.introDuration);
    const dis = this.dissolveOverride ?? this.dissolve;
    u.uDissolve.value = dis;
    this.shadow.material.opacity = 0.75 * u.uIntro.value * (1 - Math.min(1, dis) * 0.75);
    this.onFrame?.(now);
    this.renderer.render(this.scene, this.camera);
  }

  toBlob(type = "image/jpeg", quality = 0.95): Promise<Blob | null> {
    this.renderer.render(this.scene, this.camera);
    return new Promise((res) => this.canvas.toBlob(res, type, quality));
  }

  dispose() {
    cancelAnimationFrame(this.raf);
    this.points?.geometry.dispose();
    this.material.dispose();
    this.bgTexture.dispose();
    this.renderer.dispose();
  }
}
