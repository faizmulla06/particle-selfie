// In-browser person segmentation with MediaPipe's selfie segmenter.
// The model and wasm are served by this app, so no photo ever leaves the phone.
import type { ImageSegmenter } from "@mediapipe/tasks-vision";

let segPromise: Promise<ImageSegmenter> | null = null;

function getSegmenter() {
  if (!segPromise) {
    segPromise = (async () => {
      const { ImageSegmenter } = await import("@mediapipe/tasks-vision");
      const fileset = {
        wasmLoaderPath: "/mediapipe/wasm/vision_wasm_internal.js",
        wasmBinaryPath: "/mediapipe/wasm/vision_wasm_internal.wasm",
      };
      const make = (delegate: "GPU" | "CPU") =>
        ImageSegmenter.createFromOptions(fileset, {
          baseOptions: { modelAssetPath: "/mediapipe/selfie_segmenter.tflite", delegate },
          runningMode: "IMAGE",
          outputConfidenceMasks: true,
          outputCategoryMask: false,
        });
      try {
        return await make("GPU");
      } catch {
        return await make("CPU");
      }
    })();
    segPromise.catch(() => {
      segPromise = null;
    });
  }
  return segPromise;
}

/** Start loading the model early (e.g. when the camera opens). */
export function preloadSegmenter() {
  getSegmenter().catch(() => {});
}

export type Mask = { data: Float32Array; width: number; height: number };

export async function segmentPerson(source: HTMLCanvasElement): Promise<Mask> {
  const seg = await getSegmenter();
  const res = seg.segment(source);
  try {
    const masks = res.confidenceMasks;
    if (!masks || masks.length === 0) throw new Error("no mask");
    // selfie_segmenter has a single output: person confidence
    const m = masks[masks.length - 1];
    return { data: m.getAsFloat32Array().slice(), width: m.width, height: m.height };
  } finally {
    res.close();
  }
}
