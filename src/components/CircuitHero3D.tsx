"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import circuitsData from "@/data/circuits.json";
import {
  CIRCUIT_CAR_MAP,
  createBrandCarMesh,
} from "@/components/BrandCars3D";
import CircuitGameModal from "@/components/CircuitGameModal";
import CarShowroomModal from "@/components/CarShowroomModal";
import { Badge } from "@/components/ui/badge";
import {
  CarFront,
  Compass,
  Crosshair,
  Gauge,
  MapPin,
  Minus,
  Mountain,
  Play,
  Plus,
  Rotate3d,
  RotateCcw,
  Ruler,
  Sparkles,
} from "lucide-react";

interface CircuitPreset {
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

const CIRCUITS = circuitsData as CircuitPreset[];

/**
 * Generates an architectural Porsche/BMW design-studio tarmac texture:
 * refined matte slate asphalt + subtle dark tire groove + crisp thin white
 * track-limit lines + sleek light-slate studio shoulders (no harsh toy kerbs).
 */
function createStudioTarmacTexture(): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const w = 512;
  const h = 512;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  // Base refined matte slate-charcoal studio asphalt
  ctx.fillStyle = "#2b323d";
  ctx.fillRect(0, 0, w, h);

  // Subtle fine asphalt micro-grain
  for (let i = 0; i < 6500; i++) {
    const gx = Math.random() * w;
    const gy = Math.random() * h;
    const shade = 38 + Math.floor(Math.random() * 18);
    ctx.fillStyle = `rgb(${shade}, ${shade + 5}, ${shade + 12})`;
    ctx.fillRect(gx, gy, 1.5, 1.5);
  }

  // Subtle darker rubbered-in racing groove (two wheel tracks)
  for (const cx of [w * 0.38, w * 0.62]) {
    const groove = ctx.createLinearGradient(cx - 42, 0, cx + 42, 0);
    groove.addColorStop(0, "rgba(15, 23, 42, 0)");
    groove.addColorStop(0.5, "rgba(15, 23, 42, 0.24)");
    groove.addColorStop(1, "rgba(15, 23, 42, 0)");
    ctx.fillStyle = groove;
    ctx.fillRect(cx - 42, 0, 84, h);
  }

  // Sleek architectural silver-slate outer curb shoulders (subtle, flush, minimal)
  const shoulderW = 30;
  ctx.fillStyle = "#cbd5e1";
  ctx.fillRect(0, 0, shoulderW, h);
  ctx.fillRect(w - shoulderW, 0, shoulderW, h);

  // Subtle tonal tick marks along the silver shoulder (studio architectural kerb)
  const ticks = 8;
  const tickH = h / ticks;
  for (let i = 0; i < ticks; i++) {
    if (i % 2 === 0) {
      ctx.fillStyle = "#94a3b8";
      ctx.fillRect(4, i * tickH, shoulderW - 8, tickH * 0.72);
      ctx.fillRect(w - shoulderW + 4, i * tickH, shoulderW - 8, tickH * 0.72);
    }
  }

