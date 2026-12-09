"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import circuitsData from "@/data/circuits.json";
import {
  CIRCUIT_CAR_MAP,
  createBrandCarMesh,
  getVehicleBrakingDecelMs2,
  getVehicleGear,
  stepVehicleLongitudinalPhysics,
  updateBrandCarDynamics,
} from "@/components/BrandCars3D";
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  Eye,
  EyeOff,
  Flag,
  RotateCcw,
  Trophy,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";

export interface GameCircuitPreset {
  id: string;
  name: string;
  shortLabel: string;
  location: string;
  lengthKm: string;
  lengthMeters: number;
  spanMeters: number;
  trackWidthMeters: number;
  corners: string;
  elevation: string;
  seasonTag: string;
  accentHex: string;
  osmSource: string;
  nodeCount: number;
  points: [number, number, number][];
}

const CIRCUITS = circuitsData as GameCircuitPreset[];

// Full 1:1 real-meter GPS circuit scale & 1:1 real-world speed/braking physics!
const GAME_TRACK_SCALE = 1.0;
const ROAD_HALF_WIDTH = 8.5; // 17m wide pro race circuit!
const GAME_SPEED_MULT = 1.0; // True 1:1 m/s matching real 0-100, 100-0m braking boards & real lap times!

interface CircuitGameModalProps {
  initialCircuitId: string;
  onClose: () => void;
}

type GamePhase = "countdown" | "racing" | "finished";

interface LiveGameHud {
  phase: GamePhase;
  countdownNum: number;
  speedKmh: number;
  gear: number;
  lapTimeMs: number;
  progress: number;
  rivalProgress: number;
  rank: 1 | 2;
  gapSeconds: number;
  spinRisk: number;
  isSpinning: boolean;
  spinCountdown: number;
  needBrake: boolean;
  apexBanner: string | null;
  accelPressed: boolean;
  brakePressed: boolean;
}

interface FinishSummary {
  lapTimeMs: number;
  bestLapMs: number;
  isNewBest: boolean;
  beatRival: boolean;
  rivalGapSec: number;
  spinCount: number;
  perfectCount: number;
}

