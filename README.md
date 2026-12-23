# Stardust Selfie

Take or upload a selfie and become a cloud of glowing particles over a dark night-city skyline. Save the result as a photo or a short video.

- Next.js 16 + Three.js (custom point shader: assemble intro, breathing, stardust dissolve, touch to push particles)
- Person cut-out with MediaPipe's selfie segmenter, run fully in the browser. The model and wasm are served by the app; photos never leave the device.
- The city background is drawn procedurally (tap "New city" for another one).

`npm install && npm run dev`