  // Crisp ultra-clean white track-limit boundary lines
  ctx.fillStyle = "rgba(248, 250, 252, 0.9)";
  ctx.fillRect(shoulderW + 4, 0, 5, h);
  ctx.fillRect(w - shoulderW - 9, 0, 5, h);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Checkered Start/Finish line texture.
 */
function createCheckeredTexture(): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const cols = 16;
  const rows = 4;
  const cw = canvas.width / cols;
  const ch = canvas.height / rows;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? "#f8fafc" : "#0f172a";
      ctx.fillRect(c * cw, r * ch, cw, ch);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Builds a real-meter 1:1 flat road ribbon with proper UV coordinates
 * (U across road width, V repeating every 16 meters along track length)
 * and subtle side roadbed bevels.
 */
function buildRealScaleRoadGeometry(
  pts: THREE.Vector3[],
  totalWidthMeters: number,
  yOffsetMeters: number,
  skirtDepthMeters: number
) {
  const n = pts.length;
  const halfW = totalWidthMeters / 2;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  let cumDist = 0;
  // Duplicate ring at i === n to close UVs cleanly without seam stretch
  for (let i = 0; i <= n; i++) {
    const idx = i % n;
    const prev = pts[(idx - 1 + n) % n];
    const curr = pts[idx];
    const next = pts[(idx + 1) % n];

    if (i > 0) {
      cumDist += curr.distanceTo(pts[(i - 1) % n]);
    }
    const vCoord = cumDist / 10; // crisp FIA kerbs for 50%-scale track

    const tx = next.x - prev.x;
    const tz = next.z - prev.z;
    const len = Math.hypot(tx, tz) || 1;
    const rx = -tz / len;
    const rz = tx / len;

    const lx = curr.x - rx * halfW;
    const lz = curr.z - rz * halfW;
    const rrx = curr.x + rx * halfW;
    const rrz = curr.z + rz * halfW;

    const topY = curr.y + yOffsetMeters;
    const botY = curr.y + yOffsetMeters - skirtDepthMeters;

    positions.push(
      lx, botY, lz,
      lx, topY, lz,
      rrx, topY, rrz,
      rrx, botY, rrz
    );
    uvs.push(
      0, vCoord,
      0, vCoord,
      1, vCoord,
      1, vCoord
    );
  }

  for (let i = 0; i < n; i++) {
    const a = i * 4;
    const b = (i + 1) * 4;

    // Top road deck (+Y upward normal)
    indices.push(a + 1, a + 2, b + 1);
    indices.push(a + 2, b + 2, b + 1);

    // Left & right roadbed curbs
    indices.push(a + 0, a + 1, b + 0);
    indices.push(a + 1, b + 1, b + 0);

    indices.push(a + 2, a + 3, b + 2);
    indices.push(a + 3, b + 3, b + 2);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Creates a clean pulsing locator ring visible from high altitude (overview mode)
 * so 4.8m real-scale cars are always easy to spot on a 4.35km track.
 */
function createOverviewBeacon(color: number) {
  const group = new THREE.Group();
  const ringGeo = new THREE.RingGeometry(0.65, 1.0, 28);
  ringGeo.rotateX(-Math.PI / 2);
  const ringMat = new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity: 0.85,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const ring = new THREE.Mesh(ringGeo, ringMat);
  ring.position.y = 0.25;
  group.add(ring);

  const coreGeo = new THREE.CircleGeometry(0.45, 20);
  coreGeo.rotateX(-Math.PI / 2);
  const coreMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.95,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const core = new THREE.Mesh(coreGeo, coreMat);
  core.position.y = 0.28;
  group.add(core);

  return group;
}

export default function CircuitHero3D() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const targetZoomRef = useRef(1);
  const followCarRef = useRef(false);
  const leadProgressRef = useRef(0);
  const gameOpenRef = useRef(false);
  const showroomOpenRef = useRef(false);

  const [activeIndex, setActiveIndex] = useState(0);
  const [webglReady, setWebglReady] = useState(true);
  const [followCar, setFollowCar] = useState(false);
  const [gameOpen, setGameOpen] = useState(false);
  const [showroomOpen, setShowroomOpen] = useState(false);

  useEffect(() => {
    gameOpenRef.current = gameOpen;
  }, [gameOpen]);

  useEffect(() => {
    showroomOpenRef.current = showroomOpen;
  }, [showroomOpen]);
  const [telemetry, setTelemetry] = useState({
    speed: 184,
    gear: 4,
    sector: "S1",
    progress: 0,
  });

  const activeCircuit = CIRCUITS[activeIndex];
  const activeCarMeta = CIRCUIT_CAR_MAP[activeCircuit.id] ?? CIRCUIT_CAR_MAP.bmw;

  // Build clean 2D SVG path for the racing-game minimap overlay
  const minimap = useMemo(() => {
    const pts = activeCircuit.points;
    const xs = pts.map((p) => p[0]);
    const zs = pts.map((p) => p[2]);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minZ = Math.min(...zs);
    const maxZ = Math.max(...zs);
    const span = Math.max(maxX - minX, maxZ - minZ, 1);
    const pad = 12;
    const size = 100;
    const scale = (size - pad * 2) / span;
    const offsetX = (size - (maxX - minX) * scale) / 2;
    const offsetY = (size - (maxZ - minZ) * scale) / 2;

    const coords = pts.map(([x, , z]) => [
      Number(((x - minX) * scale + offsetX).toFixed(1)),
      Number(((z - minZ) * scale + offsetY).toFixed(1)),
    ]);

    const pathD =
      coords.map(([x, y], i) => `${i === 0 ? "M" : "L"}${x},${y}`).join(" ") +
      " Z";
    return { pathD, coords };
  }, [activeCircuit]);

  const activeMinimapDot = useMemo(() => {
    const idx =
      Math.floor(telemetry.progress * minimap.coords.length) %
      minimap.coords.length;
    return minimap.coords[idx] ?? [50, 50];
  }, [minimap, telemetry.progress]);

  const handleZoomIn = () => {
    targetZoomRef.current = Math.max(
      followCarRef.current ? 0.45 : 0.04,
      targetZoomRef.current * 0.72
    );
  };
  const handleZoomOut = () => {
    targetZoomRef.current = Math.min(
      followCarRef.current ? 2.6 : 1.5,
      targetZoomRef.current * 1.35
    );
  };
  const handleResetView = () => {
    targetZoomRef.current = 1;
    followCarRef.current = false;
    setFollowCar(false);
  };
  const handleSelectMode = (chase: boolean) => {
    followCarRef.current = chase;
    setFollowCar(chase);
    targetZoomRef.current = 1;
  };

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: "high-performance",
      });
    } catch {
      setWebglReady(false);
      return;
    }

    const accentNumber = parseInt(activeCircuit.accentHex.replace("#", ""), 16);
    const width = container.clientWidth || 960;
    const height = container.clientHeight || 460;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const chaseFog = new THREE.Fog(0xf8fafc, 120, 420);

    // Studio environment reflection map (applied cleanly to cars only)
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmremGenerator.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    roomEnv.dispose();
    pmremGenerator.dispose();

    // Track geometry scaled to 50% (length, width, elevation) for tighter racing feel & faster laps
    const TRACK_SCALE = 0.5;
    const span = (activeCircuit.spanMeters || 900) * TRACK_SCALE;
    const camera = new THREE.PerspectiveCamera(42, width / height, 0.5, 5000);
    const baseOverviewCamPos = new THREE.Vector3(0, span * 0.72, span * 0.96);
    camera.position.copy(baseOverviewCamPos);
    camera.lookAt(0, 6, 0);

    // Architectural studio daylight + real-time soft shadow-casting directional sun
    const hemiLight = new THREE.HemisphereLight(0xffffff, 0xe2e8f0, 1.15);
    scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight(0xffffff, 1.65);
    sunLight.position.set(22, 38, 18);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.width = 2048;
    sunLight.shadow.mapSize.height = 2048;
    sunLight.shadow.camera.near = 2;
    sunLight.shadow.camera.far = 140;
    sunLight.shadow.camera.left = -28;
    sunLight.shadow.camera.right = 28;
    sunLight.shadow.camera.top = 28;
    sunLight.shadow.camera.bottom = -28;
    sunLight.shadow.bias = -0.0005;
    scene.add(sunLight);
    scene.add(sunLight.target);

    const fillLight = new THREE.DirectionalLight(0xe2e8f0, 0.55);
    fillLight.position.set(-span * 0.7, span * 0.5, -span * 0.6);
    scene.add(fillLight);

    const trackGroup = new THREE.Group();
    scene.add(trackGroup);

    // Closed spline at 50% track scale
    const controlVectors = activeCircuit.points.map(
      ([x, y, z]) =>
        new THREE.Vector3(
          x * TRACK_SCALE,
          y * TRACK_SCALE + 0.4,
          z * TRACK_SCALE
        )
    );
    const curve = new THREE.CatmullRomCurve3(
      controlVectors,
      true,
      "centripetal",
      0.25
    );
    const trueTrackLengthM = curve.getLength();

    // High-resolution track samples
    const sampleCount = Math.min(720, Math.max(420, Math.round(trueTrackLengthM / 3.5)));
    const sampledPts = curve.getSpacedPoints(sampleCount);
    sampledPts.pop();

    const terrainSamples = curve.getSpacedPoints(140);
    terrainSamples.pop();

    // 1) Transparent Sculpted Quad Grid curving gently up real hills
    const GRID_SIZE = Math.ceil((span * 1.45) / 25) * 25;
    const GRID_DIVS = 44;
    const halfGrid = GRID_SIZE / 2;
    const gridStep = GRID_SIZE / GRID_DIVS;
    const sigma = span * 0.11;
    const twoSigmaSq = 2 * sigma * sigma;

    const getGridHeight = (vx: number, vz: number) => {
      let weightSum = 0;
      let heightSum = 0;
      let minDistSq = Infinity;
      let closestY = 0;

      for (let j = 0; j < terrainSamples.length; j++) {
        const s = terrainSamples[j];
        const dx = vx - s.x;
        const dz = vz - s.z;
        const d2 = dx * dx + dz * dz;
        if (d2 < minDistSq) {
          minDistSq = d2;
          closestY = s.y;
        }
        if (d2 < sigma * sigma * 9) {
          const w = Math.exp(-d2 / twoSigmaSq);
          weightSum += w;
          heightSum += w * s.y;
        }
      }

      let h = weightSum > 0.0001 ? heightSum / weightSum : 0;
      const edgeMargin = Math.min(
        Math.max(0, halfGrid - Math.abs(vx)),
        Math.max(0, halfGrid - Math.abs(vz))
      );
      const edgeFactor = Math.min(1, edgeMargin / (GRID_SIZE * 0.14));
      const smoothEdge = edgeFactor * edgeFactor * (3 - 2 * edgeFactor);

      const minDist = Math.sqrt(minDistSq);
      const trackInfluence = Math.exp(
        -Math.max(0, minDist - 12) / (span * 0.16)
      );
      h = h * trackInfluence * smoothEdge;

      if (minDist < 15) {
        const roadTargetY = Math.max(0, closestY - 0.5);
        const blend = Math.max(0, Math.min(1, (15 - minDist) / 8));
        h = h * (1 - blend) + Math.min(h, roadTargetY) * blend;
      }
      return Math.max(0, h);
    };

    const gridPts: [number, number, number][][] = [];
    for (let ix = 0; ix <= GRID_DIVS; ix++) {
      const row: [number, number, number][] = [];
      const vx = -halfGrid + ix * gridStep;
      for (let iz = 0; iz <= GRID_DIVS; iz++) {
        const vz = -halfGrid + iz * gridStep;
        row.push([vx, getGridHeight(vx, vz), vz]);
      }
      gridPts.push(row);
    }

    const linePositions: number[] = [];
    for (let ix = 0; ix <= GRID_DIVS; ix++) {
      for (let iz = 0; iz <= GRID_DIVS; iz++) {
        const p = gridPts[ix][iz];
        if (ix < GRID_DIVS) {
          const px = gridPts[ix + 1][iz];
          linePositions.push(p[0], p[1], p[2], px[0], px[1], px[2]);
        }
        if (iz < GRID_DIVS) {
          const pz = gridPts[ix][iz + 1];
          linePositions.push(p[0], p[1], p[2], pz[0], pz[1], pz[2]);
        }
      }
    }

    const quadGridGeo = new THREE.BufferGeometry();
    quadGridGeo.setAttribute(
      "position",
      new THREE.Float32BufferAttribute(linePositions, 3)
    );
    const quadGridMat = new THREE.LineBasicMaterial({
      color: 0x94a3b8,
      transparent: true,
      opacity: 0.3,
    });
    trackGroup.add(new THREE.LineSegments(quadGridGeo, quadGridMat));

    // 2) Refined Architectural Studio Tarmac Deck (receives real dynamic car shadows!)
    const roadWidthM = ((activeCircuit.trackWidthMeters || 12) + 2.4) * TRACK_SCALE;
    const asphaltTex = createStudioTarmacTexture();
    const roadGeo = buildRealScaleRoadGeometry(sampledPts, roadWidthM, 0.16, 0.45);
    const roadMat = new THREE.MeshStandardMaterial({
      map: asphaltTex ?? undefined,
      color: 0xffffff,
      roughness: 0.9,
      metalness: 0.02,
      envMapIntensity: 0,
    });
    const roadMesh = new THREE.Mesh(roadGeo, roadMat);
    roadMesh.receiveShadow = true;
    trackGroup.add(roadMesh);

    // Sleek minimal architectural silver guardrails along both edges (gives clean depth & speed cues)
    const buildGuardrail = (side: -1 | 1) => {
      const offset = (roadWidthM / 2 + 1.35) * side;
      const railPts: THREE.Vector3[] = [];
      const n = sampledPts.length;
      for (let i = 0; i < n; i += 2) {
        const prev = sampledPts[(i - 1 + n) % n];
        const curr = sampledPts[i];
        const next = sampledPts[(i + 1) % n];
        const tx = next.x - prev.x;
        const tz = next.z - prev.z;
        const len = Math.hypot(tx, tz) || 1;
        const rx = -tz / len;
        const rz = tx / len;
        railPts.push(new THREE.Vector3(curr.x + rx * offset, curr.y + 0.58, curr.z + rz * offset));
      }
      const railCurve = new THREE.CatmullRomCurve3(railPts, true);
      return new THREE.TubeGeometry(railCurve, 260, 0.08, 6, true);
    };
    const leftRailGeo = buildGuardrail(-1);
    const rightRailGeo = buildGuardrail(1);
    const railMat = new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      roughness: 0.45,
      metalness: 0.35,
      envMapIntensity: 0.25,
    });
    trackGroup.add(new THREE.Mesh(leftRailGeo, railMat));
    trackGroup.add(new THREE.Mesh(rightRailGeo, railMat));

    // Subtle colored overview highlight stripe (only in high overview)
    const overviewLineGeo = buildRealScaleRoadGeometry(sampledPts, 0.65, 0.22, 0.06);
    const overviewLineMat = new THREE.MeshBasicMaterial({
      color: accentNumber,
      transparent: true,
      opacity: 0.65,
    });
    const overviewLineMesh = new THREE.Mesh(overviewLineGeo, overviewLineMat);
    trackGroup.add(overviewLineMesh);

    // 3) Start/Finish Checkered Line & Overhead Gantry Arch fitted to halved road
    const startPt = curve.getPointAt(0);
    const startTan = curve.getTangentAt(0).normalize();
    const startGroup = new THREE.Group();
    startGroup.position.set(startPt.x, startPt.y + 0.27, startPt.z);
    startGroup.lookAt(startPt.x + startTan.x, startPt.y + 0.27, startPt.z + startTan.z);

    const checkeredTex = createCheckeredTexture();
    const sfLineGeo = new THREE.PlaneGeometry(roadWidthM - 1.1, 2.0);
    sfLineGeo.rotateX(-Math.PI / 2);
    const sfLineMat = new THREE.MeshBasicMaterial({
      map: checkeredTex ?? undefined,
      color: 0xffffff,
    });
    startGroup.add(new THREE.Mesh(sfLineGeo, sfLineMat));

    const gantryPillarGeo = new THREE.BoxGeometry(0.45, 4.8, 0.45);
    const gantryMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.4,
      envMapIntensity: 0,
    });
    const leftPost = new THREE.Mesh(gantryPillarGeo, gantryMat);
    leftPost.position.set(-roadWidthM / 2 - 0.5, 2.4, 0);
    const rightPost = new THREE.Mesh(gantryPillarGeo, gantryMat);
    rightPost.position.set(roadWidthM / 2 + 0.5, 2.4, 0);
    const crossBeamGeo = new THREE.BoxGeometry(roadWidthM + 1.5, 0.9, 0.55);
    const crossBeamMat = new THREE.MeshStandardMaterial({
      color: accentNumber,
      roughness: 0.35,
      envMapIntensity: 0,
    });
    const crossBeam = new THREE.Mesh(crossBeamGeo, crossBeamMat);
    crossBeam.position.set(0, 4.7, 0);
    startGroup.add(leftPost, rightPost, crossBeam);
    trackGroup.add(startGroup);

    // 4) Real-Scale Cars + tighter lane offsets for halved road width
    const carMeta = CIRCUIT_CAR_MAP[activeCircuit.id] ?? CIRCUIT_CAR_MAP.bmw;
    const carSpecs = [
      {
        distM: 0,
        speedScale: 1.0,
        laneOffsetM: 0,
        color: carMeta.leadColor,
        rim: carMeta.rimColors[0],
        isLead: true,
      },
      {
        distM: trueTrackLengthM * 0.34,
        speedScale: 0.92,
        laneOffsetM: -1.15,
        color: carMeta.chaseColors[0],
        rim: carMeta.rimColors[1],
        isLead: false,
      },
      {
        distM: trueTrackLengthM * 0.68,
        speedScale: 0.86,
        laneOffsetM: 1.15,
        color: carMeta.chaseColors[1],
        rim: carMeta.rimColors[2],
        isLead: false,
      },
    ];

    const cars = carSpecs.map((spec) => {
      const containerGroup = new THREE.Group();
      const bodyHolder = new THREE.Group();
      const fallbackMesh = createBrandCarMesh(
        carMeta.type,
        spec.color,
        spec.rim,
        carMeta.lengthMeters
      );
      bodyHolder.add(fallbackMesh);
      containerGroup.add(bodyHolder);

      // Overview beacon ring (automatically scales down & hides when zoomed close!)
      const beacon = createOverviewBeacon(spec.isLead ? accentNumber : 0x334155);
      containerGroup.add(beacon);

      trackGroup.add(containerGroup);
      return {
        ...spec,
        group: containerGroup,
        bodyHolder,
        beacon,
        currentSpeedMps: 42 * TRACK_SCALE,
        bodyRoll: 0,
      };
    });

    // Pointer & wheel interaction
    let targetRotY = -0.35;
    let targetRotX = 0.04;
    let currentZoom = targetZoomRef.current;
    let isDragging = false;
    let prevX = 0;
    let prevY = 0;
    const lookTarget = new THREE.Vector3(0, 10, 0);
    const desiredCamPos = new THREE.Vector3().copy(baseOverviewCamPos);
    const desiredLookTarget = new THREE.Vector3(0, 10, 0);

    const handlePointerDown = (e: PointerEvent) => {
      isDragging = true;
      prevX = e.clientX;
      prevY = e.clientY;
    };
    const handlePointerUp = () => {
      isDragging = false;
    };
    const handlePointerMove = (e: PointerEvent) => {
      if (isDragging && !followCarRef.current) {
        const dx = e.clientX - prevX;
        const dy = e.clientY - prevY;
        targetRotY += dx * 0.007;
        targetRotX = Math.max(-0.22, Math.min(0.42, targetRotX + dy * 0.004));
        prevX = e.clientX;
        prevY = e.clientY;
      }
    };
    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      const factor = e.deltaY > 0 ? 1.12 : 0.89;
      if (followCarRef.current) {
        targetZoomRef.current = Math.max(
          0.45,
          Math.min(2.6, targetZoomRef.current * factor)
        );
      } else {
        targetZoomRef.current = Math.max(
          0.035,
          Math.min(1.5, targetZoomRef.current * factor)
        );
      }
    };

    container.addEventListener("pointerdown", handlePointerDown);
    window.addEventListener("pointerup", handlePointerUp);
    container.addEventListener("pointermove", handlePointerMove);
    container.addEventListener("wheel", handleWheel, { passive: false });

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
    const clock = new THREE.Clock();
    let lastHudUpdate = 0;
    const worldCarPos = new THREE.Vector3();
    const worldNextPos = new THREE.Vector3();
    const worldForward = new THREE.Vector3();
    const lateralVec = new THREE.Vector3();
    const localCarPos = new THREE.Vector3();
    const localNextPos = new THREE.Vector3();
    const upVec = new THREE.Vector3(0, 1, 0);
    const localLookMat = new THREE.Matrix4();

    const animate = () => {
      animId = requestAnimationFrame(animate);
      // Pause background hero WebGL rendering while full-screen driving game or 360° showroom modal is active
      if (gameOpenRef.current || showroomOpenRef.current) {
        clock.getDelta();
        return;
      }
      const dt = Math.min(clock.getDelta(), 0.05);
      const elapsed = clock.elapsedTime;

      if (!isDragging && !followCarRef.current) {
        targetRotY += 0.0009;
      }

      if (followCarRef.current) {
        trackGroup.rotation.y += (0 - trackGroup.rotation.y) * 0.1;
        trackGroup.rotation.x += (0 - trackGroup.rotation.x) * 0.1;
      } else {
        trackGroup.rotation.y += (targetRotY - trackGroup.rotation.y) * 0.07;
        trackGroup.rotation.x += (targetRotX - trackGroup.rotation.x) * 0.07;
      }

      // Soft white studio horizon fog in chase cam so distant grid fades seamlessly into white
      scene.fog = followCarRef.current ? chaseFog : null;

      // Compute camera altitude to toggle high-altitude beacons & overview racing stripe cleanly
      const camAltitude = camera.position.length();
      const isHighOverview = !followCarRef.current && camAltitude > 80;
      overviewLineMat.opacity = isHighOverview ? 0.55 : 0.0;

      // Advance each car smoothly with realistic corner body-roll physics!
      cars.forEach((car, idx) => {
        const t = (car.distM % trueTrackLengthM) / trueTrackLengthM;
        const lookAheadT = (t + 24 / trueTrackLengthM) % 1;
        const tCurr = curve.getTangentAt(t);
        const tAhead = curve.getTangentAt(lookAheadT);
        const curvature = 1 - Math.max(0, tCurr.dot(tAhead));
        // Signed turn direction (cross product Y component) for realistic outward body roll
        const turnSign = tCurr.x * tAhead.z - tCurr.z * tAhead.x;

        const targetKmh =
          Math.max(72, Math.min(238, 236 - curvature * 920)) * car.speedScale;
        const targetMps = (targetKmh / 3.6) * TRACK_SCALE;
        car.currentSpeedMps += (targetMps - car.currentSpeedMps) * Math.min(1, dt * 2.2);
        car.distM = (car.distM + car.currentSpeedMps * dt) % trueTrackLengthM;

        const newT = car.distM / trueTrackLengthM;
        const nextT = ((car.distM + 3.5) % trueTrackLengthM) / trueTrackLengthM;
        const pos = curve.getPointAt(newT);
        const nextPos = curve.getPointAt(nextT);

        lateralVec.set(-(nextPos.z - pos.z), 0, nextPos.x - pos.x).normalize();
        const cx = pos.x + lateralVec.x * car.laneOffsetM;
        const cy = pos.y + 0.17;
        const cz = pos.z + lateralVec.z * car.laneOffsetM;

        const nx = nextPos.x + lateralVec.x * car.laneOffsetM;
        const ny = nextPos.y + 0.17;
        const nz = nextPos.z + lateralVec.z * car.laneOffsetM;

        localCarPos.set(cx, cy, cz);
        localNextPos.set(nx, ny, nz);
        car.group.position.copy(localCarPos);
        // Align +Z forward in trackGroup's LOCAL space so rotating the whole circuit
        // in Overview mode NEVER makes cars crab-walk sideways!
        localLookMat.lookAt(localNextPos, localCarPos, upVec);
        car.group.quaternion.setFromRotationMatrix(localLookMat);

        // Realistic suspension corner roll + subtle corner slip-angle yaw
        const targetRoll = Math.max(-0.08, Math.min(0.08, turnSign * 0.35));
        car.bodyRoll += (targetRoll - car.bodyRoll) * Math.min(1, dt * 6);
        car.bodyHolder.rotation.z = car.bodyRoll;
        car.bodyHolder.rotation.y = -car.bodyRoll * 0.65;

        if (isHighOverview) {
          car.beacon.visible = true;
          const beaconRadius = Math.max(5.5, camAltitude * 0.018);
          car.beacon.scale.setScalar(car.isLead ? beaconRadius : beaconRadius * 0.72);
        } else {
          car.beacon.visible = false;
        }

        if (idx === 0) {
          leadProgressRef.current = newT;
          worldCarPos.set(cx, cy, cz);
          worldNextPos.set(nx, ny, nz);

          // Move real-time shadow camera with the lead car in WORLD space (works even when trackGroup rotates!)
          trackGroup.updateMatrixWorld();
          const worldLead = localCarPos.clone().applyMatrix4(trackGroup.matrixWorld);
          sunLight.target.position.copy(worldLead);
          sunLight.position.set(worldLead.x + 18, worldLead.y + 32, worldLead.z + 14);
          sunLight.target.updateMatrixWorld();

          if (elapsed - lastHudUpdate > 0.16) {
            lastHudUpdate = elapsed;
            const speed = Math.round((car.currentSpeedMps / TRACK_SCALE) * 3.6);
            const gear =
              speed > 205
                ? 6
                : speed > 165
                  ? 5
                  : speed > 125
                    ? 4
                    : speed > 88
                      ? 3
                      : 2;
            const sector = newT < 0.33 ? "S1" : newT < 0.66 ? "S2" : "S3";
            setTelemetry({ speed, gear, sector, progress: newT });
          }
        }
      });

      // Smooth camera interpolation (Overview vs fluid Studio Chase Cam!)
      currentZoom += (targetZoomRef.current - currentZoom) * 0.1;
      if (followCarRef.current) {
        trackGroup.updateMatrixWorld();
        worldCarPos.applyMatrix4(trackGroup.matrixWorld);
        worldNextPos.applyMatrix4(trackGroup.matrixWorld);
        worldForward.subVectors(worldNextPos, worldCarPos).normalize();

        // Low, dynamic studio chase camera with subtle corner lag
        const chaseDistM = 9.0 * currentZoom;
        const chaseHeightM = 2.6 * currentZoom;
        desiredCamPos
          .copy(worldCarPos)
          .addScaledVector(worldForward, -chaseDistM)
          .add(new THREE.Vector3(0, chaseHeightM, 0));
        desiredLookTarget
          .copy(worldCarPos)
          .addScaledVector(worldForward, 7)
          .add(new THREE.Vector3(0, 1.05, 0));

        camera.position.lerp(desiredCamPos, 0.09);
        lookTarget.lerp(desiredLookTarget, 0.13);
      } else {
        desiredCamPos.copy(baseOverviewCamPos).multiplyScalar(currentZoom);
        desiredLookTarget.set(0, 6, 0);
        camera.position.lerp(desiredCamPos, 0.1);
        lookTarget.lerp(desiredLookTarget, 0.1);
      }

      camera.lookAt(lookTarget);
      renderer.render(scene, camera);
    };

    animate();

    return () => {
      cancelAnimationFrame(animId);
      resizeObserver.disconnect();
      container.removeEventListener("pointerdown", handlePointerDown);
      window.removeEventListener("pointerup", handlePointerUp);
      container.removeEventListener("pointermove", handlePointerMove);
      container.removeEventListener("wheel", handleWheel);

      quadGridGeo.dispose();
      quadGridMat.dispose();
      roadGeo.dispose();
      roadMat.dispose();
      asphaltTex?.dispose();
      leftRailGeo.dispose();
      rightRailGeo.dispose();
      railMat.dispose();
      overviewLineGeo.dispose();
      overviewLineMat.dispose();
      sfLineGeo.dispose();
      sfLineMat.dispose();
      checkeredTex?.dispose();
      gantryPillarGeo.dispose();
      gantryMat.dispose();
      crossBeamGeo.dispose();
      crossBeamMat.dispose();
      envTarget.dispose();
      renderer.dispose();
    };
  }, [activeCircuit]);

  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-xs">
      {/* Compact Clean Editorial Intro Header */}
      <div className="flex flex-col justify-between gap-4 border-b border-slate-200/80 px-6 py-5 sm:px-8 lg:flex-row lg:items-end">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <Badge
              variant="secondary"
              className="rounded-full border border-rose-200/80 bg-rose-50 px-3 py-0.5 text-xs font-semibold text-rose-700"
            >
              <Sparkles className="mr-1 size-3" />
              2026~2027 국내 드라이빙 센터 & 모터스튜디오 허브
            </Badge>
            <span className="font-mono text-xs text-slate-400">
              5 VENUES · 16 PROGRAMS
            </span>
          </div>

          <h1 className="text-2xl font-extrabold tracking-tight text-slate-950 sm:text-3xl">
            제각각인 드라이빙 센터,{" "}
            <span className="text-rose-600">체험·가격·일정</span>을 한눈에.
          </h1>
        </div>

        <p className="max-w-md text-xs leading-relaxed text-slate-500 sm:text-sm">
          실제 GPS · 고저차 · 1:1 미터 스케일(트랙 폭 {activeCircuit.trackWidthMeters}m,
          차량 {activeCarMeta.lengthMeters}m)로 구현된 국내 4개 서킷을 직접 돌려보고
          실차 시점으로 체험해 보세요.
        </p>
      </div>

      {/* Large Full-Width Interactive 1:1 Scale 3D Circuit Stage */}
      <div className="relative flex flex-col bg-gradient-to-br from-[#F8FAFC] via-[#FFFFFF] to-[#F1F5F9]">
        {/* Top Overlay: Circuit Info + Camera Mode Switch + Live Telemetry */}
        <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 px-4 pt-4 sm:px-6">
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-2 rounded-full border border-slate-200/90 bg-white/95 px-3.5 py-1.5 shadow-2xs backdrop-blur-xs">
              <span
                className="size-2 rounded-full animate-pulse"
                style={{ backgroundColor: activeCircuit.accentHex }}
              />
              <span className="text-xs font-bold text-slate-900">
                {activeCircuit.name}
              </span>
              <span className="hidden text-xs text-slate-400 sm:inline">
                · {activeCircuit.location}
              </span>
            </div>

            {/* Instant Camera View Switcher */}
            <div className="inline-flex items-center rounded-full border border-slate-200/90 bg-white/95 p-0.5 shadow-2xs backdrop-blur-xs">
              <button
                type="button"
                onClick={() => handleSelectMode(false)}
                className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold transition ${
                  !followCar
                    ? "bg-slate-950 text-white"
                    : "text-slate-600 hover:text-slate-950"
                }`}
              >
                <Compass className="size-3.5" />
                전체 서킷
              </button>
              <button
                type="button"
                onClick={() => handleSelectMode(true)}
                className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold transition ${
                  followCar
                    ? "bg-rose-600 text-white"
                    : "text-slate-600 hover:text-slate-950"
                }`}
              >
                <Crosshair className="size-3.5" />
                실차 시점 (1:1)
              </button>
            </div>

            <button
              type="button"
              onClick={() => setShowroomOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-full border border-sky-200/90 bg-sky-50/95 px-3 py-1.5 text-xs font-bold text-sky-700 shadow-2xs backdrop-blur-xs transition hover:border-sky-400 hover:bg-sky-600 hover:text-white"
              title="360° 3D 차량 쇼룸 열기 (BMW M4 · AMG GT3 Evo)"
            >
              <Rotate3d className="size-3.5" />
              360° 3D 쇼룸
            </button>
          </div>

          {/* Live Speed / Gear / Sector HUD */}
          <div className="flex items-center gap-2.5 rounded-full border border-slate-200/90 bg-white/95 px-3.5 py-1.5 font-mono text-xs font-semibold text-slate-700 shadow-2xs backdrop-blur-xs">
            <Gauge className="size-3.5 text-slate-500" />
            <span className="w-[74px] text-right tabular-nums">
              {telemetry.speed} KM/H
            </span>
            <span className="text-slate-300">|</span>
            <span style={{ color: activeCircuit.accentHex }}>
              G{telemetry.gear}
            </span>
            <span className="text-slate-300">|</span>
            <span>{telemetry.sector}</span>
          </div>
        </div>

        {/* Big 3D Canvas Viewport */}
        <div className="relative">
          {webglReady ? (
            <div
              ref={mountRef}
              className="h-[360px] w-full cursor-grab active:cursor-grabbing sm:h-[430px] lg:h-[470px]"
              title="드래그하여 회전, 마우스 휠로 확대/축소"
            />
          ) : (
            <div className="flex h-[380px] items-center justify-center text-xs text-slate-400">
              WebGL 3D 프리뷰를 지원하지 않는 환경입니다.
            </div>
          )}

          {/* Bottom-Left: Clickable 2D Minimap (Launches Full-Screen Driving Game!) + Active Car Badge */}
          <div className="pointer-events-none absolute bottom-3 left-4 z-10 flex items-end gap-2.5 sm:left-6">
            <button
              type="button"
              onClick={() => setGameOpen(true)}
              title="클릭하여 1랩 타임어택 드라이빙 게임 시작!"
              className="group pointer-events-auto relative flex size-22 flex-col items-center justify-center rounded-xl border border-slate-200/90 bg-white/95 p-1.5 shadow-sm backdrop-blur-xs transition hover:-translate-y-0.5 hover:border-rose-400 hover:shadow-md active:scale-95 sm:size-24"
            >
              <svg viewBox="0 0 100 100" className="size-full overflow-visible">
                <path
                  d={minimap.pathD}
                  fill="none"
                  stroke="#cbd5e1"
                  strokeWidth="5"
                  strokeLinejoin="round"
                />
                <path
                  d={minimap.pathD}
                  fill="none"
                  stroke="#334155"
                  strokeWidth="2.4"
                  strokeLinejoin="round"
                />
                <circle
                  cx={activeMinimapDot[0]}
                  cy={activeMinimapDot[1]}
                  r="5.5"
                  fill={activeCircuit.accentHex}
                  stroke="#ffffff"
                  strokeWidth="2"
                />
              </svg>
              <span className="absolute -bottom-2 inline-flex items-center gap-0.5 rounded-full bg-rose-600 px-2 py-0.5 text-[9px] font-extrabold tracking-wide text-white shadow-xs transition group-hover:bg-rose-700">
                <Play className="size-2.5 fill-current" />
                GAME
              </span>
            </button>

            <div className="flex flex-col gap-1">
              <div className="inline-flex items-center gap-1.5 rounded-full border border-slate-200/90 bg-white/90 px-3 py-1 text-xs font-semibold text-slate-800 shadow-2xs backdrop-blur-xs">
                <CarFront
                  className="size-3.5"
                  style={{ color: activeCircuit.accentHex }}
                />
                {activeCarMeta.displayName}
                <span className="font-mono text-[10px] text-slate-400">
                  {activeCarMeta.lengthMeters}m
                </span>
              </div>
              <div className="inline-flex items-center gap-1.5 rounded-full border border-slate-200/80 bg-white/85 px-2.5 py-0.5 text-[10px] font-medium text-slate-500 backdrop-blur-xs">
                <Ruler className="size-3 text-slate-400" />
                1:1 실측 기반 · 스튜디오 서킷 · 실시간 그림자
              </div>
            </div>
          </div>

          {/* Bottom-Right: Zoom & Reset Controls */}
          <div className="absolute right-4 bottom-3 z-10 flex items-center gap-1.5 sm:right-6">
            <div className="inline-flex items-center overflow-hidden rounded-full border border-slate-200/90 bg-white/95 shadow-2xs backdrop-blur-xs">
              <button
                type="button"
                onClick={handleZoomIn}
                title="확대 (마우스 휠 위로)"
                className="px-2.5 py-1.5 text-slate-600 transition hover:bg-slate-100 hover:text-slate-950"
              >
                <Plus className="size-3.5" />
              </button>
              <button
                type="button"
                onClick={handleZoomOut}
                title="축소 (마우스 휠 아래로)"
                className="border-x border-slate-200/80 px-2.5 py-1.5 text-slate-600 transition hover:bg-slate-100 hover:text-slate-950"
              >
                <Minus className="size-3.5" />
              </button>
              <button
                type="button"
                onClick={handleResetView}
                title="기본 시점으로 초기화"
                className="px-2.5 py-1.5 text-slate-500 transition hover:bg-slate-100 hover:text-slate-950"
              >
                <RotateCcw className="size-3.5" />
              </button>
            </div>

            <span className="pointer-events-none hidden items-center gap-1 rounded-full bg-white/85 px-2.5 py-1 text-[11px] font-medium text-slate-500 backdrop-blur-xs sm:inline-flex">
              <Rotate3d className="size-3" />
              드래그 · 휠 줌
            </span>
          </div>
        </div>

        {/* Bottom Bar: Circuit Selector + Real Specs */}
        <div className="relative z-10 border-t border-slate-200/80 bg-white px-4 py-3.5 sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1.5">
              {CIRCUITS.map((c, idx) => {
                const isActive = idx === activeIndex;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setActiveIndex(idx)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                      isActive
                        ? "bg-slate-950 text-white shadow-xs"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200/80 hover:text-slate-950"
                    }`}
                  >
                    {c.shortLabel}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 tabular-nums">
              <span className="inline-flex items-center gap-1 font-medium text-slate-700">
                <MapPin className="size-3.5 text-slate-400" />
                실측 {activeCircuit.lengthKm} ({activeCircuit.lengthMeters.toLocaleString()}m)
              </span>
              <span className="inline-flex items-center gap-1">
                <Mountain className="size-3.5 text-slate-400" />
                {activeCircuit.elevation}
              </span>
              <span
                className="rounded-md px-2 py-0.5 font-semibold"
                style={{
                  backgroundColor: `${activeCircuit.accentHex}15`,
                  color: activeCircuit.accentHex,
                }}
              >
                {activeCircuit.seasonTag}
              </span>
            </div>
          </div>
        </div>
      </div>
      {/* Full-Screen Pedal-Only 1-Lap Time Attack Game Overlay */}
      {gameOpen && (
        <CircuitGameModal
          initialCircuitId={activeCircuit.id}
          onClose={() => setGameOpen(false)}
        />
      )}

      {/* Full-Screen 360° 3D Showroom Overlay (BMW M4 · AMG GT 63 S · Hyundai N Vision 74) */}
      {showroomOpen && (
        <CarShowroomModal
          initialCarId={
            activeCircuit.id === "amg"
              ? "amg-gt"
              : activeCircuit.id === "bmw"
                ? "m4"
                : "n-vision-74"
          }
          onClose={() => setShowroomOpen(false)}
        />
      )}
    </section>
  );
}
