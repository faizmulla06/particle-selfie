"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { W, H } from "@/lib/city";
import type { SceneLike, ColorMode } from "@/lib/scene";
import type { Density } from "@/lib/particles";
import type { Mask } from "@/lib/segment";

type Mode = "home" | "camera" | "working" | "editor";

const COLORS: { id: ColorMode; label: string; swatch: string }[] = [
  { id: "photo", label: "Photo", swatch: "linear-gradient(135deg,#ffd29a,#ff7aa8,#7ab8ff)" },
  { id: "gold", label: "Gold", swatch: "#ffc76b" },
  { id: "ice", label: "Ice", swatch: "#8fd8ff" },
  { id: "neon", label: "Neon", swatch: "#ff6fd8" },
  { id: "white", label: "White", swatch: "#ffffff" },
];

const MAX_SIDE = 720;

function drawToCanvas(src: CanvasImageSource, sw: number, sh: number, mirror: boolean) {
  const scale = Math.min(1, MAX_SIDE / Math.max(sw, sh));
  const c = document.createElement("canvas");
  c.width = Math.round(sw * scale);
  c.height = Math.round(sh * scale);
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  if (mirror) {
    ctx.translate(c.width, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(src, 0, 0, c.width, c.height);
  return c;
}

export default function ParticleApp() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const sceneRef = useRef<SceneLike | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const photoRef = useRef<{ photo: HTMLCanvasElement; mask: Mask } | null>(null);
  const autoRef = useRef(false);

  const [mode, setMode] = useState<Mode>("home");
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [dissolve, setDissolve] = useState(30);
  const [auto, setAuto] = useState(false);
  const [color, setColor] = useState<ColorMode>("photo");
  const [density, setDensity] = useState<Density>("medium");
  const [facing, setFacing] = useState<"user" | "environment">("user");
  const [recording, setRecording] = useState(false);
  const [busy, setBusy] = useState(false);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [toast, setToast] = useState("");

  // fit the 9:16 canvas inside the stage
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      const r = el.getBoundingClientRect();
      const s = Math.min(r.width / W, r.height / H);
      setSize({ w: Math.floor(W * s), h: Math.floor(H * s) });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // create the scene once, with the demo figure
  useEffect(() => {
    let disposed = false;
    (async () => {
      const [{ ParticleScene, hasWebGL }, { Canvas2DScene }, { makeDemo }, { buildParticles }] = await Promise.all([
        import("@/lib/scene"),
        import("@/lib/scene2d"),
        import("@/lib/demo"),
        import("@/lib/particles"),
      ]);
      if (disposed || !canvasRef.current) return;
      try {
        const force2d = new URLSearchParams(location.search).get("mode") === "2d";
        let scene: SceneLike;
        if (!force2d && hasWebGL()) {
          scene = new ParticleScene(canvasRef.current);
        } else {
          scene = new Canvas2DScene(canvasRef.current);
        }
        sceneRef.current = scene;
        const demo = makeDemo();
        scene.setParticles(buildParticles(demo.photo, demo.mask, "medium"));
        scene.setColorMode("photo");
        scene.onFrame = (now) => {
          if (autoRef.current && scene.dissolveOverride === null) {
            const v = (Math.sin(now / 2600) * 0.5 + 0.5) * 0.85;
            scene.dissolve = v;
          }
        };
      } catch (e) {
        console.error(e);
        setError("This browser could not start the effect. Try Chrome on your phone.");
      }
    })();
    return () => {
      disposed = true;
      sceneRef.current?.dispose();
      sceneRef.current = null;
    };
  }, []);

  useEffect(() => {
    autoRef.current = auto;
    if (!auto && sceneRef.current) sceneRef.current.dissolve = dissolve / 100;
  }, [auto, dissolve]);

  useEffect(() => {
    sceneRef.current?.setColorMode(color);
  }, [color]);

  const flash = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(""), 2600);
  };

  const stopCamera = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  };

  const startCamera = useCallback(async (face: "user" | "environment") => {
    setError("");
    stopCamera();
    import("@/lib/segment").then((m) => m.preloadSegmenter());
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: face, width: { ideal: 1280 }, height: { ideal: 1280 } },
        audio: false,
      });
      streamRef.current = stream;
      setMode("camera");
      requestAnimationFrame(() => {
        const v = videoRef.current;
        if (v) {
          v.srcObject = stream;
          v.play().catch(() => {});
        }
      });
    } catch (e) {
      console.error(e);
      setError("I couldn't open the camera. Allow camera access for this site, or use Upload photo instead.");
      setMode("home");
    }
  }, []);

  const process = useCallback(
    async (photo: HTMLCanvasElement) => {
      setMode("working");
      setError("");
      setNote("");
      setStatus("Loading the effect (first time takes a few seconds)…");
      try {
        let mask: Mask;
        let segError = "";
        try {
          const { segmentPerson } = await import("@/lib/segment");
          setStatus("Finding you in the photo…");
          await new Promise((r) => setTimeout(r, 30));
          mask = await segmentPerson(photo);
        } catch (err) {
          console.error(err);
          segError = err instanceof Error ? err.message : String(err);
          mask = { data: new Float32Array(1), width: 1, height: 1 };
        }
        photoRef.current = { photo, mask };
        setStatus("Turning you into stardust…");
        const { buildParticles } = await import("@/lib/particles");
        const data = buildParticles(photo, mask, density, Date.now() % 1000);
        if (segError) setNote(`The cut-out didn't run on this browser, so I used the middle of the photo. (${segError.slice(0, 120)})`);
        else if (!data.foundPerson) setNote("I couldn't find a person clearly, so I used the middle of the photo.");
        sceneRef.current?.setParticles(data);
        setMode("editor");
      } catch (e) {
        console.error(e);
        setError(`Something went wrong while processing the photo. Please try another one. (${e instanceof Error ? e.message.slice(0, 120) : ""})`);
        setMode("home");
      }
    },
    [density],
  );

  const capture = () => {
    const v = videoRef.current;
    if (!v || !v.videoWidth) return;
    const c = drawToCanvas(v, v.videoWidth, v.videoHeight, facing === "user");
    stopCamera();
    process(c);
  };

  const onFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    import("@/lib/segment").then((m) => m.preloadSegmenter());
    try {
      const bmp = await createImageBitmap(f);
      const c = drawToCanvas(bmp, bmp.width, bmp.height, false);
      bmp.close();
      process(c);
    } catch (err) {
      console.error(err);
      setError("I couldn't read that image. Try a JPG or PNG photo.");
    }
  };

  const rebuild = async (d: Density) => {
    setDensity(d);
    const p = photoRef.current;
    if (!p) return;
    const { buildParticles } = await import("@/lib/particles");
    sceneRef.current?.setParticles(buildParticles(p.photo, p.mask, d, Date.now() % 1000));
  };

  const savePhoto = async () => {
    const s = sceneRef.current;
    if (!s) return;
    setBusy(true);
    try {
      const blob = await s.toBlob("image/jpeg", 0.95);
      if (!blob) throw new Error("no blob");
      download(blob, `stardust-selfie-${Date.now()}.jpg`);
      flash("Photo saved to your downloads");
    } catch {
      flash("Couldn't save the photo");
    } finally {
      setBusy(false);
    }
  };

  const sharePhoto = async () => {
    const s = sceneRef.current;
    if (!s) return;
    const blob = await s.toBlob("image/jpeg", 0.95);
    if (!blob) return;
    const file = new File([blob], "stardust-selfie.jpg", { type: "image/jpeg" });
    try {
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: "Stardust selfie" });
      } else {
        download(blob, "stardust-selfie.jpg");
      }
    } catch {
      /* user closed the share sheet */
    }
  };

  const recordVideo = async () => {
    const s = sceneRef.current;
    const canvas = canvasRef.current;
    if (!s || !canvas || recording) return;
    if (typeof MediaRecorder === "undefined" || !canvas.captureStream) {
      flash("Video recording isn't supported in this browser");
      return;
    }
    const mime = [
      "video/mp4;codecs=avc1",
      "video/mp4",
      "video/webm;codecs=vp9",
      "video/webm;codecs=vp8",
      "video/webm",
    ].find((m) => MediaRecorder.isTypeSupported(m));
    const stream = canvas.captureStream(30);
    let rec: MediaRecorder;
    try {
      rec = new MediaRecorder(stream, mime ? { mimeType: mime, videoBitsPerSecond: 8_000_000 } : undefined);
    } catch {
      flash("Video recording isn't supported in this browser");
      return;
    }
    const chunks: Blob[] = [];
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    const done = new Promise<void>((r) => (rec.onstop = () => r()));
    setRecording(true);
    const prevOnFrame = s.onFrame;
    const t0 = performance.now();
    s.replayIntro();
    s.dissolveOverride = 0;
    s.onFrame = (now) => {
      const e = (now - t0) / 1000;
      const ramp = Math.min(1, Math.max(0, (e - 2.8) / 3.4));
      const eased = ramp < 0.5 ? 2 * ramp * ramp : 1 - Math.pow(-2 * ramp + 2, 2) / 2;
      s.dissolveOverride = eased * 0.95;
      if (e > 7.4 && rec.state === "recording") rec.stop();
    };
    rec.start(250);
    await done;
    stream.getTracks().forEach((t) => t.stop());
    s.onFrame = prevOnFrame;
    s.dissolveOverride = null;
    setRecording(false);
    const type = rec.mimeType || mime || "video/webm";
    const blob = new Blob(chunks, { type });
    download(blob, `stardust-selfie-${Date.now()}.${type.includes("mp4") ? "mp4" : "webm"}`);
    flash("Video saved to your downloads");
  };

  const onPointer = (e: React.PointerEvent<HTMLCanvasElement>, on: boolean) => {
    const s = sceneRef.current;
    if (!s) return;
    const r = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * W;
    const y = H - ((e.clientY - r.top) / r.height) * H;
    s.setPointer(x, y, on);
  };

  const goHome = () => {
    stopCamera();
    setMode("home");
  };

  return (
    <main className="app">
      <div className="stage" ref={stageRef}>
        <canvas
          ref={canvasRef}
          width={W}
          height={H}
          style={{ width: size.w, height: size.h }}
          className={mode === "camera" ? "hidden" : ""}
          onPointerDown={(e) => onPointer(e, true)}
          onPointerMove={(e) => onPointer(e, true)}
          onPointerUp={(e) => onPointer(e, false)}
          onPointerLeave={(e) => onPointer(e, false)}
          onPointerCancel={(e) => onPointer(e, false)}
        />
        {mode === "camera" && (
          <div className="camera" style={{ width: size.w, height: size.h }}>
            <video ref={videoRef} playsInline muted className={facing === "user" ? "mirror" : ""} />
            <div className="cam-guide">Fit your head and shoulders in the frame</div>
          </div>
        )}

        {mode === "home" && (
          <div className="overlay home">
            <div className="brand">faizmulla</div>
            <h1>
              Stardust <span>Selfie</span>
            </h1>
            <p>Become glowing particles over a night city. Your photo stays on your phone.</p>
          </div>
        )}

        {mode === "working" && (
          <div className="overlay working">
            <div className="spinner" />
            <p>{status}</p>
          </div>
        )}

        {recording && <div className="rec">● Recording</div>}
        {toast && <div className="toast">{toast}</div>}
      </div>

      <section className="panel">
        {error && <div className="error">{error}</div>}

        {mode === "home" && (
          <div className="row">
            <button className="btn primary" onClick={() => startCamera(facing)}>
              Take selfie
            </button>
            <button className="btn" onClick={() => fileRef.current?.click()}>
              Upload photo
            </button>
          </div>
        )}

        {mode === "camera" && (
          <div className="row cam-row">
            <button className="btn ghost" onClick={goHome}>
              Cancel
            </button>
            <button className="shutter" aria-label="Take photo" onClick={capture} />
            <button
              className="btn ghost"
              onClick={() => {
                const f = facing === "user" ? "environment" : "user";
                setFacing(f);
                startCamera(f);
              }}
            >
              Flip
            </button>
          </div>
        )}

        {mode === "editor" && (
          <>
            {note && <div className="note">{note}</div>}
            <div className="control">
              <label>
                Stardust <b>{auto ? "auto" : `${dissolve}%`}</b>
              </label>
              <div className="slider-row">
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={dissolve}
                  disabled={auto || recording}
                  onChange={(e) => setDissolve(Number(e.target.value))}
                />
                <button className={`chip ${auto ? "on" : ""}`} onClick={() => setAuto((a) => !a)}>
                  Auto
                </button>
              </div>
            </div>
            <div className="chips">
              {COLORS.map((c) => (
                <button
                  key={c.id}
                  className={`chip color ${color === c.id ? "on" : ""}`}
                  onClick={() => setColor(c.id)}
                >
                  <i style={{ background: c.swatch }} />
                  {c.label}
                </button>
              ))}
            </div>
            <div className="chips">
              {(["low", "medium", "high"] as Density[]).map((d) => (
                <button key={d} className={`chip ${density === d ? "on" : ""}`} onClick={() => rebuild(d)}>
                  {d === "low" ? "Fewer dots" : d === "medium" ? "Medium" : "More dots"}
                </button>
              ))}
              <button className="chip" onClick={() => sceneRef.current?.setCity(Math.floor(Math.random() * 1e9))}>
                New city
              </button>
              <button className="chip" onClick={() => sceneRef.current?.replayIntro()}>
                Replay
              </button>
            </div>
            <div className="row">
              <button className="btn primary" disabled={busy || recording} onClick={savePhoto}>
                Save photo
              </button>
              <button className="btn" disabled={recording} onClick={recordVideo}>
                {recording ? "Recording…" : "Save video"}
              </button>
              <button className="btn icon" disabled={recording} onClick={sharePhoto} aria-label="Share">
                Share
              </button>
            </div>
            <button className="link" disabled={recording} onClick={goHome}>
              New selfie
            </button>
          </>
        )}
        <input ref={fileRef} type="file" accept="image/*" hidden onChange={onFile} />
      </section>
    </main>
  );
}

function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
