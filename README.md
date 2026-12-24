# Stardust Selfie

Turn a selfie into glowing particles over a dark night-city skyline, then save it as a photo or a short video.

**Live:** https://particle-selfie.vercel.app

## What it does

- Take a selfie (front or back camera) or upload a photo
- Cuts the person out right in the browser (MediaPipe selfie segmenter). Photos never leave the device.
- Rebuilds the person as thousands of glowing dots coloured from the photo, over a procedurally drawn night city
- Stardust slider (or Auto) blows part of the figure away as drifting dust
- Colour modes: Photo, Gold, Ice, Neon, White; fewer or more dots; New city; touch to push the dots aside
- Save a 1080×1920 photo, record a ~7 second video, or share

## Stack

- Next.js 16 (App Router), React 19, TypeScript
- Three.js with a custom point shader (assemble intro, breathing, dissolve, touch repel, additive glow)
- Canvas 2D fallback renderer for browsers without WebGL (or force it with `?mode=2d`)
- `@mediapipe/tasks-vision` ImageSegmenter; the wasm and model are served by the app itself

## Run it

```bash
npm install
npm run dev
```

`npm run build` copies the MediaPipe wasm files into `public/mediapipe/wasm` before building.

## Credits

Person segmentation uses Google's MediaPipe selfie segmenter model (Apache 2.0).

Built by [Faiz Mulla](https://github.com/faizmulla06).
