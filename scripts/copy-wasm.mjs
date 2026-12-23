// Copies the MediaPipe vision wasm files into public/ so the app serves them itself.
import { copyFileSync, existsSync, mkdirSync } from "node:fs";
const src = "node_modules/@mediapipe/tasks-vision/wasm";
const dst = "public/mediapipe/wasm";
mkdirSync(dst, { recursive: true });
for (const f of ["vision_wasm_internal.js", "vision_wasm_internal.wasm"]) {
  if (!existsSync(`${src}/${f}`)) throw new Error(`missing ${src}/${f}`);
  copyFileSync(`${src}/${f}`, `${dst}/${f}`);
}
console.log("copied mediapipe wasm");