function formatLapTime(ms: number): string {
  const safe = Math.max(0, ms);
  const totalSec = safe / 1000;
  const mins = Math.floor(totalSec / 60);
  const secs = Math.floor(totalSec % 60);
  const hundredths = Math.floor((safe % 1000) / 10);
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}.${String(hundredths).padStart(2, "0")}`;
}

function getBestLapKey(circuitId: string): string {
  return `pitin-korea-best-lap-v2-${circuitId}`;
}

function readBestLapMs(circuitId: string): number | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(getBestLapKey(circuitId));
    if (!raw) return null;
    const parsed = Number(raw);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
  } catch {
    return null;
  }
}

function saveBestLapMs(circuitId: string, ms: number): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(getBestLapKey(circuitId), String(Math.round(ms)));
  } catch {
    // Ignore storage quota errors
  }
}

/**
 * Generates high-detail 1024x1024 PBR FIA motorsport tarmac (albedo + roughness + micro-bump)
 * with realistic aggregate grain, paving seams, rubbered-in racing grooves, crisp white limit lines,
 * and textured red/white beveled rumble curbs.
 */
function createProRacewayTextures(): {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} | null {
  if (typeof document === "undefined") return null;
  const w = 1024;
  const h = 1024;

  const colCanvas = document.createElement("canvas");
  colCanvas.width = w;
  colCanvas.height = h;
  const ctx = colCanvas.getContext("2d");

  const roughCanvas = document.createElement("canvas");
  roughCanvas.width = w;
  roughCanvas.height = h;
  const rCtx = roughCanvas.getContext("2d");

  const bumpCanvas = document.createElement("canvas");
  bumpCanvas.width = w;
  bumpCanvas.height = h;
  const bCtx = bumpCanvas.getContext("2d");

  if (!ctx || !rCtx || !bCtx) return null;

  // Base weathered dark motorsport tarmac
  ctx.fillStyle = "#2b303a";
  ctx.fillRect(0, 0, w, h);
  rCtx.fillStyle = "#dcdcdc"; // high roughness (~0.86)
  rCtx.fillRect(0, 0, w, h);
  bCtx.fillStyle = "#808080";
  bCtx.fillRect(0, 0, w, h);

  // Longitudinal subtle paving bands
  for (let band = 0; band < 6; band++) {
    const bx = w * (0.1 + band * 0.133);
    ctx.fillStyle = band % 2 === 0 ? "rgba(255,255,255,0.018)" : "rgba(0,0,0,0.025)";
    ctx.fillRect(bx, 0, w * 0.133, h);
    ctx.fillStyle = "rgba(12,15,20,0.18)";
    ctx.fillRect(bx, 0, 2, h);
  }

  // Realistic stone aggregate speckle + micro-bump
  for (let i = 0; i < 28000; i++) {
    const gx = Math.random() * w;
    const gy = Math.random() * h;
    const sz = 1.2 + Math.random() * 1.8;
    const shade = 32 + Math.floor(Math.random() * 28);
    ctx.fillStyle = `rgb(${shade}, ${shade + 3}, ${shade + 7})`;
    ctx.fillRect(gx, gy, sz, sz);
    const bVal = 96 + Math.floor(Math.random() * 68);
    bCtx.fillStyle = `rgb(${bVal},${bVal},${bVal})`;
    bCtx.fillRect(gx, gy, sz, sz);
  }

  // Rubbered-in twin racing tire grooves (darker + subtly smoother roughness!)
  const drawGroove = (cx: number, gw: number) => {
    const g = ctx.createLinearGradient(cx - gw, 0, cx + gw, 0);
    g.addColorStop(0, "rgba(10,14,20,0)");
    g.addColorStop(0.5, "rgba(10,14,20,0.36)");
    g.addColorStop(1, "rgba(10,14,20,0)");
    ctx.fillStyle = g;
    ctx.fillRect(cx - gw, 0, gw * 2, h);

    const rg = rCtx.createLinearGradient(cx - gw, 0, cx + gw, 0);
    rg.addColorStop(0, "rgba(155,155,155,0)");
    rg.addColorStop(0.5, "rgba(155,155,155,0.55)");
    rg.addColorStop(1, "rgba(155,155,155,0)");
    rCtx.fillStyle = rg;
    rCtx.fillRect(cx - gw, 0, gw * 2, h);
  };
  drawGroove(w * 0.34, w * 0.10);
  drawGroove(w * 0.66, w * 0.10);

  // Subtle rubber marbles near the outer track shoulders
  for (let i = 0; i < 1600; i++) {
    const side = Math.random() > 0.5 ? 0.11 + Math.random() * 0.08 : 0.81 + Math.random() * 0.08;
    ctx.fillStyle = "rgba(14,17,22,0.45)";
    ctx.fillRect(w * side, Math.random() * h, 2.5, 2.5);
  }

  // Crisp bright FIA white track-limit lines with subtle wear
  ctx.fillStyle = "#eef2f6";
  ctx.fillRect(w * 0.082, 0, w * 0.017, h);
  ctx.fillRect(w * 0.901, 0, w * 0.017, h);

  // Textured FIA red/white rumble curbs along both shoulders (with 3D rib bump!)
  const stripeCount = 12;
  const stripeH = h / stripeCount;
  for (let i = 0; i < stripeCount; i++) {
    const isRed = i % 2 === 0;
    ctx.fillStyle = isRed ? "#c81e2b" : "#eef2f6";
    ctx.fillRect(0, i * stripeH, w * 0.082, stripeH);
    ctx.fillRect(w * 0.918, i * stripeH, w * 0.082, stripeH);

    // Subtle dark groove between curb blocks + rubber scuffing
    ctx.fillStyle = "rgba(15,20,28,0.28)";
    ctx.fillRect(0, i * stripeH, w * 0.082, 3);
    ctx.fillRect(w * 0.918, i * stripeH, w * 0.082, 3);

    bCtx.fillStyle = isRed ? "#d0d0d0" : "#b8b8b8";
    bCtx.fillRect(0, i * stripeH + 4, w * 0.082, stripeH - 8);
    bCtx.fillRect(w * 0.918, i * stripeH + 4, w * 0.082, stripeH - 8);

    rCtx.fillStyle = "#b8b8b8";
    rCtx.fillRect(0, i * stripeH, w * 0.082, stripeH);
    rCtx.fillRect(w * 0.918, i * stripeH, w * 0.082, stripeH);
  }

  const setup = (canvas: HTMLCanvasElement, isColor: boolean) => {
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    return tex;
  };

  return {
    map: setup(colCanvas, true),
    roughnessMap: setup(roughCanvas, false),
    bumpMap: setup(bumpCanvas, false),
  };
}

/**
 * Generates realistic FIA motorsport gravel trap (자갈밭) texture with raked lines & pebbles.
 */
function createGravelTexture(): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const s = 256;
  const c = document.createElement("canvas");
  c.width = s;
  c.height = s;
  const ctx = c.getContext("2d");
  if (!ctx) return null;

  ctx.fillStyle = "#b9a88d";
  ctx.fillRect(0, 0, s, s);

  // Subtle FIA raked gravel grooves
  for (let x = 0; x < s; x += 12) {
    ctx.fillStyle = (x / 12) % 2 === 0 ? "rgba(255,248,235,0.08)" : "rgba(65,52,38,0.09)";
    ctx.fillRect(x, 0, 6, s);
  }

  // Fine pebbles
  for (let i = 0; i < 6500; i++) {
    const px = Math.random() * s;
    const py = Math.random() * s;
    const v = 135 + Math.floor(Math.random() * 70);
    ctx.fillStyle = `rgb(${v + 12}, ${v + 2}, ${v - 18})`;
    ctx.fillRect(px, py, 1.8, 1.8);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Generates sleek translucent dashed chevron alpha pattern for the GT-style racing line guide.
 */
function createRacingLineAlphaTexture(): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const w = 128;
  const h = 256;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d");
  if (!ctx) return null;

  ctx.fillStyle = "#000000";
  ctx.fillRect(0, 0, w, h);

  // Soft tapered motorsport chevron dashes
  const grad = ctx.createLinearGradient(0, 0, w, 0);
  grad.addColorStop(0, "rgba(255,255,255,0)");
  grad.addColorStop(0.22, "rgba(255,255,255,0.92)");
  grad.addColorStop(0.5, "rgba(255,255,255,1)");
  grad.addColorStop(0.78, "rgba(255,255,255,0.92)");
  grad.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = grad;

  for (let y = 18; y < h; y += 64) {
    ctx.beginPath();
    ctx.moveTo(w * 0.16, y + 36);
    ctx.lineTo(w * 0.5, y + 6);
    ctx.lineTo(w * 0.84, y + 36);
    ctx.lineTo(w * 0.84, y + 50);
    ctx.lineTo(w * 0.5, y + 20);
    ctx.lineTo(w * 0.16, y + 50);
    ctx.closePath();
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Generates lush sunlit mowed-grass circuit ground texture with natural tones & subtle stripes.
 */
function createCircuitGrassTexture(): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const s = 512;
  const c = document.createElement("canvas");
  c.width = s;
  c.height = s;
  const ctx = c.getContext("2d");
  if (!ctx) return null;

  ctx.fillStyle = "#487c4b";
  ctx.fillRect(0, 0, s, s);

  // Circuit lawn mowing bands
  for (let y = 0; y < s; y += 32) {
    ctx.fillStyle = (y / 32) % 2 === 0 ? "rgba(235,248,215,0.055)" : "rgba(18,45,22,0.06)";
    ctx.fillRect(0, y, s, 32);
  }

  // Organic grass blade & warm earth variation
  for (let i = 0; i < 14000; i++) {
    const x = Math.random() * s;
    const y = Math.random() * s;
    const r = Math.random();
    ctx.fillStyle =
      r > 0.6
        ? "rgba(116, 168, 92, 0.28)"
        : r > 0.18
          ? "rgba(38, 76, 44, 0.28)"
          : "rgba(128, 114, 78, 0.18)";
    ctx.fillRect(x, y, 2, 2);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(36, 36);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function createCheckeredTexture(): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext("2d");
  if (!ctx) return null;
  const cell = 16;
  for (let y = 0; y < 64; y += cell) {
    for (let x = 0; x < 256; x += cell) {
      ctx.fillStyle = (x / cell + y / cell) % 2 === 0 ? "#ffffff" : "#0f172a";
      ctx.fillRect(x, y, cell, cell);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createDistanceBoardTexture(meters: number): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 96;
  const ctx = c.getContext("2d");
  if (!ctx) return null;

  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, 128, 96);
  ctx.strokeStyle = "#dc2626";
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, 120, 88);
  ctx.fillStyle = "#0f172a";
  ctx.font = "900 44px sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(String(meters), 64, 50);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Creates a crisp sunlit motorsport sky dome with soft cumulus cloud wisps & warm horizon glow.
 */
function createDaylightSkyDome(): THREE.Mesh {
  const w = 1024;
  const h = 512;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d");
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0.0, "#17588c");
    grad.addColorStop(0.24, "#3b8ec9");
    grad.addColorStop(0.42, "#92cdec");
    grad.addColorStop(0.50, "#e5f2fb");
    grad.addColorStop(0.56, "#f2f5f2");
    grad.addColorStop(1.0, "#d4e3d4");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Subtle sunlit cumulus cloud bands across upper sky
    for (let i = 0; i < 42; i++) {
      const cx = (i * 197 + 60) % w;
      const cy = h * (0.18 + ((i * 53) % 24) * 0.011);
      const rx = 50 + ((i * 37) % 85);
      const ry = 10 + ((i * 19) % 18);
      const cg = ctx.createRadialGradient(cx, cy, ry * 0.15, cx, cy, rx);
      cg.addColorStop(0, "rgba(255,255,255,0.42)");
      cg.addColorStop(0.55, "rgba(255,255,255,0.16)");
      cg.addColorStop(1, "rgba(255,255,255,0)");
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(1, ry / rx);
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.arc(0, 0, rx, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Subtle distant hazy Korean mountain ridge silhouette right along the horizon!
    ctx.beginPath();
    ctx.moveTo(0, h * 0.56);
    for (let x = 0; x <= w; x += 8) {
      const a = (x / w) * Math.PI * 2;
      const ridge =
        Math.sin(a * 5 + 0.4) * 10 +
        Math.sin(a * 11 + 1.8) * 6 +
        Math.cos(a * 19 + 0.9) * 3.5;
      ctx.lineTo(x, h * 0.505 - Math.max(0, ridge + 7));
    }
    ctx.lineTo(w, h * 0.58);
    ctx.closePath();
    const mg = ctx.createLinearGradient(0, h * 0.47, 0, h * 0.56);
    mg.addColorStop(0, "rgba(104, 134, 152, 0.55)");
    mg.addColorStop(1, "rgba(168, 194, 204, 0.25)");
    ctx.fillStyle = mg;
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const geo = new THREE.SphereGeometry(1400, 32, 20);
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });
  return new THREE.Mesh(geo, mat);
}

/**
 * Smooths raw OSM GPS loop using CENTRIPETAL Catmull-Rom parameterization (zero
 * overshoot loops where short corner nodes meet 600m straights!) + uniform resampling
 * + gentle Laplacian smoothing so every corner is sweeping and continuous.
 */
function buildSmoothedCircuitCurve(rawPoints: [number, number, number][]): THREE.CatmullRomCurve3 {
  const scaled = rawPoints.map(
    ([x, y, z]) =>
      new THREE.Vector3(
        x * GAME_TRACK_SCALE,
        y * GAME_TRACK_SCALE,
        z * GAME_TRACK_SCALE
      )
  );

  // Subdivide any long straightaway (> 25m) linearly so straightaways stay ruler-straight
  const densified: THREE.Vector3[] = [];
  for (let i = 0; i < scaled.length; i++) {
    const a = scaled[i];
    const b = scaled[(i + 1) % scaled.length];
    const dist = a.distanceTo(b);
    const steps = Math.max(1, Math.ceil(dist / 22));
    for (let s = 0; s < steps; s++) {
      densified.push(new THREE.Vector3().lerpVectors(a, b, s / steps));
    }
  }

  // Centripetal parameterization NEVER creates fake 180-degree overshoot loops!
  const baseCurve = new THREE.CatmullRomCurve3(densified, true, "centripetal", 0.35);
  const N = 260;
  let pts = baseCurve.getSpacedPoints(N).slice(0, N);

  // 3 gentle smoothing passes keep true GPS corners crisp while eliminating sharp kinks
  for (let pass = 0; pass < 3; pass++) {
    const nextPts: THREE.Vector3[] = [];
    for (let i = 0; i < N; i++) {
      const prev = pts[(i - 1 + N) % N];
      const curr = pts[i];
      const next = pts[(i + 1) % N];
      nextPts.push(
        new THREE.Vector3(
          curr.x * 0.6 + (prev.x + next.x) * 0.2,
          curr.y * 0.6 + (prev.y + next.y) * 0.2,
          curr.z * 0.6 + (prev.z + next.z) * 0.2
        )
      );
    }
    pts = nextPts;
  }

  return new THREE.CatmullRomCurve3(pts, true, "centripetal", 0.35);
}

/**
 * Lightweight Web Audio synthesizer for engine RPM + tire squeal + apex boost chime.
 */
class SimpleRacingAudio {
  private ctx: AudioContext | null = null;
  private engineOsc: OscillatorNode | null = null;
  private engineGain: GainNode | null = null;
  private skidGain: GainNode | null = null;
  private enabled = true;
  private started = false;

  setEnabled(val: boolean) {
    this.enabled = val;
    if (!val && this.engineGain && this.skidGain && this.ctx) {
      this.engineGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05);
      this.skidGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05);
    }
  }

  ensureStarted() {
    if (this.started || !this.enabled || typeof window === "undefined") return;
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return;

      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      osc.type = "sawtooth";
      osc.frequency.value = 72;

      const filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = 380;

      const gain = ctx.createGain();
      gain.gain.value = 0;

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      osc.start();

      const bufferSize = ctx.sampleRate;
      const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      const noise = ctx.createBufferSource();
      noise.buffer = noiseBuffer;
      noise.loop = true;

      const skidFilter = ctx.createBiquadFilter();
      skidFilter.type = "bandpass";
      skidFilter.frequency.value = 1350;
      skidFilter.Q.value = 6;

      const sGain = ctx.createGain();
      sGain.gain.value = 0;

      noise.connect(skidFilter);
      skidFilter.connect(sGain);
      sGain.connect(ctx.destination);
      noise.start();

      this.ctx = ctx;
      this.engineOsc = osc;
      this.engineGain = gain;
      this.skidGain = sGain;
      this.started = true;
    } catch {
      // Ignore blocked audio
    }
  }

  playApexChime() {
    if (!this.started || !this.enabled || !this.ctx) return;
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(523.25, now);
      osc.frequency.exponentialRampToValueAtTime(880, now + 0.14);
      g.gain.setValueAtTime(0.08, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
      osc.connect(g);
      g.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.26);
    } catch {
      // Ignore
    }
  }

  update(speedKmh: number, gear: number, accel: boolean, skidIntensity: number, active: boolean) {
    if (!this.started || !this.ctx || !this.engineOsc || !this.engineGain || !this.skidGain) {
      return;
    }
    const now = this.ctx.currentTime;
    if (!this.enabled || !active) {
      this.engineGain.gain.setTargetAtTime(0, now, 0.08);
      this.skidGain.gain.setTargetAtTime(0, now, 0.08);
      return;
    }

    const gearBase = [0, 38, 82, 128, 172, 212, 265];
    const lo = gearBase[Math.max(0, gear - 1)] ?? 0;
    const hi = gearBase[Math.min(6, gear)] ?? 265;
    const rpmFrac = Math.max(0.14, Math.min(1, (speedKmh - lo * 0.55) / Math.max(30, hi - lo * 0.55)));
    const freq = 64 + rpmFrac * 145 + (accel ? 16 : 0);

    this.engineOsc.frequency.setTargetAtTime(freq, now, 0.05);
    this.engineGain.gain.setTargetAtTime(accel ? 0.044 : 0.02, now, 0.08);
    this.skidGain.gain.setTargetAtTime(Math.min(0.055, skidIntensity * 0.055), now, 0.06);
  }

  dispose() {
    try {
      this.engineOsc?.stop();
      this.ctx?.close();
    } catch {
      // Ignore
    }
    this.ctx = null;
    this.started = false;
  }
}

export default function CircuitGameModal({
  initialCircuitId,
  onClose,
}: CircuitGameModalProps) {
  const initialIdx = Math.max(
    0,
    CIRCUITS.findIndex((c) => c.id === initialCircuitId)
  );

  const [circuitIdx, setCircuitIdx] = useState(initialIdx);
  const [runSeed, setRunSeed] = useState(0);
  const [soundOn, setSoundOn] = useState(true);
  const [showRacingLine, setShowRacingLine] = useState(true);
  const [bestLapMs, setBestLapMs] = useState<number | null>(null);
  const [finishSummary, setFinishSummary] = useState<FinishSummary | null>(null);

  const [hud, setHud] = useState<LiveGameHud>({
    phase: "countdown",
    countdownNum: 3,
    speedKmh: 0,
    gear: 1,
    lapTimeMs: 0,
    progress: 0,
    rivalProgress: 0,
    rank: 1,
    gapSeconds: 0,
    spinRisk: 0,
    isSpinning: false,
    spinCountdown: 0,
    needBrake: false,
    apexBanner: null,
    accelPressed: false,
    brakePressed: false,
  });

  const mountRef = useRef<HTMLDivElement | null>(null);
  const accelRef = useRef(false);
  const brakeRef = useRef(false);
  const showRacingLineRef = useRef(true);
  const audioRef = useRef<SimpleRacingAudio | null>(null);

  useEffect(() => {
    showRacingLineRef.current = showRacingLine;
  }, [showRacingLine]);

  const activeCircuit = CIRCUITS[circuitIdx] ?? CIRCUITS[0];
  const activeCarMeta = CIRCUIT_CAR_MAP[activeCircuit.id] ?? CIRCUIT_CAR_MAP.bmw;

  const minimap = useMemo(() => {
    const pts = activeCircuit.points;
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (const [x, , z] of pts) {
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (z < minZ) minZ = z;
      if (z > maxZ) maxZ = z;
    }
    const span = Math.max(maxX - minX, maxZ - minZ, 1);
    const pad = 10;
    const scale = (100 - pad * 2) / span;
    const offsetX = (100 - (maxX - minX) * scale) / 2;
    const offsetY = (100 - (maxZ - minZ) * scale) / 2;

    const mapped = pts.map(
      ([x, , z]) =>
        [offsetX + (x - minX) * scale, offsetY + (z - minZ) * scale] as [
          number,
          number,
        ]
    );
    const pathD =
      mapped
        .map(
          ([x, y], i) => `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`
        )
        .join(" ") + " Z";
    return { pathD, mapped };
  }, [activeCircuit]);

  const getMinimapDot = (prog: number): [number, number] => {
    const safeProg = ((prog % 1) + 1) % 1;
    const idx = Math.floor(safeProg * minimap.mapped.length) % minimap.mapped.length;
    return minimap.mapped[idx] ?? [50, 50];
  };

  const restartRun = useCallback(() => {
    accelRef.current = false;
    brakeRef.current = false;
    setFinishSummary(null);
    setRunSeed((s) => s + 1);
  }, []);

  useEffect(() => {
    setBestLapMs(readBestLapMs(activeCircuit.id));
  }, [activeCircuit.id]);

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, []);

  useEffect(() => {
    const audio = new SimpleRacingAudio();
    audio.setEnabled(soundOn);
    audioRef.current = audio;
    return () => {
      audio.dispose();
      audioRef.current = null;
    };
  }, []);

  useEffect(() => {
    audioRef.current?.setEnabled(soundOn);
  }, [soundOn]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === "Escape") {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.code === "KeyR") {
        e.preventDefault();
        restartRun();
        return;
      }
      if (e.code === "ArrowUp" || e.code === "KeyW" || e.code === "Space") {
        e.preventDefault();
        audioRef.current?.ensureStarted();
        accelRef.current = true;
      }
      if (
        e.code === "ArrowDown" ||
        e.code === "KeyS" ||
        e.code === "ShiftLeft" ||
        e.code === "ShiftRight"
      ) {
        e.preventDefault();
        audioRef.current?.ensureStarted();
        brakeRef.current = true;
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === "ArrowUp" || e.code === "KeyW" || e.code === "Space") {
        accelRef.current = false;
      }
      if (
        e.code === "ArrowDown" ||
        e.code === "KeyS" ||
        e.code === "ShiftLeft" ||
        e.code === "ShiftRight"
      ) {
        brakeRef.current = false;
      }
    };
    const onBlur = () => {
      accelRef.current = false;
      brakeRef.current = false;
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
    };
  }, [onClose, restartRun]);

  // =========================================================================
  // MAIN REAL-SCALE 3D CIRCUIT & DYNAMIC RACING LINE ENGINE
  // =========================================================================
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xcde8f9);
    scene.fog = new THREE.Fog(0xd8ecfc, 175, 760);

    const camera = new THREE.PerspectiveCamera(50, width / height, 0.35, 2200);
    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: "high-performance",
    });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmrem.dispose();

    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    // Vivid daylight sky dome + warm motorsport sun
    const skyDome = createDaylightSkyDome();
    scene.add(skyDome);

    scene.add(new THREE.HemisphereLight(0xdbeafe, 0x3f6e47, 0.95));
    const sunLight = new THREE.DirectionalLight(0xfffbeb, 1.55);
    sunLight.position.set(28, 48, 22);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.set(1024, 1024);
    sunLight.shadow.camera.near = 2;
    sunLight.shadow.camera.far = 140;
    sunLight.shadow.camera.left = -28;
    sunLight.shadow.camera.right = 28;
    sunLight.shadow.camera.top = 28;
    sunLight.shadow.camera.bottom = -28;
    sunLight.shadow.bias = -0.0005;
    scene.add(sunLight);
    scene.add(sunLight.target);

    // 1) Smoothed 1:1 Real-Meter GPS Circuit Curve (ZERO folded hairpins!)
    const curve = buildSmoothedCircuitCurve(activeCircuit.points);
    const trueTrackLengthM = curve.getLength();

    // 2) Precompute Smoothed Curvature, Safe Speed & Real Out-In-Out Racing Line!
    const SAMPLES = 400;
    const rawCurv = new Float32Array(SAMPLES);
    const rawSign = new Float32Array(SAMPLES);
    for (let i = 0; i < SAMPLES; i++) {
      const tPrev = ((i - 3 + SAMPLES) % SAMPLES) / SAMPLES;
      const tNext = ((i + 3) % SAMPLES) / SAMPLES;
      const vPrev = curve.getTangentAt(tPrev);
      const vNext = curve.getTangentAt(tNext);
      const dot = Math.max(-1, Math.min(1, vPrev.x * vNext.x + vPrev.z * vNext.z));
      rawCurv[i] = Math.acos(dot);
      rawSign[i] = vPrev.x * vNext.z - vPrev.z * vNext.x;
    }

    const carPhysics = activeCarMeta.physics;
    const safeSpeedTable = new Float32Array(SAMPLES);
    const turnSignTable = new Float32Array(SAMPLES);
    const apexOffsetTable = new Float32Array(SAMPLES); // Smooth out-in-out lateral offset!

    const wKernel = [0.08, 0.16, 0.24, 0.16, 0.08]; // normalized below
    for (let i = 0; i < SAMPLES; i++) {
      let cSum = 0;
      let sSum = 0;
      let wTot = 0;
      for (let k = -2; k <= 2; k++) {
        const idx = (i + k + SAMPLES) % SAMPLES;
        const wk = wKernel[k + 2];
        cSum += rawCurv[idx] * wk;
        sSum += rawSign[idx] * wk;
        wTot += wk;
      }
      cSum /= wTot;
      sSum /= wTot;

      const normCurv = Math.max(0, cSum - 0.045);
      const baseSafeKmh = Math.max(82, Math.min(carPhysics.topSpeedKmh, 295 / (1 + normCurv * 5.6)));
      const safeKmh = Math.min(carPhysics.topSpeedKmh, baseSafeKmh * carPhysics.cornerGripMult);
      safeSpeedTable[i] = safeKmh;
      turnSignTable[i] = sSum;

      // Real racing line shifts toward the INSIDE apex curb on corners!
      const apexStrength = Math.max(0, Math.min(1, (220 - safeKmh) / 130));
      const insideDir = sSum >= 0 ? -1 : 1; // right turn -> right apex, left turn -> left apex
      apexOffsetTable[i] = insideDir * apexStrength * (ROAD_HALF_WIDTH * 0.44);
    }

    // Backward-propagated exact kinematic braking envelope (v_allow[i] = sqrt(v[i+1]^2 + 2*a_brake*ds))
    // Matches each real car's true 100-0m braking distance to the 150m/100m/50m boards!
    const stepDistM = trueTrackLengthM / SAMPLES;
    const optimalSpeedTable = new Float32Array(safeSpeedTable);
    for (let pass = 0; pass < 2; pass++) {
      for (let i = SAMPLES - 1; i >= 0; i--) {
        const nextIdx = (i + 1) % SAMPLES;
        const nextKmh = optimalSpeedTable[nextIdx];
        const vNextMs = nextKmh / 3.6;
        const decelMs2 = getVehicleBrakingDecelMs2(carPhysics, nextKmh);
        const vAllowedKmh = Math.sqrt(vNextMs * vNextMs + 2 * decelMs2 * stepDistM) * 3.6;
        if (vAllowedKmh < optimalSpeedTable[i]) {
          optimalSpeedTable[i] = vAllowedKmh;
        }
      }
    }

    // Extra smooth pass on apexOffsetTable so car sweeps gracefully out-in-out!
    const smoothApex = new Float32Array(SAMPLES);
    for (let i = 0; i < SAMPLES; i++) {
      let sum = 0;
      for (let k = -6; k <= 6; k++) {
        sum += apexOffsetTable[(i + k + SAMPLES) % SAMPLES];
      }
      smoothApex[i] = sum / 13;
    }

    const sampleTrackData = (distM: number) => {
      const wrapped = ((distM % trueTrackLengthM) + trueTrackLengthM) % trueTrackLengthM;
      const fIdx = (wrapped / trueTrackLengthM) * SAMPLES;
      const i0 = Math.floor(fIdx) % SAMPLES;
      const i1 = (i0 + 1) % SAMPLES;
      const frac = fIdx - Math.floor(fIdx);
      return {
        safeKmh: safeSpeedTable[i0] * (1 - frac) + safeSpeedTable[i1] * frac,
        optimalKmh: optimalSpeedTable[i0] * (1 - frac) + optimalSpeedTable[i1] * frac,
        turnSign: turnSignTable[i0] * (1 - frac) + turnSignTable[i1] * frac,
        apexOffset: smoothApex[i0] * (1 - frac) + smoothApex[i1] * frac,
      };
    };

    // 3) Lush Sculpted Green Circuit Grass Terrain (Zero broken voids or z-fighting!)
    const elevSamples = curve.getSpacedPoints(260);
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (const p of elevSamples) {
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.z < minZ) minZ = p.z;
      if (p.z > maxZ) maxZ = p.z;
    }
    const terrainMargin = 280;
    const tW = maxX - minX + terrainMargin * 2;
    const tD = maxZ - minZ + terrainMargin * 2;
    const tCX = (minX + maxX) / 2;
    const tCZ = (minZ + maxZ) / 2;

    const terrainSegs = 96;
    const terrainGeo = new THREE.PlaneGeometry(tW, tD, terrainSegs, terrainSegs);
    terrainGeo.rotateX(-Math.PI / 2);
    const tPos = terrainGeo.attributes.position;
    for (let i = 0; i < tPos.count; i++) {
      const wx = tPos.getX(i) + tCX;
      const wz = tPos.getZ(i) + tCZ;

      let minDistSq = Infinity;
      let nearestY = 0;
      let wSum = 0;
      let ySum = 0;
      for (let k = 0; k < elevSamples.length; k++) {
        const sp = elevSamples[k];
        const dx = wx - sp.x;
        const dz = wz - sp.z;
        const dSq = dx * dx + dz * dz;
        if (dSq < minDistSq) {
          minDistSq = dSq;
          nearestY = sp.y;
        }
        const w = 1 / (dSq + 450);
        wSum += w;
        ySum += sp.y * w;
      }
      const dist = Math.sqrt(minDistSq);
      const smoothY = ySum / wSum;
      // Blend smoothly from exact road-bed clearance right under the asphalt to scenic rolling green hills!
      let finalY: number;
      if (dist < ROAD_HALF_WIDTH + 6) {
        finalY = nearestY - 0.72;
      } else if (dist < ROAD_HALF_WIDTH + 28) {
        const f = (dist - (ROAD_HALF_WIDTH + 6)) / 22;
        finalY = (nearestY - 0.72) * (1 - f) + (smoothY - 0.45) * f;
      } else {
        const hill =
          Math.sin(wx * 0.014) * Math.cos(wz * 0.014) * 6.5 +
          Math.sin(wx * 0.007 + wz * 0.009) * 5.0;
        const hillWeight = Math.min(1, (dist - (ROAD_HALF_WIDTH + 28)) / 70);
        finalY = smoothY - 0.45 + hill * hillWeight;
      }
      tPos.setXYZ(i, wx, finalY, wz);
    }
    terrainGeo.computeVertexNormals();

    const grassTex = createCircuitGrassTexture();
    const terrainMat = new THREE.MeshStandardMaterial({
      map: grassTex ?? undefined,
      color: 0xffffff,
      roughness: 0.94,
      metalness: 0.0,
      envMapIntensity: 0.15,
    });
    const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
    terrainMesh.receiveShadow = true;
    scene.add(terrainMesh);

    // 4) Wide Seamless 17m FIA Raceway Deck with Sloped Embankment Skirt (ZERO floating gaps!)
    const roadSegs = 560;
    const roadPositions: number[] = [];
    const roadUvs: number[] = [];
    const roadIndices: number[] = [];
    const deckYOffset = 0.25;
    const skirtDepth = 2.4;
    const vRepeat = Math.max(80, Math.round(trueTrackLengthM / 12));

    for (let i = 0; i <= roadSegs; i++) {
      const t = i / roadSegs;
      const pt = curve.getPointAt(t % 1);
      const tan = curve.getTangentAt(t % 1);
      const right = new THREE.Vector3(-tan.z, 0, tan.x).normalize();

      const lx = pt.x - right.x * ROAD_HALF_WIDTH;
      const lz = pt.z - right.z * ROAD_HALF_WIDTH;
      const rx = pt.x + right.x * ROAD_HALF_WIDTH;
      const rz = pt.z + right.z * ROAD_HALF_WIDTH;
      const lOutX = pt.x - right.x * (ROAD_HALF_WIDTH + 1.8);
      const lOutZ = pt.z - right.z * (ROAD_HALF_WIDTH + 1.8);
      const rOutX = pt.x + right.x * (ROAD_HALF_WIDTH + 1.8);
      const rOutZ = pt.z + right.z * (ROAD_HALF_WIDTH + 1.8);

      const topY = pt.y + deckYOffset;
      const botY = topY - skirtDepth;

      roadPositions.push(
        lOutX, botY, lOutZ,
        lx, topY, lz,
        rx, topY, rz,
        rOutX, botY, rOutZ
      );
      const vCoord = t * vRepeat;
      roadUvs.push(0, vCoord, 0, vCoord, 1, vCoord, 1, vCoord);

      if (i < roadSegs) {
        const a = i * 4;
        const b = (i + 1) * 4;
        // Top asphalt deck (+Y normal)
        roadIndices.push(a + 1, a + 2, b + 1, a + 2, b + 2, b + 1);
        // Sloped embankment skirts plunging smoothly into the grass
        roadIndices.push(a, a + 1, b, a + 1, b + 1, b);
        roadIndices.push(a + 2, a + 3, b + 2, a + 3, b + 3, b + 2);
      }
    }

    const roadGeo = new THREE.BufferGeometry();
    roadGeo.setAttribute("position", new THREE.Float32BufferAttribute(roadPositions, 3));
    roadGeo.setAttribute("uv", new THREE.Float32BufferAttribute(roadUvs, 2));
    roadGeo.setIndex(roadIndices);
    roadGeo.computeVertexNormals();

    const tarmacTextures = createProRacewayTextures();
    const roadMat = new THREE.MeshStandardMaterial({
      map: tarmacTextures?.map ?? undefined,
      roughnessMap: tarmacTextures?.roughnessMap ?? undefined,
      bumpMap: tarmacTextures?.bumpMap ?? undefined,
      bumpScale: 0.08,
      color: 0xffffff,
      roughness: 1.0,
      metalness: 0.02,
      envMapIntensity: 0.22,
      side: THREE.DoubleSide,
    });
    const roadMesh = new THREE.Mesh(roadGeo, roadMat);
    roadMesh.receiveShadow = true;
    scene.add(roadMesh);

    // 5) Refined Translucent Chevron Motorsport Racing Line Guide (Toggleable ON/OFF!)
    const lineSegs = SAMPLES;
    const linePositions = new Float32Array((lineSegs + 1) * 2 * 3);
    const lineUvs = new Float32Array((lineSegs + 1) * 2 * 2);
    const lineColors = new Float32Array((lineSegs + 1) * 2 * 3);
    const lineIndices: number[] = [];
    const lineHalfW = 0.56;
    const lineVRepeat = Math.max(90, Math.round(trueTrackLengthM / 7.5));

    for (let i = 0; i <= lineSegs; i++) {
      const idx = i % lineSegs;
      const t = idx / lineSegs;
      const pt = curve.getPointAt(t);
      const tan = curve.getTangentAt(t);
      const right = new THREE.Vector3(-tan.z, 0, tan.x).normalize();
      const apex = smoothApex[idx];
      const cx = pt.x + right.x * apex;
      const cz = pt.z + right.z * apex;
      const cy = pt.y + deckYOffset + 0.055;

      const base = i * 6;
      linePositions[base] = cx - right.x * lineHalfW;
      linePositions[base + 1] = cy;
      linePositions[base + 2] = cz - right.z * lineHalfW;
      linePositions[base + 3] = cx + right.x * lineHalfW;
      linePositions[base + 4] = cy;
      linePositions[base + 5] = cz + right.z * lineHalfW;

      const uvBase = i * 4;
      const vCoord = (i / lineSegs) * lineVRepeat;
      lineUvs[uvBase] = 0;
      lineUvs[uvBase + 1] = vCoord;
      lineUvs[uvBase + 2] = 1;
      lineUvs[uvBase + 3] = vCoord;

      lineColors[base] = 0.2;
      lineColors[base + 1] = 0.9;
      lineColors[base + 2] = 0.5;
      lineColors[base + 3] = 0.2;
      lineColors[base + 4] = 0.9;
      lineColors[base + 5] = 0.5;

      if (i < lineSegs) {
        const a = i * 2;
        const b = (i + 1) * 2;
        lineIndices.push(a, a + 1, b, a + 1, b + 1, b);
      }
    }

    const racingLineGeo = new THREE.BufferGeometry();
    racingLineGeo.setAttribute("position", new THREE.BufferAttribute(linePositions, 3));
    racingLineGeo.setAttribute("uv", new THREE.BufferAttribute(lineUvs, 2));
    const lineColorAttr = new THREE.BufferAttribute(lineColors, 3);
    racingLineGeo.setAttribute("color", lineColorAttr);
    racingLineGeo.setIndex(lineIndices);

    const racingLineAlphaTex = createRacingLineAlphaTexture();
    const racingLineMat = new THREE.MeshBasicMaterial({
      vertexColors: true,
      alphaMap: racingLineAlphaTex ?? undefined,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    });
    const racingLineMesh = new THREE.Mesh(racingLineGeo, racingLineMat);
    racingLineMesh.visible = showRacingLineRef.current;
    scene.add(racingLineMesh);

    // 6) Non-Clipping Trackside Props + Braking Distance Boards (150/100/50m) + Trees & Grandstand!
    //    Compute exact 2D distance to every centerline segment so NO building, board, or tree EVER touches the asphalt!
    const clearancePts = curve.getSpacedPoints(360);
    const distSqToTrackCenterline = (wx: number, wz: number): number => {
      let minDistSq = Infinity;
      for (let k = 0; k < clearancePts.length - 1; k++) {
        const a = clearancePts[k];
        const b = clearancePts[k + 1];
        const abx = b.x - a.x;
        const abz = b.z - a.z;
        const abLenSq = abx * abx + abz * abz;
        let t = 0;
        if (abLenSq > 1e-6) {
          t = Math.max(0, Math.min(1, ((wx - a.x) * abx + (wz - a.z) * abz) / abLenSq));
        }
        const px = a.x + t * abx;
        const pz = a.z + t * abz;
        const dx = wx - px;
        const dz = wz - pz;
        const dSq = dx * dx + dz * dz;
        if (dSq < minDistSq) minDistSq = dSq;
      }
      return minDistSq;
    };

    const isFarEnoughFromTrack = (wx: number, wz: number, minDist: number): boolean => {
      return distSqToTrackCenterline(wx, wz) >= minDist * minDist;
    };

    // Check every sample point across a rotated rectangular building footprint!
    const isFootprintClearOfTrack = (
      cx: number,
      cz: number,
      rightVec: THREE.Vector3,
      forwardVec: THREE.Vector3,
      halfW: number,
      halfL: number,
      minDistFromCenterline: number
    ): boolean => {
      const uSteps = [-1, 0, 1];
      const vSteps = [-1, -0.66, -0.33, 0, 0.33, 0.66, 1];
      for (const u of uSteps) {
        for (const v of vSteps) {
          const px = cx + rightVec.x * (u * halfW) + forwardVec.x * (v * halfL);
          const pz = cz + rightVec.z * (u * halfW) + forwardVec.z * (v * halfL);
          if (!isFarEnoughFromTrack(px, pz, minDistFromCenterline)) {
            return false;
          }
        }
      }
      return true;
    };

    // Layered 3-Tier Motorsport Pines + Trackside FIA Armco Guardrails & Corner Tire Barriers!
    const treeTrunkGeo = new THREE.CylinderGeometry(0.32, 0.52, 3.0, 7);
    const treeCrownGeo = new THREE.ConeGeometry(3.2, 4.6, 8);
    const treeCrownMidGeo = new THREE.ConeGeometry(2.45, 4.2, 8);
    const treeCrownTopGeo = new THREE.ConeGeometry(1.55, 3.4, 8);
    const treeTrunkMat = new THREE.MeshStandardMaterial({ color: 0x4a3528, roughness: 0.92 });
    const treeCrownMat = new THREE.MeshStandardMaterial({ color: 0x1e4d3a, roughness: 0.88 });
    const treeCrownMidMat = new THREE.MeshStandardMaterial({ color: 0x265f47, roughness: 0.86 });
    const treeCrownTopMat = new THREE.MeshStandardMaterial({ color: 0x2f7255, roughness: 0.84 });

    const treePositions: THREE.Vector3[] = [];
    for (let i = 0; i < 170; i++) {
      const t = i / 170;
      const pt = curve.getPointAt(t);
      const tan = curve.getTangentAt(t);
      const right = new THREE.Vector3(-tan.z, 0, tan.x).normalize();
      for (const side of [-1, 1]) {
        const offset = ROAD_HALF_WIDTH + 19 + ((i * 19 + (side > 0 ? 7 : 0)) % 36);
        const tx = pt.x + right.x * side * offset;
        const tz = pt.z + right.z * side * offset;
        if (isFarEnoughFromTrack(tx, tz, ROAD_HALF_WIDTH + 14.5)) {
          treePositions.push(new THREE.Vector3(tx, pt.y - 0.35, tz));
        }
      }
    }

    const trunkInst = new THREE.InstancedMesh(treeTrunkGeo, treeTrunkMat, treePositions.length);
    const crownInst = new THREE.InstancedMesh(treeCrownGeo, treeCrownMat, treePositions.length);
    const crownMidInst = new THREE.InstancedMesh(treeCrownMidGeo, treeCrownMidMat, treePositions.length);
    const crownTopInst = new THREE.InstancedMesh(treeCrownTopGeo, treeCrownTopMat, treePositions.length);
    const dummy = new THREE.Object3D();
    treePositions.forEach((tp, idx) => {
      const s = 0.82 + ((idx * 37) % 11) * 0.065;
      const yaw = idx * 1.13;
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(s, s, s);

      dummy.position.set(tp.x, tp.y + 1.45 * s, tp.z);
      dummy.updateMatrix();
      trunkInst.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(tp.x, tp.y + 4.2 * s, tp.z);
      dummy.updateMatrix();
      crownInst.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(tp.x, tp.y + 6.4 * s, tp.z);
      dummy.updateMatrix();
      crownMidInst.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(tp.x, tp.y + 8.3 * s, tp.z);
      dummy.updateMatrix();
      crownTopInst.setMatrixAt(idx, dummy.matrix);
    });
    scene.add(trunkInst, crownInst, crownMidInst, crownTopInst);

    // Trackside FIA Armco Steel Guardrails, Corner Gravel Traps (자갈밭), Catch-Fencing & Tire Barriers!
    const barrierGeo = new THREE.BoxGeometry(0.45, 0.95, 5.2);
    const barrierRedMat = new THREE.MeshStandardMaterial({ color: 0xc81e32, roughness: 0.55, metalness: 0.1 });
    const barrierWhiteMat = new THREE.MeshStandardMaterial({ color: 0xe8edf3, roughness: 0.55, metalness: 0.1 });
    const armcoGeo = new THREE.BoxGeometry(0.18, 0.55, 6.2);
    const armcoMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.42, metalness: 0.72 });
    const fencePostGeo = new THREE.BoxGeometry(0.1, 2.7, 0.1);
    const fencePostMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.45, metalness: 0.7 });
    const gravelTex = createGravelTexture();
    const gravelPadGeo = new THREE.BoxGeometry(5.6, 0.16, 6.4);
    const gravelMat = new THREE.MeshStandardMaterial({
      map: gravelTex ?? undefined,
      color: 0xffffff,
      roughness: 0.96,
      metalness: 0.0,
    });

    const redBarriers: { pos: THREE.Vector3; yaw: number }[] = [];
    const whiteBarriers: { pos: THREE.Vector3; yaw: number }[] = [];
    const armcoSegments: { pos: THREE.Vector3; yaw: number }[] = [];
    const gravelPads: { pos: THREE.Vector3; yaw: number }[] = [];
    const fencePosts: { pos: THREE.Vector3; yaw: number }[] = [];

    const barrierSteps = 320;
    for (let i = 0; i < barrierSteps; i++) {
      const t = i / barrierSteps;
      const sampleIdx = Math.floor(t * SAMPLES) % SAMPLES;
      const pt = curve.getPointAt(t);
      const tan = curve.getTangentAt(t);
      const right = new THREE.Vector3(-tan.z, 0, tan.x).normalize();
      const yaw = Math.atan2(tan.x, tan.z);

      if (safeSpeedTable[sampleIdx] < 164) {
        // Sharp corner -> raked FIA gravel trap + alternating red/white tire barriers + catch-fence posts!
        const outsideSide = turnSignTable[sampleIdx] >= 0 ? 1 : -1;
        const gx = pt.x + right.x * outsideSide * (ROAD_HALF_WIDTH + 3.4);
        const gz = pt.z + right.z * outsideSide * (ROAD_HALF_WIDTH + 3.4);
        if (isFarEnoughFromTrack(gx, gz, ROAD_HALF_WIDTH + 2.4)) {
          gravelPads.push({ pos: new THREE.Vector3(gx, pt.y + deckYOffset - 0.12, gz), yaw });
        }

        const bx = pt.x + right.x * outsideSide * (ROAD_HALF_WIDTH + 6.4);
        const bz = pt.z + right.z * outsideSide * (ROAD_HALF_WIDTH + 6.4);
        if (isFarEnoughFromTrack(bx, bz, ROAD_HALF_WIDTH + 4.2)) {
          const entry = { pos: new THREE.Vector3(bx, pt.y + deckYOffset + 0.42, bz), yaw };
          if (i % 2 === 0) redBarriers.push(entry);
          else whiteBarriers.push(entry);

          const fx = pt.x + right.x * outsideSide * (ROAD_HALF_WIDTH + 7.2);
          const fz = pt.z + right.z * outsideSide * (ROAD_HALF_WIDTH + 7.2);
          if (i % 2 === 0 && isFarEnoughFromTrack(fx, fz, ROAD_HALF_WIDTH + 4.8)) {
            fencePosts.push({ pos: new THREE.Vector3(fx, pt.y + deckYOffset + 1.35, fz), yaw });
          }
        }
      } else if (i % 2 === 0) {
        // Fast section -> clean silver FIA Armco steel guardrails on wide edges!
        for (const side of [-1, 1]) {
          const ax = pt.x + right.x * side * (ROAD_HALF_WIDTH + 5.8);
          const az = pt.z + right.z * side * (ROAD_HALF_WIDTH + 5.8);
          if (isFarEnoughFromTrack(ax, az, ROAD_HALF_WIDTH + 4.4)) {
            armcoSegments.push({ pos: new THREE.Vector3(ax, pt.y + deckYOffset + 0.48, az), yaw });
          }
        }
      }
    }

    const gravelInst = new THREE.InstancedMesh(gravelPadGeo, gravelMat, Math.max(1, gravelPads.length));
    gravelInst.count = gravelPads.length;
    gravelInst.receiveShadow = true;
    gravelPads.forEach((b, idx) => {
      dummy.position.copy(b.pos);
      dummy.rotation.set(0, b.yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      gravelInst.setMatrixAt(idx, dummy.matrix);
    });

    const fencePostInst = new THREE.InstancedMesh(fencePostGeo, fencePostMat, Math.max(1, fencePosts.length));
    fencePostInst.count = fencePosts.length;
    fencePosts.forEach((b, idx) => {
      dummy.position.copy(b.pos);
      dummy.rotation.set(0, b.yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      fencePostInst.setMatrixAt(idx, dummy.matrix);
    });

    const redBarrierInst = new THREE.InstancedMesh(barrierGeo, barrierRedMat, Math.max(1, redBarriers.length));
    redBarrierInst.count = redBarriers.length;
    redBarriers.forEach((b, idx) => {
      dummy.position.copy(b.pos);
      dummy.rotation.set(0, b.yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      redBarrierInst.setMatrixAt(idx, dummy.matrix);
    });

    const whiteBarrierInst = new THREE.InstancedMesh(barrierGeo, barrierWhiteMat, Math.max(1, whiteBarriers.length));
    whiteBarrierInst.count = whiteBarriers.length;
    whiteBarriers.forEach((b, idx) => {
      dummy.position.copy(b.pos);
      dummy.rotation.set(0, b.yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      whiteBarrierInst.setMatrixAt(idx, dummy.matrix);
    });

    const armcoInst = new THREE.InstancedMesh(armcoGeo, armcoMat, Math.max(1, armcoSegments.length));
    armcoInst.count = armcoSegments.length;
    armcoSegments.forEach((b, idx) => {
      dummy.position.copy(b.pos);
      dummy.rotation.set(0, b.yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      armcoInst.setMatrixAt(idx, dummy.matrix);
    });
    scene.add(gravelInst, fencePostInst, redBarrierInst, whiteBarrierInst, armcoInst);

    // Braking Distance Boards (150m, 100m, 50m) automatically placed outside major corners!
    const boardTex150 = createDistanceBoardTexture(150);
    const boardTex100 = createDistanceBoardTexture(100);
    const boardTex50 = createDistanceBoardTexture(50);
    const boardGeo = new THREE.PlaneGeometry(2.6, 1.9);
    const boardPostGeo = new THREE.CylinderGeometry(0.08, 0.08, 1.5, 6);
    const boardPostMat = new THREE.MeshStandardMaterial({ color: 0x334155 });

    let lastBoardIdx = -40;
    for (let i = 15; i < SAMPLES - 10; i++) {
      if (safeSpeedTable[i] < 138 && safeSpeedTable[i - 1] >= 138 && i - lastBoardIdx > 22) {
        lastBoardIdx = i;
        const cornerDistM = (i / SAMPLES) * trueTrackLengthM;
        const outsideSide = turnSignTable[i] >= 0 ? 1 : -1;
        const boards: [number, THREE.CanvasTexture | null][] = [
          [110, boardTex150],
          [72, boardTex100],
          [36, boardTex50],
        ];
        for (const [beforeM, tex] of boards) {
          const bDist = (cornerDistM - beforeM + trueTrackLengthM) % trueTrackLengthM;
          const bt = bDist / trueTrackLengthM;
          const bp = curve.getPointAt(bt);
          const bTan = curve.getTangentAt(bt);
          const bRight = new THREE.Vector3(-bTan.z, 0, bTan.x).normalize();
          const bx = bp.x + bRight.x * outsideSide * (ROAD_HALF_WIDTH + 3.4);
          const bz = bp.z + bRight.z * outsideSide * (ROAD_HALF_WIDTH + 3.4);
          if (!isFarEnoughFromTrack(bx, bz, ROAD_HALF_WIDTH + 2.2)) continue;

          const bGroup = new THREE.Group();
          bGroup.position.set(bx, bp.y + deckYOffset, bz);
          bGroup.rotation.y = Math.atan2(-bTan.x, -bTan.z);

          const post = new THREE.Mesh(boardPostGeo, boardPostMat);
          post.position.y = 0.75;
          bGroup.add(post);

          const sign = new THREE.Mesh(
            boardGeo,
            new THREE.MeshBasicMaterial({ map: tex ?? undefined, side: THREE.DoubleSide })
          );
          sign.position.y = 2.05;
          bGroup.add(sign);
          scene.add(bGroup);
        }
      }
    }

    // Start / Finish Checkered Line + Pro Timing Gantry + Pit Grandstand!
    const startPt = curve.getPointAt(0);
    const startTan = curve.getTangentAt(0);
    const startRight = new THREE.Vector3(-startTan.z, 0, startTan.x).normalize();
    const startYaw = Math.atan2(startTan.x, startTan.z);

    const checkeredTex = createCheckeredTexture();
    const sfLineGeo = new THREE.PlaneGeometry(ROAD_HALF_WIDTH * 2, 3.2);
    sfLineGeo.rotateX(-Math.PI / 2);
    const sfLineMat = new THREE.MeshBasicMaterial({
      map: checkeredTex ?? undefined,
      color: 0xffffff,
    });
    const sfLine = new THREE.Mesh(sfLineGeo, sfLineMat);
    sfLine.position.set(startPt.x, startPt.y + deckYOffset + 0.05, startPt.z);
    sfLine.rotation.y = startYaw;
    scene.add(sfLine);

    const gantryMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.38, metalness: 0.65 });
    const gantryPillarGeo = new THREE.BoxGeometry(0.75, 7.8, 0.75);
    const gantrySpan = ROAD_HALF_WIDTH * 2 + 2.8;
    const gL = new THREE.Mesh(gantryPillarGeo, gantryMat);
    gL.position.set(
      startPt.x - startRight.x * (gantrySpan / 2),
      startPt.y + 3.9,
      startPt.z - startRight.z * (gantrySpan / 2)
    );
    const gR = new THREE.Mesh(gantryPillarGeo, gantryMat);
    gR.position.set(
      startPt.x + startRight.x * (gantrySpan / 2),
      startPt.y + 3.9,
      startPt.z + startRight.z * (gantrySpan / 2)
    );
    const crossBeamGeo = new THREE.BoxGeometry(gantrySpan + 1.0, 1.45, 0.9);
    const crossBeamMat = new THREE.MeshStandardMaterial({
      color: 0x111827,
      roughness: 0.35,
      metalness: 0.55,
    });
    const gantryGroup = new THREE.Group();
    gantryGroup.position.set(startPt.x, startPt.y + 7.4, startPt.z);
    gantryGroup.rotation.y = startYaw;
    gantryGroup.add(new THREE.Mesh(crossBeamGeo, crossBeamMat));
    // Circuit brand accent stripe + F1 start light pods across timing gantry!
    const accentStripeMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color(activeCircuit.accentHex).getHex(),
      roughness: 0.3,
      metalness: 0.3,
    });
    const accentStripe = new THREE.Mesh(new THREE.BoxGeometry(gantrySpan + 1.05, 0.28, 0.96), accentStripeMat);
    accentStripe.position.y = 0.52;
    gantryGroup.add(accentStripe);
    const podMat = new THREE.MeshStandardMaterial({ color: 0x020617, roughness: 0.4, metalness: 0.5 });
    for (let p = -2; p <= 2; p++) {
      const pod = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.95, 0.3), podMat);
      pod.position.set(p * 1.45, -1.05, 0.15);
      gantryGroup.add(pod);
    }
    scene.add(gL, gR, gantryGroup);

    // Modern Architectural Glass & Concrete Pit Complex beside Start/Finish!
    // Check the ENTIRE rotated footprint (all corners & edges) on both sides so it NEVER blocks any track!
    const standForward = new THREE.Vector3(startTan.x, 0, startTan.z).normalize();
    const standOffset = ROAD_HALF_WIDTH + 17;
    const standCandidates: Array<{ side: -1 | 1; halfL: number; baseL: number; roofL: number }> = [
      { side: -1, halfL: 23, baseL: 42, roofL: 44 },
      { side: 1, halfL: 23, baseL: 42, roofL: 44 },
      { side: -1, halfL: 16, baseL: 28, roofL: 30 },
      { side: 1, halfL: 16, baseL: 28, roofL: 30 },
    ];
    for (const cand of standCandidates) {
      const sx = startPt.x + startRight.x * cand.side * standOffset;
      const sz = startPt.z + startRight.z * cand.side * standOffset;
      if (isFootprintClearOfTrack(sx, sz, startRight, standForward, 8.2, cand.halfL, ROAD_HALF_WIDTH + 5.0)) {
        const standGroup = new THREE.Group();
        standGroup.position.set(sx, startPt.y, sz);
        standGroup.rotation.y = cand.side < 0 ? startYaw : startYaw + Math.PI;
        const concreteMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.78 });
        const paddockGlassMat = new THREE.MeshStandardMaterial({
          color: 0x0f172a,
          roughness: 0.12,
          metalness: 0.75,
          envMapIntensity: 0.85,
        });
        const darkSteelMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.42, metalness: 0.6 });

        const standBase = new THREE.Mesh(new THREE.BoxGeometry(10, 7.2, cand.baseL), concreteMat);
        standBase.position.y = 3.6;
        // Upper VIP paddock lounge dark glass facade
        const vipGlass = new THREE.Mesh(new THREE.BoxGeometry(0.3, 2.5, cand.baseL - 1.5), paddockGlassMat);
        vipGlass.position.set(-5.05, 5.2, 0);
        // Lower pit garage recessed dark bays
        const garageRecess = new THREE.Mesh(new THREE.BoxGeometry(0.35, 3.1, cand.baseL - 2.0), darkSteelMat);
        garageRecess.position.set(-4.95, 1.65, 0);
        // Cantilevered motorsport steel roof canopy + circuit brand color fascia
        const standRoof = new THREE.Mesh(new THREE.BoxGeometry(13.5, 0.75, cand.roofL), darkSteelMat);
        standRoof.position.set(-1.3, 8.6, 0);
        const roofAccent = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.45, cand.roofL), accentStripeMat);
        roofAccent.position.set(-8.1, 8.6, 0);

        standGroup.add(standBase, vipGlass, garageRecess, standRoof, roofAccent);
        scene.add(standGroup);
        break;
      }
    }

    // 7) Build Player Car & Pro Pace Car (real 1:1 meter cars with Showroom-grade brake LEDs & wheel steering!)
    const playerContainer = new THREE.Group();
    const playerHolder = new THREE.Group();
    const playerCarMesh = createBrandCarMesh(
      activeCarMeta.type,
      activeCarMeta.leadColor,
      activeCarMeta.rimColors[0],
      activeCarMeta.lengthMeters,
      { enableBrakeBounceLight: true }
    );
    playerHolder.add(playerCarMesh);
    playerContainer.add(playerHolder);
    scene.add(playerContainer);

    const rivalContainer = new THREE.Group();
    const rivalHolder = new THREE.Group();
    const rivalCarMesh = createBrandCarMesh(
      activeCarMeta.type,
      activeCarMeta.chaseColors[0],
      activeCarMeta.rimColors[1],
      activeCarMeta.lengthMeters
    );
    rivalHolder.add(rivalCarMesh);
    rivalContainer.add(rivalHolder);
    scene.add(rivalContainer);

    // 8) Lightweight Tire Smoke Particle Pool (drifting / hard braking / spin-out feedback!)
    const SMOKE_COUNT = 36;
    const smokeGeo = new THREE.SphereGeometry(0.55, 8, 6);
    const smokePool: {
      mesh: THREE.Mesh;
      mat: THREE.MeshBasicMaterial;
      life: number;
      maxLife: number;
      vel: THREE.Vector3;
    }[] = [];
    for (let i = 0; i < SMOKE_COUNT; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xe2e8f0,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(smokeGeo, mat);
      mesh.visible = false;
      scene.add(mesh);
      smokePool.push({ mesh, mat, life: 0, maxLife: 0.65, vel: new THREE.Vector3() });
    }
    let smokeCursor = 0;
    const spawnSmoke = (origin: THREE.Vector3, intensity: number) => {
      const p = smokePool[smokeCursor];
      smokeCursor = (smokeCursor + 1) % SMOKE_COUNT;
      p.mesh.position.set(
        origin.x + (Math.random() - 0.5) * 1.4,
        origin.y + 0.25,
        origin.z + (Math.random() - 0.5) * 1.4
      );
      p.mesh.scale.setScalar(0.55 + Math.random() * 0.4);
      p.mesh.visible = true;
      p.life = p.maxLife;
      p.mat.opacity = Math.min(0.6, 0.28 + intensity * 0.35);
      p.vel.set((Math.random() - 0.5) * 2.2, 1.8 + Math.random() * 1.5, (Math.random() - 0.5) * 2.2);
    };

    // --- Game Physics State ---
    let phase: GamePhase = "countdown";
    let countdownTimer = 3.0;
    let lapTimeMs = 0;

    let playerDistM = 0;
    let playerSpeedKmh = 0;
    let playerLatM = -2.4;
    let playerBodyRoll = 0;
    let playerPitch = 0;
    let spinRisk = 0;
    let isSpinning = false;
    let spinTimer = 0;
    let spinYawAccum = 0;
    let spinOutSign = 1;
    let spinLateralOffset = 0;
    let graceTimer = 0;
    let inCornerFlag = false;
    let cornerSpunFlag = false;
    let cornerEntryBestRatio = 0;
    let apexBanner: string | null = null;
    let apexBannerTimer = 0;
    let playerLatVel = 0;
    let rivalLatVel = 0;
    let spinCount = 0;
    let perfectCount = 0;
    let smokeCooldown = 0;

    let rivalDistM = 0;
    let rivalSpeedKmh = 0;
    let rivalLatM = 2.4;
    let rivalBodyRoll = 0;
    let rivalPitch = 0;
    let rivalIsBraking = false;
    let rivalFinishedTimeMs: number | null = null;

    const upVec = new THREE.Vector3(0, 1, 0);
    const lookMat = new THREE.Matrix4();
    const pPos = new THREE.Vector3();
    const pNext = new THREE.Vector3();
    const rPos = new THREE.Vector3();
    const rNext = new THREE.Vector3();
    const latVec = new THREE.Vector3();
    const forwardVec = new THREE.Vector3();
    const desiredCamPos = new THREE.Vector3();
    const desiredLook = new THREE.Vector3();
    const camLookTarget = new THREE.Vector3();

    // Update dynamic colored racing line colors based on current player speed!
    const updateDynamicRacingLine = () => {
      const pIdx = Math.floor(
        (((playerDistM % trueTrackLengthM) + trueTrackLengthM) % trueTrackLengthM / trueTrackLengthM) *
          lineSegs
      );
      for (let i = 0; i <= lineSegs; i++) {
        const idx = i % lineSegs;
        let aheadSteps = idx - pIdx;
        if (aheadSteps < 0) aheadSteps += lineSegs;
        const aheadM = (aheadSteps / lineSegs) * trueTrackLengthM;

        let r = 0.85;
        let g = 0.9;
        let b = 0.96;

        if (aheadM <= 290) {
          const optHere = optimalSpeedTable[idx];
          const diff = playerSpeedKmh - optHere;
          if (diff > 4 && optHere < carPhysics.topSpeedKmh - 12) {
            // Neon Crimson Red = REAL KINEMATIC BRAKE ZONE!
            r = 0.98;
            g = 0.16;
            b = 0.28;
          } else if (diff > -14 && optHere < carPhysics.topSpeedKmh - 16) {
            // Amber Yellow = Prepare / Feather throttle
            r = 0.98;
            g = 0.75;
            b = 0.12;
          } else {
            // Vivid Emerald Green = Full Throttle!
            r = 0.12;
            g = 0.88;
            b = 0.52;
          }
        }

        const base = i * 6;
        lineColors[base] = r;
        lineColors[base + 1] = g;
        lineColors[base + 2] = b;
        lineColors[base + 3] = r;
        lineColors[base + 4] = g;
        lineColors[base + 5] = b;
      }
      lineColorAttr.needsUpdate = true;
    };

    // Place cars & camera cleanly on starting grid!
    const initGrid = () => {
      const sp = curve.getPointAt(0);
      const sn = curve.getPointAt(5 / trueTrackLengthM);
      latVec.set(-(sn.z - sp.z), 0, sn.x - sp.x).normalize();

      pPos.set(sp.x + latVec.x * playerLatM, sp.y + deckYOffset, sp.z + latVec.z * playerLatM);
      pNext.set(sn.x + latVec.x * playerLatM, sn.y + deckYOffset, sn.z + latVec.z * playerLatM);
      playerContainer.position.copy(pPos);
      lookMat.lookAt(pNext, pPos, upVec);
      playerContainer.quaternion.setFromRotationMatrix(lookMat);

      rPos.set(sp.x + latVec.x * rivalLatM, sp.y + deckYOffset, sp.z + latVec.z * rivalLatM);
      rNext.set(sn.x + latVec.x * rivalLatM, sn.y + deckYOffset, sn.z + latVec.z * rivalLatM);
      rivalContainer.position.copy(rPos);
      lookMat.lookAt(rNext, rPos, upVec);
      rivalContainer.quaternion.setFromRotationMatrix(lookMat);

      forwardVec.subVectors(pNext, pPos).normalize();
      camera.position
        .copy(pPos)
        .addScaledVector(forwardVec, -9.8)
        .add(new THREE.Vector3(0, 3.3, 0));
      camLookTarget
        .copy(pPos)
        .addScaledVector(forwardVec, 16)
        .add(new THREE.Vector3(0, 1.1, 0));
      camera.lookAt(camLookTarget);
      updateDynamicRacingLine();
    };
    initGrid();

    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = entry.contentRect.width;
        const h = entry.contentRect.height;
        if (w > 0 && h > 0) {
          camera.aspect = w / h;
          camera.updateProjectionMatrix();
          renderer.setSize(w, h);
        }
      }
    });
    resizeObserver.observe(container);

    let animId = 0;
    let prevTime = performance.now();
    let lastHudSync = 0;

    const animate = () => {
      animId = requestAnimationFrame(animate);
      const now = performance.now();
      const dt = Math.min(0.05, (now - prevTime) / 1000);
      prevTime = now;

      const accel = accelRef.current;
      const brake = brakeRef.current;

      if (phase === "countdown") {
        countdownTimer -= dt;
        if (countdownTimer <= 0) {
          phase = "racing";
          countdownTimer = 0;
        }
      } else if (phase === "racing") {
        lapTimeMs += dt * 1000;
        if (graceTimer > 0) graceTimer = Math.max(0, graceTimer - dt);
        if (apexBannerTimer > 0) {
          apexBannerTimer = Math.max(0, apexBannerTimer - dt);
          if (apexBannerTimer === 0) apexBanner = null;
        }

        const { safeKmh, turnSign, apexOffset } = sampleTrackData(playerDistM);

        if (isSpinning) {
          spinTimer -= dt;
          playerSpeedKmh = Math.max(25, playerSpeedKmh - 145 * dt);
          playerDistM += (playerSpeedKmh / 3.6) * GAME_SPEED_MULT * dt * 0.42;
          spinYawAccum += dt * 8.6 * spinOutSign;
          const slideTarget = spinOutSign * 9.5;
          spinLateralOffset += (slideTarget - spinLateralOffset) * Math.min(1, dt * 4.5);

          smokeCooldown -= dt;
          if (smokeCooldown <= 0) {
            spawnSmoke(pPos, 1.0);
            smokeCooldown = 0.045;
          }

          if (spinTimer <= 0) {
            isSpinning = false;
            spinTimer = 0;
            spinYawAccum = 0;
            spinLateralOffset = 0;
            spinRisk = 0;
            playerSpeedKmh = 60;
            graceTimer = 1.2;
          }
        } else {
          // Smooth out-in-out auto-steering racing line!
          const desiredLat =
            playerDistM < 45 ? -2.4 : apexOffset - 0.85;
          const prevPlayerLat = playerLatM;
          playerLatM += (desiredLat - playerLatM) * Math.min(1, dt * 2.4);
          playerLatVel = (playerLatM - prevPlayerLat) / Math.max(0.001, dt);

          // Real-world per-vehicle longitudinal physics (0-100, 0-200, aero drag, regen/engine brake & real G braking!)
          playerSpeedKmh = stepVehicleLongitudinalPhysics(
            playerSpeedKmh,
            accel,
            brake,
            carPhysics,
            dt
          );

          playerDistM += (playerSpeedKmh / 3.6) * GAME_SPEED_MULT * dt;

          // Tire smoke on hard braking or high corner slip
          smokeCooldown -= dt;
          if (((brake && playerSpeedKmh > 95) || spinRisk > 0.5) && smokeCooldown <= 0) {
            spawnSmoke(pPos, Math.max(0.4, spinRisk));
            smokeCooldown = 0.065;
          }

          // Corner Grip & Hardcore Spin-Out Check (tight pro grip limit!)
          const isRealCorner = safeKmh < 196;
          const excessKmh = playerSpeedKmh - safeKmh;
          if (isRealCorner && graceTimer <= 0 && excessKmh > 8) {
            const climbRate = (excessKmh - 6) / 14;
            spinRisk = Math.min(1, spinRisk + climbRate * dt);
            if (spinRisk >= 1) {
              isSpinning = true;
              spinTimer = 2.2;
              spinYawAccum = 0;
              spinOutSign = turnSign >= 0 ? 1 : -1;
              spinCount += 1;
              cornerSpunFlag = true;
              apexBanner = null;
            }
          } else {
            spinRisk = Math.max(0, spinRisk - 1.35 * dt);
          }

          // PERFECT APEX Detection (carry 90-112% corner speed cleanly — pure motorsport skill callout!)
          if (safeKmh < 156) {
            if (!inCornerFlag) {
              inCornerFlag = true;
              cornerSpunFlag = false;
              cornerEntryBestRatio = 0;
            }
            const ratio = playerSpeedKmh / Math.max(60, safeKmh);
            if (ratio <= 1.12 && ratio > cornerEntryBestRatio) {
              cornerEntryBestRatio = ratio;
            }
          } else if (inCornerFlag) {
            inCornerFlag = false;
            if (!cornerSpunFlag && cornerEntryBestRatio >= 0.9) {
              perfectCount += 1;
              apexBanner = "PERFECT APEX!";
              apexBannerTimer = 1.25;
              audioRef.current?.playApexChime();
            }
          }
        }

        // Pro Pace Car (Uses the EXACT same real-world vehicle physics & kinematic braking envelope!)
        const rivalHere = sampleTrackData(rivalDistM);
        const rivalAhead = sampleTrackData(rivalDistM + 8);
        const rivalTargetKmh = Math.min(
          carPhysics.topSpeedKmh,
          Math.min(rivalHere.optimalKmh, rivalAhead.optimalKmh) * 1.015
        );
        const rivalNeedBrake = rivalSpeedKmh > rivalTargetKmh + 2.5;
        const rivalNeedAccel = !rivalNeedBrake && rivalSpeedKmh < rivalTargetKmh - 0.5;
        rivalSpeedKmh = stepVehicleLongitudinalPhysics(
          rivalSpeedKmh,
          rivalNeedAccel,
          rivalNeedBrake,
          carPhysics,
          dt
        );
        rivalIsBraking = rivalNeedBrake;
        rivalDistM += (rivalSpeedKmh / 3.6) * GAME_SPEED_MULT * dt;
        const desiredRivalLat =
          rivalDistM < 45 ? 2.4 : rivalHere.apexOffset + 1.85;
        const prevRivalLat = rivalLatM;
        rivalLatM += (desiredRivalLat - rivalLatM) * Math.min(1, dt * 2.5);
        rivalLatVel = (rivalLatM - prevRivalLat) / Math.max(0.001, dt);

        if (rivalFinishedTimeMs === null && rivalDistM >= trueTrackLengthM) {
          rivalFinishedTimeMs = lapTimeMs;
        }

        // Check 1-Lap Finish!
        if (playerDistM >= trueTrackLengthM) {
          phase = "finished";
          playerDistM = trueTrackLengthM;
          const prevBest = readBestLapMs(activeCircuit.id);
          const isNewBest = prevBest === null || lapTimeMs < prevBest;
          const finalBest = isNewBest ? lapTimeMs : prevBest;
          if (isNewBest) {
            saveBestLapMs(activeCircuit.id, lapTimeMs);
            setBestLapMs(lapTimeMs);
          }

          const beatRival = rivalFinishedTimeMs === null || lapTimeMs <= rivalFinishedTimeMs;
          const distGapM = rivalDistM - trueTrackLengthM;
          const rivalGapSec =
            rivalFinishedTimeMs !== null
              ? (lapTimeMs - rivalFinishedTimeMs) / 1000
              : -(Math.abs(distGapM) / Math.max(18, (rivalSpeedKmh / 3.6) * GAME_SPEED_MULT));

          setFinishSummary({
            lapTimeMs,
            bestLapMs: finalBest,
            isNewBest,
            beatRival,
            rivalGapSec,
            spinCount,
            perfectCount,
          });
        }
      } else {
        playerSpeedKmh = Math.max(0, playerSpeedKmh - 60 * dt);
        playerDistM += (playerSpeedKmh / 3.6) * GAME_SPEED_MULT * dt;
      }

      // Animate tire smoke particles
      for (const p of smokePool) {
        if (p.life > 0) {
          p.life -= dt;
          if (p.life <= 0) {
            p.mesh.visible = false;
            p.mat.opacity = 0;
          } else {
            p.mesh.position.addScaledVector(p.vel, dt);
            p.mesh.scale.addScalar(dt * 1.9);
            p.mat.opacity = (p.life / p.maxLife) * 0.45;
          }
        }
      }

      // --- Update 3D Car Transforms ---
      const pT = (((playerDistM % trueTrackLengthM) + trueTrackLengthM) % trueTrackLengthM) / trueTrackLengthM;
      const pNextT = ((playerDistM + 6.0) % trueTrackLengthM) / trueTrackLengthM;
      const ptCurr = curve.getPointAt(pT);
      const ptNext = curve.getPointAt(pNextT);
      latVec.set(-(ptNext.z - ptCurr.z), 0, ptNext.x - ptCurr.x).normalize();

      const totalLat = playerLatM + spinLateralOffset;
      pPos.set(ptCurr.x + latVec.x * totalLat, ptCurr.y + deckYOffset, ptCurr.z + latVec.z * totalLat);
      pNext.set(ptNext.x + latVec.x * totalLat, ptNext.y + deckYOffset, ptNext.z + latVec.z * totalLat);
      playerContainer.position.copy(pPos);
      lookMat.lookAt(pNext, pPos, upVec);
      playerContainer.quaternion.setFromRotationMatrix(lookMat);

      const { turnSign: pTurn } = sampleTrackData(playerDistM);
      const targetRoll = isSpinning
        ? 0.13 * spinOutSign
        : Math.max(-0.09, Math.min(0.09, pTurn * (playerSpeedKmh / 160) * 0.45));
      playerBodyRoll += (targetRoll - playerBodyRoll) * Math.min(1, dt * 8);
      const targetPitch = brake && phase === "racing" ? 0.032 : accel && phase === "racing" ? -0.022 : 0;
      playerPitch += (targetPitch - playerPitch) * Math.min(1, dt * 8);

      playerHolder.rotation.z = playerBodyRoll;
      playerHolder.rotation.x = playerPitch;
      playerHolder.rotation.y = isSpinning ? spinYawAccum : -playerBodyRoll * 0.72;

      const playerBrakingNow = brake && phase === "racing" && !isSpinning;
      // Front-wheel steering into corners (counter-steer on spin!) + 4-wheel speed-accurate spin + Showroom brake LEDs!
      const playerTargetSteer = isSpinning
        ? spinOutSign * 0.36
        : Math.max(-0.40, Math.min(0.40, -pTurn * 1.75 - playerLatVel * 0.08));
      const playerSpinDelta = ((playerSpeedKmh / 3.6) * GAME_SPEED_MULT * dt) / 0.35;
      updateBrandCarDynamics(playerCarMesh, playerTargetSteer, playerSpinDelta, playerBrakingNow, dt);

      // Rival Car Transform
      const rT = (((rivalDistM % trueTrackLengthM) + trueTrackLengthM) % trueTrackLengthM) / trueTrackLengthM;
      const rNextT = ((rivalDistM + 6.0) % trueTrackLengthM) / trueTrackLengthM;
      const rCurr = curve.getPointAt(rT);
      const rNxt = curve.getPointAt(rNextT);
      latVec.set(-(rNxt.z - rCurr.z), 0, rNxt.x - rCurr.x).normalize();
      rPos.set(rCurr.x + latVec.x * rivalLatM, rCurr.y + deckYOffset, rCurr.z + latVec.z * rivalLatM);
      rNext.set(rNxt.x + latVec.x * rivalLatM, rNxt.y + deckYOffset, rNxt.z + latVec.z * rivalLatM);
      rivalContainer.position.copy(rPos);
      lookMat.lookAt(rNext, rPos, upVec);
      rivalContainer.quaternion.setFromRotationMatrix(lookMat);

      const { turnSign: rTurn } = sampleTrackData(rivalDistM);
      const rTargetRoll = Math.max(-0.08, Math.min(0.08, rTurn * (rivalSpeedKmh / 160) * 0.4));
      rivalBodyRoll += (rTargetRoll - rivalBodyRoll) * Math.min(1, dt * 7);
      const rTargetPitch = rivalIsBraking && phase === "racing" ? 0.032 : phase === "racing" ? -0.02 : 0;
      rivalPitch += (rTargetPitch - rivalPitch) * Math.min(1, dt * 8);
      rivalHolder.rotation.z = rivalBodyRoll;
      rivalHolder.rotation.x = rivalPitch;
      const rivalBrakingNow = rivalIsBraking && phase === "racing";
      const rivalTargetSteer = Math.max(-0.40, Math.min(0.40, -rTurn * 1.75 - rivalLatVel * 0.08));
      const rivalSpinDelta = ((rivalSpeedKmh / 3.6) * GAME_SPEED_MULT * dt) / 0.35;
      updateBrandCarDynamics(rivalCarMesh, rivalTargetSteer, rivalSpinDelta, rivalBrakingNow, dt);

      // Shadow light & sky dome follow player
      sunLight.target.position.copy(pPos);
      sunLight.position.set(pPos.x + 28, pPos.y + 48, pPos.z + 22);
      sunLight.target.updateMatrixWorld();
      skyDome.position.set(pPos.x, pPos.y - 60, pPos.z);

      // Dynamic Motorsport Chase Camera (scaled to real car top speed!)
      const speedNorm = Math.min(1, playerSpeedKmh / carPhysics.topSpeedKmh);
      const targetFov = 50 + speedNorm * 15;
      camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 6);
      camera.updateProjectionMatrix();

      forwardVec.subVectors(pNext, pPos).normalize();
      const camDist = 9.8 + speedNorm * 1.6;
      const shakeMag = isSpinning ? 0.25 : spinRisk > 0.45 ? (spinRisk - 0.45) * 0.28 : 0;
      const shakeX = (Math.random() - 0.5) * shakeMag;
      const shakeY = (Math.random() - 0.5) * shakeMag;

      desiredCamPos
        .copy(pPos)
        .addScaledVector(forwardVec, -camDist)
        .add(new THREE.Vector3(shakeX, 3.35 + shakeY, 0));
      desiredLook
        .copy(pPos)
        .addScaledVector(forwardVec, 18)
        .add(new THREE.Vector3(0, 1.1, 0));

      camera.position.lerp(desiredCamPos, Math.min(1, dt * 8.5));
      camLookTarget.lerp(desiredLook, Math.min(1, dt * 11));
      camera.lookAt(camLookTarget);

      // Sync Racing Line Toggle & Update Dynamic Colors
      racingLineMesh.visible = showRacingLineRef.current;
      if (racingLineMesh.visible) {
        updateDynamicRacingLine();
      }

      const gear = getVehicleGear(playerSpeedKmh, carPhysics);
      const skidAudio = isSpinning ? 1 : spinRisk > 0.45 ? (spinRisk - 0.45) / 0.55 : brake && playerSpeedKmh > 95 ? 0.35 : 0;
      audioRef.current?.update(playerSpeedKmh, gear, accel, skidAudio, phase === "racing");

      if (now - lastHudSync > 55) {
        lastHudSync = now;
        const optNow = sampleTrackData(playerDistM).optimalKmh;
        const optSoon = sampleTrackData(playerDistM + 20).optimalKmh;
        const needBrake =
          Math.min(optNow, optSoon) < carPhysics.topSpeedKmh - 14 &&
          playerSpeedKmh > Math.min(optNow, optSoon) + 4;

        const prog = Math.min(1, playerDistM / trueTrackLengthM);
        const rProg = Math.min(1, rivalDistM / trueTrackLengthM);
        const rank: 1 | 2 = playerDistM >= rivalDistM ? 1 : 2;
        const avgMps = Math.max(18, ((playerSpeedKmh + rivalSpeedKmh) * 0.5 / 3.6) * GAME_SPEED_MULT);
        const gapSeconds = (rivalDistM - playerDistM) / avgMps;

        setHud({
          phase,
          countdownNum: Math.max(0, Math.ceil(countdownTimer)),
          speedKmh: Math.round(playerSpeedKmh),
          gear,
          lapTimeMs,
          progress: prog,
          rivalProgress: rProg,
          rank,
          gapSeconds,
          spinRisk,
          isSpinning,
          spinCountdown: Math.max(0, spinTimer),
          needBrake,
          apexBanner,
          accelPressed: accel,
          brakePressed: brake,
        });
      }

      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(animId);
      resizeObserver.disconnect();
      terrainGeo.dispose();
      terrainMat.dispose();
      grassTex?.dispose();
      roadGeo.dispose();
      roadMat.dispose();
      tarmacTextures?.map.dispose();
      tarmacTextures?.roughnessMap.dispose();
      tarmacTextures?.bumpMap.dispose();
      racingLineGeo.dispose();
      racingLineMat.dispose();
      racingLineAlphaTex?.dispose();
      gravelPadGeo.dispose();
      gravelMat.dispose();
      gravelTex?.dispose();
      fencePostGeo.dispose();
      fencePostMat.dispose();
      treeTrunkGeo.dispose();
      treeTrunkMat.dispose();
      treeCrownGeo.dispose();
      treeCrownMidGeo.dispose();
      treeCrownTopGeo.dispose();
      treeCrownMat.dispose();
      treeCrownMidMat.dispose();
      treeCrownTopMat.dispose();
      barrierGeo.dispose();
      barrierRedMat.dispose();
      barrierWhiteMat.dispose();
      armcoGeo.dispose();
      armcoMat.dispose();
      boardGeo.dispose();
      boardPostGeo.dispose();
      boardPostMat.dispose();
      boardTex150?.dispose();
      boardTex100?.dispose();
      boardTex50?.dispose();
      sfLineGeo.dispose();
      sfLineMat.dispose();
      checkeredTex?.dispose();
      gantryPillarGeo.dispose();
      gantryMat.dispose();
      crossBeamGeo.dispose();
      crossBeamMat.dispose();
      accentStripeMat.dispose();
      podMat.dispose();
      smokeGeo.dispose();
      for (const p of smokePool) p.mat.dispose();
      envTarget.dispose();
      renderer.dispose();
    };
  }, [activeCircuit, activeCarMeta, runSeed]);

  const playerDot = getMinimapDot(hud.progress);
  const rivalDot = getMinimapDot(hud.rivalProgress);

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-[#cde8f9] text-slate-950 select-none"
      role="dialog"
      aria-modal="true"
      aria-label="서킷 1랩 타임어택 게임"
    >
      {/* Full-Viewport 3D Daylight Circuit Canvas */}
      <div ref={mountRef} className="absolute inset-0 h-full w-full" />

      {/* Clean Minimal Top Bar (Single Slim Broadcast Strip!) */}
      <div className="pointer-events-none relative z-10 flex items-center justify-between gap-2 px-4 pt-4 sm:px-6">
        {/* Left: Broadcast Rank & Lap Time Strip */}
        <div className="flex items-center gap-3 rounded-2xl bg-slate-950/80 px-3.5 py-2 text-white shadow-lg backdrop-blur-md tabular-nums">
          <span
            className={`rounded-lg px-2 py-0.5 text-xs font-black ${
              hud.rank === 1 ? "bg-emerald-500 text-slate-950" : "bg-rose-500 text-white"
            }`}
          >
            {hud.rank === 1 ? "1ST" : "2ND"}
          </span>
          <div className="font-mono text-base font-black tracking-tight sm:text-lg">
            {formatLapTime(hud.lapTimeMs)}
          </div>
          <div className="hidden h-4 w-px bg-white/20 sm:block" />
          <div className="hidden text-xs font-medium text-slate-300 sm:block">
            {activeCircuit.shortLabel} ·{" "}
            <span className={hud.gapSeconds <= 0 ? "text-emerald-400" : "text-rose-400"}>
              {hud.gapSeconds <= 0
                ? `프로 -${Math.abs(hud.gapSeconds).toFixed(1)}s`
                : `프로 +${hud.gapSeconds.toFixed(1)}s`}
            </span>
          </div>
          {bestLapMs && (
            <>
              <div className="hidden h-4 w-px bg-white/20 md:block" />
              <div className="hidden font-mono text-[11px] text-amber-300 md:block">
                BEST {formatLapTime(bestLapMs)}
              </div>
            </>
          )}
        </div>

        {/* Right: Minimal Controls */}
        <div className="pointer-events-auto flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowRacingLine((v) => !v)}
            className={`inline-flex h-9 items-center gap-1 rounded-xl px-2.5 text-[11px] font-bold shadow-md backdrop-blur-md transition ${
              showRacingLine
                ? "bg-emerald-500/90 text-slate-950 hover:bg-emerald-400"
                : "bg-slate-950/75 text-slate-300 hover:bg-slate-900"
            }`}
            title={showRacingLine ? "주행 라인 가이드 끄기" : "주행 라인 가이드 켜기"}
          >
            {showRacingLine ? <Eye className="size-3.5" /> : <EyeOff className="size-3.5" />}
            라인
          </button>
          <button
            type="button"
            onClick={() => setSoundOn((v) => !v)}
            className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-950/75 text-white shadow-md backdrop-blur-md transition hover:bg-slate-900"
            title={soundOn ? "사운드 끄기" : "사운드 켜기"}
          >
            {soundOn ? <Volume2 className="size-4" /> : <VolumeX className="size-4 text-slate-400" />}
          </button>
          <button
            type="button"
            onClick={restartRun}
            className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-950/75 text-white shadow-md backdrop-blur-md transition hover:bg-slate-900"
            title="다시 시작 (R)"
          >
            <RotateCcw className="size-4" />
          </button>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-9 items-center gap-1 rounded-xl bg-slate-950/85 px-3 text-xs font-bold text-white shadow-md backdrop-blur-md transition hover:bg-slate-900"
            title="나가기 (ESC)"
          >
            <X className="size-3.5" />
            나가기
          </button>
        </div>
      </div>

      {/* Subtle Intuitive BRAKE! Flash (only when speeding into red racing line!) */}
      {hud.phase === "racing" && !hud.isSpinning && hud.needBrake && (
        <div className="pointer-events-none fixed top-20 left-1/2 z-20 -translate-x-1/2">
          <div className="animate-pulse rounded-full bg-rose-600/95 px-5 py-1.5 text-sm font-black tracking-wider text-white shadow-lg">
            BRAKE!
          </div>
        </div>
      )}

      {/* Clean PERFECT APEX Callout (no artificial arcade booster!) */}
      {hud.phase === "racing" && hud.apexBanner && !hud.isSpinning && (
        <div className="pointer-events-none fixed top-20 left-1/2 z-20 -translate-x-1/2">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500 px-5 py-1.5 text-xs font-black text-slate-950 shadow-lg">
            <CheckCircle2 className="size-4 text-emerald-950" />
            {hud.apexBanner}
          </div>
        </div>
      )}

      {/* F1-Style Start Light Countdown */}
      {hud.phase === "countdown" && (
        <div className="pointer-events-none fixed inset-0 z-20 flex flex-col items-center justify-center">
          <div className="flex flex-col items-center gap-3 rounded-3xl bg-slate-950/82 px-8 py-6 text-center text-white shadow-2xl backdrop-blur-md">
            <div className="flex items-center gap-3">
              {[3, 2, 1].map((n) => (
                <span
                  key={n}
                  className={`size-5 rounded-full border transition-all ${
                    hud.countdownNum <= n
                      ? "border-rose-400 bg-rose-500 shadow-[0_0_16px_rgba(244,63,94,0.85)]"
                      : "border-white/20 bg-white/10"
                  }`}
                />
              ))}
            </div>
            <div className="font-mono text-5xl font-black tracking-tight">
              {hud.countdownNum > 0 ? hud.countdownNum : "GO!"}
            </div>
            <div className="rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[11px] font-semibold text-sky-200">
              {activeCarMeta.displayName} · {activeCarMeta.physics.specSummary}
            </div>
            <p className="text-xs text-slate-300">
              노면 <span className="font-bold text-emerald-400">초록선</span> 풀엑셀 ·{" "}
              <span className="font-bold text-rose-400">빨간선</span> 실차 제동 포인트!
            </p>
          </div>
        </div>
      )}

      {/* Spin-Out Alert */}
      {hud.phase === "racing" && hud.isSpinning && (
        <div className="pointer-events-none fixed inset-0 z-20 flex items-center justify-center">
          <div className="flex flex-col items-center gap-1 rounded-2xl bg-rose-600/95 px-6 py-4 text-center text-white shadow-2xl backdrop-blur-md">
            <div className="flex items-center gap-2 text-lg font-black">
              <AlertTriangle className="size-5 text-amber-300" />
              SPIN OUT! 코스 이탈
            </div>
            <div className="font-mono text-xs font-semibold text-rose-100 tabular-nums">
              {hud.spinCountdown.toFixed(1)}초 후 트랙 복귀
            </div>
          </div>
        </div>
      )}

      {/* 1-Lap Finish Result Card */}
      {hud.phase === "finished" && finishSummary && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <div className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-700">
                <Flag className="size-3.5 text-rose-600" />
                {activeCircuit.name} · 1랩 완주
              </div>
              {finishSummary.isNewBest && (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-1 text-[11px] font-extrabold text-amber-800">
                  <Award className="size-3.5" />
                  NEW BEST!
                </span>
              )}
            </div>

            <div className="mt-4 text-center">
              <div className="inline-flex items-center gap-2 text-lg font-extrabold text-slate-950">
                {finishSummary.beatRival ? (
                  <>
                    <Trophy className="size-5 text-amber-500" />
                    <span>프로 페이스카 추월 성공!</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="size-5 text-sky-600" />
                    <span>1랩 완주 완료!</span>
                  </>
                )}
              </div>
              <div className="mt-1 font-mono text-4xl font-black tracking-tight text-slate-950 tabular-nums">
                {formatLapTime(finishSummary.lapTimeMs)}
              </div>
              <p className="mt-1 text-xs font-medium text-slate-500 tabular-nums">
                {finishSummary.beatRival
                  ? `프로 페이스카보다 ${Math.abs(finishSummary.rivalGapSec).toFixed(2)}초 빠른 기록`
                  : `프로 페이스카까지 +${Math.abs(finishSummary.rivalGapSec).toFixed(2)}초`}
              </p>
            </div>

            <div className="mt-5 grid grid-cols-3 gap-2 rounded-2xl bg-slate-50 p-3 text-center">
              <div>
                <div className="text-[10px] font-bold text-slate-400">최고 기록</div>
                <div className="mt-0.5 font-mono text-xs font-extrabold text-slate-800 tabular-nums">
                  {formatLapTime(finishSummary.bestLapMs)}
                </div>
              </div>
              <div>
                <div className="text-[10px] font-bold text-slate-400">퍼펙트 코너</div>
                <div className="mt-0.5 font-mono text-xs font-extrabold text-emerald-600 tabular-nums">
                  {finishSummary.perfectCount}회
                </div>
              </div>
              <div>
                <div className="text-[10px] font-bold text-slate-400">스핀 이탈</div>
                <div className="mt-0.5 font-mono text-xs font-extrabold text-rose-600 tabular-nums">
                  {finishSummary.spinCount}회
                </div>
              </div>
            </div>

            <div className="mt-4">
              <div className="mb-1.5 text-[11px] font-semibold text-slate-400">
                다른 서킷 바로 도전
              </div>
              <div className="flex flex-wrap gap-1.5">
                {CIRCUITS.map((c, idx) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      setCircuitIdx(idx);
                      setFinishSummary(null);
                      setRunSeed((s) => s + 1);
                    }}
                    className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                      idx === circuitIdx
                        ? "bg-slate-950 text-white"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                    }`}
                  >
                    {c.shortLabel}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-5 flex items-center gap-2">
              <button
                type="button"
                onClick={restartRun}
                className="flex-1 rounded-xl bg-rose-600 py-2.5 text-sm font-bold text-white shadow-xs transition hover:bg-rose-700"
              >
                다시 도전 (R)
              </button>
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
              >
                나가기
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Sleek Minimal Bottom Strip: Minimap + Brake | Compact Speed/Grip Cluster | Accel */}
      <div className="pointer-events-none relative z-10 mt-auto flex items-end justify-between gap-3 px-4 pb-4 sm:px-6 sm:pb-6">
        <div className="flex items-end gap-2.5">
          {/* Compact Translucent Radar Minimap */}
          <div className="hidden size-22 flex-col items-center justify-center rounded-2xl bg-slate-950/70 p-2 shadow-lg backdrop-blur-md sm:flex">
            <svg viewBox="0 0 100 100" className="size-full overflow-visible">
              <path
                d={minimap.pathD}
                fill="none"
                stroke="rgba(255,255,255,0.28)"
                strokeWidth="4.5"
                strokeLinejoin="round"
              />
              <circle cx={rivalDot[0]} cy={rivalDot[1]} r="4.5" fill="#94a3b8" />
              <circle
                cx={playerDot[0]}
                cy={playerDot[1]}
                r="6"
                fill="#38bdf8"
                stroke="#ffffff"
                strokeWidth="2"
              />
            </svg>
          </div>

          <button
            type="button"
            onPointerDown={(e) => {
              e.preventDefault();
              audioRef.current?.ensureStarted();
              brakeRef.current = true;
            }}
            onPointerUp={() => {
              brakeRef.current = false;
            }}
            onPointerLeave={() => {
              brakeRef.current = false;
            }}
            onPointerCancel={() => {
              brakeRef.current = false;
            }}
            className={`pointer-events-auto flex h-18 w-26 flex-col items-center justify-center rounded-2xl font-bold shadow-lg backdrop-blur-md transition active:scale-95 sm:h-20 sm:w-30 ${
              hud.brakePressed
                ? "bg-rose-600 text-white ring-2 ring-rose-300"
                : "bg-slate-950/75 text-rose-400 hover:bg-slate-900/90"
            }`}
          >
            <span className="text-sm font-black tracking-wider">BRAKE</span>
            <span className="text-[10px] font-medium opacity-75">↓ / S</span>
          </button>
        </div>

        {/* Sleek Dark Broadcast Speedometer + Grip Meter */}
        <div className="flex flex-col items-center gap-1.5 rounded-2xl bg-slate-950/80 px-5 py-2.5 text-white shadow-lg backdrop-blur-md">
          <div className="flex items-baseline gap-2.5 tabular-nums">
            <span className="font-mono text-3xl font-black tracking-tight sm:text-4xl">
              {hud.speedKmh}
            </span>
            <span className="text-[11px] font-bold text-slate-400">KM/H</span>
            <span className="text-white/20">|</span>
            <span className="font-mono text-base font-black text-sky-400">
              {hud.gear}단
            </span>
          </div>
          <div className="flex w-40 items-center gap-2 sm:w-48">
            <span className="text-[9px] font-bold tracking-wider text-slate-400">
              GRIP
            </span>
            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/15">
              <div
                className="h-full rounded-full transition-all duration-75"
                style={{
                  width: `${Math.min(100, Math.round(hud.spinRisk * 100))}%`,
                  backgroundColor:
                    hud.spinRisk > 0.72
                      ? "#f43f5e"
                      : hud.spinRisk > 0.35
                        ? "#fbbf24"
                        : "#34d399",
                }}
              />
            </div>
          </div>
        </div>

        <button
          type="button"
          onPointerDown={(e) => {
            e.preventDefault();
            audioRef.current?.ensureStarted();
            accelRef.current = true;
          }}
          onPointerUp={() => {
            accelRef.current = false;
          }}
          onPointerLeave={() => {
            accelRef.current = false;
          }}
          onPointerCancel={() => {
            accelRef.current = false;
          }}
          className={`pointer-events-auto flex h-18 w-26 flex-col items-center justify-center rounded-2xl font-bold shadow-lg backdrop-blur-md transition active:scale-95 sm:h-20 sm:w-30 ${
            hud.accelPressed
              ? "bg-emerald-500 text-slate-950 ring-2 ring-emerald-200"
              : "bg-slate-950/75 text-emerald-400 hover:bg-slate-900/90"
          }`}
        >
          <span className="text-sm font-black tracking-wider">ACCEL</span>
          <span className="text-[10px] font-medium opacity-75">↑ / W / Space</span>
        </button>
      </div>
    </div>
  );
}
