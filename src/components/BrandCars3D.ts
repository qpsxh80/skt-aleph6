import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

export type BrandCarType = "m4" | "amg-gt" | "n-vision-74";

export interface VehiclePhysicsSpec {
  /** Real-world peak launch traction limit (in G) */
  maxTractionG: number;
  /** Effective power-to-mass ratio P_eff / m (m^2/s^3) governing 100-250 km/h pull */
  powerToMass: number;
  /** Real-world top speed (km/h) */
  topSpeedKmh: number;
  /** Rolling resistance deceleration (m/s^2) */
  rollResistMs2: number;
  /** Aerodynamic drag coefficient (1/m): a_drag = aeroDragCoeff * v^2 */
  aeroDragCoeff: number;
  /** Off-throttle engine braking / EV regenerative braking (m/s^2) */
  engineBrakeMs2: number;
  /** Full-braking tire + hydraulic deceleration (in G) */
  brakeG: number;
  /** Extra high-speed aero downforce braking assist (1/m) */
  aeroBrakeCoeff: number;
  /** Corner grip multiplier relative to baseline track safe speed */
  cornerGripMult: number;
  /** Speed thresholds (km/h) for each gear (1..N) */
  gearThresholdsKmh: number[];
  /** Human-readable drivetrain badge for HUD */
  specSummary: string;
}

export interface BrandCarMeta {
  type: BrandCarType;
  displayName: string;
  lengthMeters: number;
  leadColor: number;
  chaseColors: [number, number];
  rimColors: [number, number, number];
  physics: VehiclePhysicsSpec;
}

export const VEHICLE_PHYSICS_SPECS: Record<BrandCarType, VehiclePhysicsSpec> = {
  // BMW M4 Competition xDrive (G82): 530 PS, 1,775 kg, 0-100 in 3.53s, 0-200 in 11.67s, 290 km/h, 100-0 in 32.3m
  m4: {
    maxTractionG: 0.86,
    powerToMass: 178,
    topSpeedKmh: 290,
    rollResistMs2: 0.16,
    aeroDragCoeff: 0.00031,
    engineBrakeMs2: 0.92,
    brakeG: 1.18,
    aeroBrakeCoeff: 0.00028,
    cornerGripMult: 1.03,
    gearThresholdsKmh: [0, 56, 94, 134, 174, 214, 250, 276],
    specSummary: "530 PS · 8단 · 0-100 3.5초",
  },
  // Mercedes-AMG GT 63 S 4-Door Coupé: 639 PS, 2,120 kg, 0-100 in 3.23s, 0-200 in 10.46s, 315 km/h, 100-0 in 34.0m
  "amg-gt": {
    maxTractionG: 0.94,
    powerToMass: 192,
    topSpeedKmh: 315,
    rollResistMs2: 0.17,
    aeroDragCoeff: 0.000265,
    engineBrakeMs2: 0.88,
    brakeG: 1.12,
    aeroBrakeCoeff: 0.00025,
    cornerGripMult: 0.98,
    gearThresholdsKmh: [0, 54, 88, 124, 162, 200, 236, 268, 294],
    specSummary: "639 PS · 9단 · 0-100 3.2초",
  },
  // Hyundai N Vision 74: 680 PS Dual Rear Motors + Hydrogen Hybrid, 0-100 in 3.57s, 0-200 in 11.16s, 255 km/h, 100-0 in 31.5m
  "n-vision-74": {
    maxTractionG: 0.83,
    powerToMass: 204,
    topSpeedKmh: 255,
    rollResistMs2: 0.18,
    aeroDragCoeff: 0.00046,
    engineBrakeMs2: 2.05, // strong EV regenerative braking on lift-off!
    brakeG: 1.20,
    aeroBrakeCoeff: 0.00042, // widebody GT wing downforce braking assist!
    cornerGripMult: 1.04,
    gearThresholdsKmh: [0, 48, 82, 118, 152, 184, 212, 236],
    specSummary: "680 PS · 회생제동 · 0-100 3.6초",
  },
};

/**
 * Integrates one physics step of real-world longitudinal acceleration, aerodynamic drag,
 * engine/regenerative coasting, and downforce-assisted braking (returns next speed in km/h).
 */
export function stepVehicleLongitudinalPhysics(
  speedKmh: number,
  accel: boolean,
  brake: boolean,
  spec: VehiclePhysicsSpec,
  dt: number
): number {
  const v = Math.max(0, speedKmh / 3.6);
  const vMax = spec.topSpeedKmh / 3.6;
  const aeroDrag = spec.rollResistMs2 + spec.aeroDragCoeff * v * v;

  let aMs2: number;
  if (brake) {
    // Full hydraulic + tire braking + high-speed downforce & aero drag assist
    aMs2 = -(spec.brakeG * 9.81 + spec.aeroBrakeCoeff * v * v + aeroDrag);
  } else if (accel) {
    // Traction-limited launch -> power-limited midrange -> aero-limited top speed
    const drive = Math.min(spec.maxTractionG * 9.81, spec.powerToMass / Math.max(v, 1.0));
    // Smooth electronic limiter taper in the final 1% of top speed
    const limiterFade = v > vMax * 0.99 ? Math.max(0, (vMax - v) / (vMax * 0.01)) : 1.0;
    aMs2 = drive * limiterFade - aeroDrag;
  } else {
    // Natural coasting: engine braking (or EV regen on N Vision 74) + aero drag
    aMs2 = -(spec.engineBrakeMs2 + aeroDrag);
  }

  const nextV = Math.max(0, Math.min(vMax, v + aMs2 * dt));
  return nextV * 3.6;
}

/** Returns real average braking deceleration (m/s^2) for kinematic braking-distance lookahead */
export function getVehicleBrakingDecelMs2(spec: VehiclePhysicsSpec, speedKmh: number): number {
  const v = Math.max(0, speedKmh / 3.6);
  // Conservative 94% effective decel margin so braking line & AI never brake late!
  return (spec.brakeG * 9.81 + (spec.aeroBrakeCoeff + spec.aeroDragCoeff) * (v * v * 0.45) + spec.rollResistMs2) * 0.94;
}

/** Returns current gear (1..N) based on real model transmission shift thresholds */
export function getVehicleGear(speedKmh: number, spec: VehiclePhysicsSpec): number {
  const thresholds = spec.gearThresholdsKmh;
  for (let g = thresholds.length - 1; g >= 0; g--) {
    if (speedKmh >= thresholds[g]) return g + 1;
  }
  return 1;
}

export const CIRCUIT_CAR_MAP: Record<string, BrandCarMeta> = {
  bmw: {
    type: "m4",
    displayName: "BMW M4 Competition",
    lengthMeters: 4.8,
    leadColor: 0x084c3e, // Isle of Man Green
    chaseColors: [0x0b95d8, 0xf1f5f9], // Riviera Blue, Alpine White
    rimColors: [0x1f242c, 0xc49a52, 0xd4dce6],
    physics: VEHICLE_PHYSICS_SPECS.m4,
  },
  amg: {
    type: "amg-gt",
    displayName: "Mercedes-AMG GT 63 S",
    lengthMeters: 4.87,
    leadColor: 0x161920, // Stealth Matte Black Wrap
    chaseColors: [0xb4becb, 0x334155], // Silver Arrow, Graphite Grey
    rimColors: [0x1c2028, 0xcbd5e1, 0x262c36],
    physics: VEHICLE_PHYSICS_SPECS["amg-gt"],
  },
  "hmg-taean": {
    type: "n-vision-74",
    displayName: "Hyundai N Vision 74",
    lengthMeters: 4.95,
    leadColor: 0xb4beca, // Cyber Silver (Hyundai Motorstudio concept!)
    chaseColors: [0x262b33, 0x0b75d8], // Stealth Graphite, Performance Blue
    rimColors: [0xe6ebf2, 0x1c2028, 0xb89248],
    physics: VEHICLE_PHYSICS_SPECS["n-vision-74"],
  },
  inje: {
    type: "n-vision-74",
    displayName: "Hyundai N Vision 74",
    lengthMeters: 4.95,
    leadColor: 0xb4beca, // Cyber Silver
    chaseColors: [0x262b33, 0x0b75d8],
    rimColors: [0xe6ebf2, 0x1c2028, 0xb89248],
    physics: VEHICLE_PHYSICS_SPECS["n-vision-74"],
  },
};

let softShadowTex: THREE.CanvasTexture | null = null;
let taillightGlowTex: THREE.CanvasTexture | null = null;
let bmwLogoTex: THREE.CanvasTexture | null = null;
let mercedesLogoTex: THREE.CanvasTexture | null = null;
let genesisLogoTex: THREE.CanvasTexture | null = null;
const glbBaseCache = new Map<string, Promise<THREE.Group | null>>();

export interface BrandCarDynamicsRig {
  frontSteer: THREE.Group[];
  allSpin: THREE.Group[];
  tailMats: THREE.MeshStandardMaterial[];
  tailSprites: THREE.Sprite[];
  brakeBounceLight: THREE.PointLight | null;
  currentSteer: number;
  currentBrake: number;
}

/** Showroom-identical smooth radial additive glow texture for real taillight halos */
function getTaillightGlowTexture(): THREE.CanvasTexture | null {
  if (taillightGlowTex) return taillightGlowTex;
  if (typeof document === "undefined") return null;

  const size = 128;
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d");
  if (!ctx) return null;

  const grad = ctx.createRadialGradient(size / 2, size / 2, 2, size / 2, size / 2, size / 2);
  grad.addColorStop(0, "rgba(255, 225, 225, 0.96)");
  grad.addColorStop(0.24, "rgba(255, 24, 42, 0.78)");
  grad.addColorStop(0.58, "rgba(220, 12, 28, 0.22)");
  grad.addColorStop(1, "rgba(220, 12, 28, 0)");

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  taillightGlowTex = new THREE.CanvasTexture(c);
  taillightGlowTex.needsUpdate = true;
  return taillightGlowTex;
}

/**
 * Automatically locates the 4 separate wheel nodes (and front brake calipers) inside a loaded GLB,
 * wraps each wheel in centered steerPivot (Y-axis steering) + spinPivot (X-axis rolling),
 * and attaches front calipers to steerPivot so calipers turn with the knuckle without spinning!
 */
function setupGlbWheelRig(carRoot: THREE.Object3D): {
  frontSteer: THREE.Group[];
  allSpin: THREE.Group[];
} {
  carRoot.updateMatrixWorld(true);
  const fullBox = new THREE.Box3().setFromObject(carRoot);
  const carCenter = new THREE.Vector3();
  fullBox.getCenter(carCenter);

  const wheelNodes: THREE.Object3D[] = [];
  const brakeNodes: THREE.Object3D[] = [];

  const isWheelName = (name: string) =>
    /^mycar[-_.\s]?wheel(?!brake)/i.test(name);
  const isBrakeName = (name: string) =>
    /^mycar[-_.\s]?wheelbrake/i.test(name);

  const collectTopLevel = (node: THREE.Object3D) => {
    if (isWheelName(node.name)) {
      wheelNodes.push(node);
      return; // don't descend into primitive children of the same wheel
    }
    if (isBrakeName(node.name)) {
      brakeNodes.push(node);
      return;
    }
    for (const child of node.children) {
      collectTopLevel(child);
    }
  };
  collectTopLevel(carRoot);

  const frontSteer: THREE.Group[] = [];
  const allSpin: THREE.Group[] = [];
  const frontWheelInfos: { steerPivot: THREE.Group; worldCenter: THREE.Vector3 }[] = [];

  for (const wNode of wheelNodes) {
    const parent = wNode.parent;
    if (!parent) continue;
    const wBox = new THREE.Box3().setFromObject(wNode);
    if (wBox.isEmpty()) continue;
    const worldCenter = new THREE.Vector3();
    wBox.getCenter(worldCenter);
    const localCenter = parent.worldToLocal(worldCenter.clone());

    const steerPivot = new THREE.Group();
    steerPivot.name = `SteerPivot_${wNode.name}`;
    steerPivot.position.copy(localCenter);

    const spinPivot = new THREE.Group();
    spinPivot.name = `SpinPivot_${wNode.name}`;

    parent.add(steerPivot);
    steerPivot.add(spinPivot);

    wNode.position.sub(localCenter);
    spinPivot.add(wNode);

    allSpin.push(spinPivot);
    if (worldCenter.z > carCenter.z) {
      frontSteer.push(steerPivot);
      frontWheelInfos.push({ steerPivot, worldCenter });
    }
  }

  // Attach front brake calipers to their matching front steerPivot (turns with wheel, never spins!)
  for (const bNode of brakeNodes) {
    const parent = bNode.parent;
    if (!parent) continue;
    const bBox = new THREE.Box3().setFromObject(bNode);
    if (bBox.isEmpty()) continue;
    const bCenter = new THREE.Vector3();
    bBox.getCenter(bCenter);
    if (bCenter.z <= carCenter.z) continue;

    let best: { steerPivot: THREE.Group; worldCenter: THREE.Vector3 } | null = null;
    let bestDist = Infinity;
    for (const fw of frontWheelInfos) {
      if (Math.sign(fw.worldCenter.x) !== Math.sign(bCenter.x)) continue;
      const d = fw.worldCenter.distanceTo(bCenter);
      if (d < bestDist) {
        bestDist = d;
        best = fw;
      }
    }
    if (best && bestDist < 0.08) {
      const localPivot = parent.worldToLocal(best.worldCenter.clone());
      bNode.position.sub(localPivot);
      best.steerPivot.add(bNode);
    }
  }

  return { frontSteer, allSpin };
}

/**
 * Updates front-wheel steering angle, 4-wheel rolling spin, and Showroom-grade taillight LEDs + halos.
 */
export function updateBrandCarDynamics(
  carGroup: THREE.Group,
  targetSteerRad: number,
  spinDeltaRad: number,
  isBraking: boolean,
  dt: number
): void {
  const rig = carGroup.userData.carRig as BrandCarDynamicsRig | undefined;
  if (!rig) return;

  // Smooth front wheel steering response
  const steerLerp = Math.min(1, dt * 13);
  rig.currentSteer += (targetSteerRad - rig.currentSteer) * steerLerp;
  for (const pivot of rig.frontSteer) {
    pivot.rotation.y = rig.currentSteer;
  }

  // Spin all 4 wheels realistically around X axis (+Z forward => +X roll)
  if (spinDeltaRad !== 0) {
    for (const spin of rig.allSpin) {
      spin.rotation.x += spinDeltaRad;
    }
  }

  // Smooth Showroom-grade brake light flare (running tail light -> intense braking ruby LEDs + halos!)
  const targetBrake = isBraking ? 1 : 0;
  const brakeLerp = Math.min(1, dt * (isBraking ? 18 : 10));
  rig.currentBrake += (targetBrake - rig.currentBrake) * brakeLerp;
  const b = rig.currentBrake;

  const emIntensity = 2.6 + b * 6.4;
  for (const m of rig.tailMats) {
    m.emissive.setHex(0xff1024);
    m.emissiveIntensity = emIntensity;
  }

  const spriteOpacity = 0.24 + b * 0.68;
  const spriteScale = 0.055 + b * 0.048;
  for (const sp of rig.tailSprites) {
    sp.material.opacity = spriteOpacity;
    sp.scale.set(spriteScale * 1.25, spriteScale * 0.85, 1);
  }

  if (rig.brakeBounceLight) {
    rig.brakeBounceLight.intensity = 0.65 + b * 4.2;
  }
}

/** Cached GLB loader (normalized to 0.48 local units, +Z forward, Y=0 ground!) */
function loadGlbModelBase(url: string): Promise<THREE.Group | null> {
  if (typeof window === "undefined") return Promise.resolve(null);
  const cached = glbBaseCache.get(url);
  if (cached) return cached;

  const promise = new Promise<THREE.Group | null>((resolve) => {
    const loader = new GLTFLoader();
    loader.load(
      url,
      (gltf) => {
        const root = gltf.scene;
        root.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(root);
        const size = new THREE.Vector3();
        const center = new THREE.Vector3();
        box.getSize(size);
        box.getCenter(center);

        const wrapper = new THREE.Group();
        const len = Math.max(size.z, 0.001);
        const normScale = 0.48 / len;
        root.scale.setScalar(normScale);
        root.position.set(-center.x * normScale, -box.min.y * normScale, -center.z * normScale);
        wrapper.add(root);
        resolve(wrapper);
      },
      undefined,
      () => {
        resolve(null);
      }
    );
  });

  glbBaseCache.set(url, promise);
  return promise;
}

function getSoftShadowTexture(): THREE.CanvasTexture | null {
  if (softShadowTex) return softShadowTex;
  if (typeof document === "undefined") return null;

  const s = 128;
  const c = document.createElement("canvas");
  c.width = s;
  c.height = s;
  const ctx = c.getContext("2d");
  if (!ctx) return null;

  const grad = ctx.createRadialGradient(s / 2, s / 2, s * 0.08, s / 2, s / 2, s * 0.48);
  grad.addColorStop(0, "rgba(2, 6, 23, 0.56)");
  grad.addColorStop(0.55, "rgba(2, 6, 23, 0.22)");
  grad.addColorStop(1, "rgba(2, 6, 23, 0)");

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, s, s);

  softShadowTex = new THREE.CanvasTexture(c);
  softShadowTex.needsUpdate = true;
  return softShadowTex;
}

/** Crisp BMW Roundel Emblem */
function getBmwLogoTexture(): THREE.CanvasTexture | null {
  if (bmwLogoTex) return bmwLogoTex;
  if (typeof document === "undefined") return null;

  const s = 128;
  const c = document.createElement("canvas");
  c.width = s;
  c.height = s;
  const ctx = c.getContext("2d");
  if (!ctx) return null;

  const cx = 64;
  const cy = 64;

  // Outer chrome rim
  ctx.fillStyle = "#e2e8f0";
  ctx.beginPath();
  ctx.arc(cx, cy, 60, 0, Math.PI * 2);
  ctx.fill();

  // Black BMW ring
  ctx.fillStyle = "#0b0f17";
  ctx.beginPath();
  ctx.arc(cx, cy, 54, 0, Math.PI * 2);
  ctx.fill();

  // Inner silver ring
  ctx.strokeStyle = "#cbd5e1";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx, cy, 38, 0, Math.PI * 2);
  ctx.stroke();

  // Iconic Blue & White quarters
  const r = 36;
  ctx.fillStyle = "#0284c7";
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.arc(cx, cy, r, Math.PI, Math.PI * 1.5);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.arc(cx, cy, r, 0, Math.PI * 0.5);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.arc(cx, cy, r, Math.PI * 1.5, Math.PI * 2);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.arc(cx, cy, r, Math.PI * 0.5, Math.PI);
  ctx.closePath();
  ctx.fill();

  bmwLogoTex = new THREE.CanvasTexture(c);
  bmwLogoTex.colorSpace = THREE.SRGBColorSpace;
  return bmwLogoTex;
}

/** Crisp Mercedes-Benz Three-Pointed Star Emblem */
function getMercedesLogoTexture(): THREE.CanvasTexture | null {
  if (mercedesLogoTex) return mercedesLogoTex;
  if (typeof document === "undefined") return null;

  const s = 128;
  const c = document.createElement("canvas");
  c.width = s;
  c.height = s;
  const ctx = c.getContext("2d");
  if (!ctx) return null;

  const cx = 64;
  const cy = 64;

  // Dark subtle backing disc so star pops cleanly on any car color
  ctx.fillStyle = "rgba(15, 23, 42, 0.85)";
  ctx.beginPath();
  ctx.arc(cx, cy, 58, 0, Math.PI * 2);
  ctx.fill();

  // Outer chrome ring
  ctx.strokeStyle = "#f1f5f9";
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.arc(cx, cy, 54, 0, Math.PI * 2);
  ctx.stroke();

  // Classic 3-pointed metallic star (top, bottom-right, bottom-left)
  const outerR = 50;
  const innerR = 11;
  ctx.fillStyle = "#f8fafc";
  ctx.beginPath();
  for (let i = 0; i < 3; i++) {
    const tipAngle = -Math.PI / 2 + (i * Math.PI * 2) / 3;
    const midAngle = tipAngle + Math.PI / 3;
    const tx = cx + Math.cos(tipAngle) * outerR;
    const ty = cy + Math.sin(tipAngle) * outerR;
    const mx = cx + Math.cos(midAngle) * innerR;
    const my = cy + Math.sin(midAngle) * innerR;
    if (i === 0) ctx.moveTo(tx, ty);
    else ctx.lineTo(tx, ty);
    ctx.lineTo(mx, my);
  }
  ctx.closePath();
  ctx.fill();

  mercedesLogoTex = new THREE.CanvasTexture(c);
  mercedesLogoTex.colorSpace = THREE.SRGBColorSpace;
  return mercedesLogoTex;
}

/** Crisp Genesis Winged Crest Emblem */
function getGenesisLogoTexture(): THREE.CanvasTexture | null {
  if (genesisLogoTex) return genesisLogoTex;
  if (typeof document === "undefined") return null;

  const w = 192;
  const h = 64;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d");
  if (!ctx) return null;

  const cx = w / 2;
  const cy = h / 2;

  // Sculpted metallic silver twin wings (left & right)
  ctx.fillStyle = "#f1f5f9";
  ctx.strokeStyle = "#334155";
  ctx.lineWidth = 2;

  for (const dir of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(cx + dir * 20, cy - 16);
    ctx.lineTo(cx + dir * 88, cy - 12);
    ctx.lineTo(cx + dir * 74, cy + 4);
    ctx.lineTo(cx + dir * 56, cy + 14);
    ctx.lineTo(cx + dir * 22, cy + 14);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Wing feather lines
    ctx.strokeStyle = "#64748b";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx + dir * 28, cy - 4);
    ctx.lineTo(cx + dir * 76, cy - 4);
    ctx.moveTo(cx + dir * 28, cy + 5);
    ctx.lineTo(cx + dir * 60, cy + 5);
    ctx.stroke();
    ctx.strokeStyle = "#334155";
  }

  // Center black-and-silver hexagonal Genesis crest shield
  ctx.fillStyle = "#0f172a";
  ctx.strokeStyle = "#f8fafc";
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(cx - 22, cy - 18);
  ctx.lineTo(cx + 22, cy - 18);
  ctx.lineTo(cx + 26, cy);
  ctx.lineTo(cx, cy + 20);
  ctx.lineTo(cx - 26, cy);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Subtle gold/white G bar inside crest
  ctx.fillStyle = "#f8fafc";
  ctx.font = "bold 18px sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("G", cx, cy);

  genesisLogoTex = new THREE.CanvasTexture(c);
  genesisLogoTex.colorSpace = THREE.SRGBColorSpace;
  return genesisLogoTex;
}

function createSoftContactShadow(width: number, length: number): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(width, length);
  geo.rotateX(-Math.PI / 2);
  const tex = getSoftShadowTexture();
  const mat = new THREE.MeshBasicMaterial({
    map: tex ?? undefined,
    color: tex ? 0xffffff : 0x020617,
    transparent: true,
    opacity: tex ? 0.8 : 0.18,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = 0.004;
  return mesh;
}

function createExtrudedProfile(
  profileZY: [number, number][],
  width: number,
  bevelSize = 0.014,
  bevelSegments = 3
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(profileZY[0][0], profileZY[0][1]);
  for (let i = 1; i < profileZY.length; i++) {
    shape.lineTo(profileZY[i][0], profileZY[i][1]);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.01, width - bevelSize * 2),
    bevelEnabled: true,
    bevelThickness: bevelSize,
    bevelSize,
    bevelSegments,
  });
  geo.translate(0, 0, -(width - bevelSize * 2) / 2);
  geo.rotateY(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

function addCleanWheels(
  group: THREE.Group,
  halfTrack: number,
  frontZ: number,
  rearZ: number,
  radius: number,
  tireWidth: number,
  rimColor: number,
  caliperColor: number
) {
  const tireGeo = new THREE.CylinderGeometry(radius, radius, tireWidth, 24);
  tireGeo.rotateZ(Math.PI / 2);
  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x111827,
    roughness: 0.88,
    metalness: 0.04,
    envMapIntensity: 0.15,
  });

  const rimRingGeo = new THREE.TorusGeometry(radius * 0.68, radius * 0.055, 8, 24);
  rimRingGeo.rotateY(Math.PI / 2);
  const rimMat = new THREE.MeshStandardMaterial({
    color: rimColor,
    roughness: 0.32,
    metalness: 0.78,
    envMapIntensity: 0.65,
  });

  const spokeGeo = new THREE.BoxGeometry(0.005, radius * 1.28, radius * 0.09);
  const discGeo = new THREE.CylinderGeometry(radius * 0.52, radius * 0.52, 0.006, 18);
  discGeo.rotateZ(Math.PI / 2);
  const discMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    roughness: 0.4,
    metalness: 0.75,
  });

  const caliperGeo = new THREE.BoxGeometry(0.01, radius * 0.36, radius * 0.22);
  const caliperMat = new THREE.MeshStandardMaterial({
    color: caliperColor,
    roughness: 0.35,
    metalness: 0.2,
  });

  const positions: [number, number, number, boolean][] = [
    [-halfTrack, frontZ, -1, true],
    [halfTrack, frontZ, 1, true],
    [-halfTrack, rearZ, -1, false],
    [halfTrack, rearZ, 1, false],
  ];

  const frontSteer: THREE.Group[] = [];
  const allSpin: THREE.Group[] = [];

  for (const [x, z, side, isFront] of positions) {
    const steerPivot = new THREE.Group();
    steerPivot.position.set(x, radius, z);

    const spinPivot = new THREE.Group();
    steerPivot.add(spinPivot);

    spinPivot.add(new THREE.Mesh(tireGeo, tireMat));

    const outerX = side * (tireWidth * 0.5 + 0.001);
    const ring = new THREE.Mesh(rimRingGeo, rimMat);
    ring.position.x = outerX;
    spinPivot.add(ring);

    for (let s = 0; s < 5; s++) {
      const spoke = new THREE.Mesh(spokeGeo, rimMat);
      spoke.position.x = outerX - side * 0.001;
      spoke.rotation.x = (s * Math.PI) / 5;
      spinPivot.add(spoke);
    }

    const disc = new THREE.Mesh(discGeo, discMat);
    disc.position.x = outerX - side * 0.006;
    spinPivot.add(disc);

    // Caliper stays attached to steerPivot (turns with front wheel, never spins!)
    const caliper = new THREE.Mesh(caliperGeo, caliperMat);
    caliper.position.set(outerX - side * 0.005, radius * 0.06, -radius * 0.3);
    steerPivot.add(caliper);

    group.add(steerPivot);
    allSpin.push(spinPivot);
    if (isFront) frontSteer.push(steerPivot);
  }

  return { frontSteer, allSpin };
}

function createLogoMesh(
  tex: THREE.CanvasTexture | null,
  width: number,
  height: number,
  isCircle = false
): THREE.Mesh {
  const geo = isCircle
    ? new THREE.CircleGeometry(width / 2, 24)
    : new THREE.PlaneGeometry(width, height);
  const mat = new THREE.MeshBasicMaterial({
    map: tex ?? undefined,
    color: 0xffffff,
    transparent: true,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
  });
  return new THREE.Mesh(geo, mat);
}

/**
 * Builds clean, stylized, low-gloss brand sports cars scaled to real-world meters (4.65m ~ 4.80m),
 * each featuring crisp front & rear brand logos (BMW Roundel, Mercedes Star, Genesis Wings).
 * Local coordinates: +Z = forward nose, +Y = up, X = width.
 */
export function createBrandCarMesh(
  carType: BrandCarType,
  bodyColor: number,
  rimColor: number,
  targetLengthMeters = 4.8,
  options?: { enableBrakeBounceLight?: boolean }
): THREE.Group {
  const group = new THREE.Group();
  group.add(createSoftContactShadow(0.24, 0.52));

  // Showroom-grade twin ruby taillight glow sprites + optional braking asphalt bounce light!
  const tailCoords: [number, number, number] =
    carType === "m4"
      ? [0.066, 0.088, -0.228]
      : carType === "amg-gt"
        ? [0.067, 0.082, -0.232]
        : [0.068, 0.072, -0.224];
  const tailTex = getTaillightGlowTexture();
  const tailSprites: THREE.Sprite[] = [];
  if (tailTex) {
    for (const side of [-1, 1]) {
      const spMat = new THREE.SpriteMaterial({
        map: tailTex,
        color: 0xff2236,
        transparent: true,
        opacity: 0.24,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const sp = new THREE.Sprite(spMat);
      sp.position.set(side * tailCoords[0], tailCoords[1], tailCoords[2]);
      sp.scale.set(0.068, 0.046, 1);
      group.add(sp);
      tailSprites.push(sp);
    }
  }

  let brakeBounceLight: THREE.PointLight | null = null;
  if (options?.enableBrakeBounceLight) {
    brakeBounceLight = new THREE.PointLight(0xff182e, 0.65, 5.2, 1.8);
    brakeBounceLight.position.set(0, 0.06, tailCoords[2] - 0.04);
    group.add(brakeBounceLight);
  }

  const carRig: BrandCarDynamicsRig = {
    frontSteer: [],
    allSpin: [],
    tailMats: [],
    tailSprites,
    brakeBounceLight,
    currentSteer: 0,
    currentBrake: 0,
  };
  group.userData.carRig = carRig;

  // Low-gloss satin automotive paint (clean on light studio track, zero harsh glare)
  const paintMat = new THREE.MeshStandardMaterial({
    color: bodyColor,
    roughness: 0.5,
    metalness: 0.22,
    envMapIntensity: 0.45,
  });

  const carbonMat = new THREE.MeshStandardMaterial({
    color: 0x111827,
    roughness: 0.45,
    metalness: 0.22,
    envMapIntensity: 0.35,
  });

  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.16,
    metalness: 0.8,
    envMapIntensity: 0.8,
  });

  const headLightMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xf8fafc,
    emissiveIntensity: 1.6,
  });

  const tailLightMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xdc2626,
    emissiveIntensity: 1.85,
  });

  const exhaustMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.25,
    metalness: 0.88,
  });

  if (carType === "m4") {
    // --- BMW M4 Competition Coupé (G82) ---
    // Render instant lightweight fallback while our cached Blender 5.3 GLB (/models/bmw-m4.glb) hydrates (~30ms)!
    const fallbackGroup = new THREE.Group();
    const bodyProfile: [number, number][] = [
      [-0.235, 0.024],
      [0.24, 0.024],
      [0.248, 0.062],
      [0.195, 0.084],
      [0.085, 0.098],
      [-0.175, 0.102],
      [-0.238, 0.094],
      [-0.244, 0.064],
    ];
    fallbackGroup.add(new THREE.Mesh(createExtrudedProfile(bodyProfile, 0.204, 0.013, 3), paintMat));

    const cabinProfile: [number, number][] = [
      [-0.195, 0.096],
      [0.085, 0.092],
      [0.008, 0.144],
      [-0.088, 0.144],
    ];
    fallbackGroup.add(new THREE.Mesh(createExtrudedProfile(cabinProfile, 0.154, 0.009, 3), glassMat));
    const fbWheels = addCleanWheels(fallbackGroup, 0.102, 0.15, -0.142, 0.039, 0.034, rimColor, 0x0f52ba);
    carRig.frontSteer = fbWheels.frontSteer;
    carRig.allSpin = fbWheels.allSpin;
    carRig.tailMats = [tailLightMat];
    group.add(fallbackGroup);

    // Hydrate with our remastered BMW M4 Competition GLB (clean stock G82 + dark inner wheels + crisp roundel + Laserlight LEDs!)
    void loadGlbModelBase("/models/bmw-m4-competition.glb?v=pbr3").then((base) => {
      if (!base) return;
      const m4Clone = base.clone(true);
      const glbTailMats: THREE.MeshStandardMaterial[] = [];
      m4Clone.traverse((node) => {
        if (node instanceof THREE.Mesh) {
          node.castShadow = true;
          node.receiveShadow = true;
          const mats = Array.isArray(node.material) ? node.material : [node.material];
          const updated = mats.map((m) => {
            if (!(m instanceof THREE.MeshStandardMaterial)) return m;
            const cloned = m.clone();
            if (cloned.name === "CarPaint") {
              cloned.color.setHex(bodyColor);
              cloned.envMapIntensity = 0.62;
              return cloned;
            }
            if (cloned.name === "AlloyMachined") {
              cloned.color.setHex(rimColor);
              cloned.envMapIntensity = 0.72;
              return cloned;
            }
            if (
              cloned.name === "HeadlightLens" ||
              cloned.name === "HeadlightInnerLens" ||
              cloned.name === "TaillightLens" ||
              cloned.name === "BadgeClearCoat"
            ) {
              cloned.transparent = true;
              cloned.depthWrite = false;
              return cloned;
            }
            if (cloned.name === "DRLWhite") {
              cloned.emissive.setHex(0xd8f6ff);
              cloned.emissiveIntensity = 3.2;
              return cloned;
            }
            if (cloned.name.startsWith("TaillightRed")) {
              cloned.emissive.setHex(0xff1024);
              cloned.emissiveIntensity = 2.6;
              glbTailMats.push(cloned);
              return cloned;
            }
            cloned.envMapIntensity = 0.58;
            return cloned;
          });
          node.material = Array.isArray(node.material) ? updated : updated[0];
        }
      });
      const glbWheels = setupGlbWheelRig(m4Clone);
      carRig.frontSteer = glbWheels.frontSteer;
      carRig.allSpin = glbWheels.allSpin;
      carRig.tailMats = glbTailMats;
      group.remove(fallbackGroup);
      group.add(m4Clone);
    });
  } else if (carType === "amg-gt") {
    // --- Mercedes-Benz AMG GT3 Evo (Instant lightweight fallback -> Remastered Stealth Matte Black GLB!) ---
    const fallbackGroup = new THREE.Group();
    const lowerProfile: [number, number][] = [
      [-0.222, 0.024],
      [0.245, 0.024],
      [0.255, 0.058],
      [0.17, 0.084],
      [-0.18, 0.09],
      [-0.228, 0.074],
    ];
    fallbackGroup.add(new THREE.Mesh(createExtrudedProfile(lowerProfile, 0.206, 0.012, 3), paintMat));

    const cabinProfile: [number, number][] = [
      [-0.195, 0.084],
      [0.035, 0.082],
      [-0.035, 0.138],
      [-0.125, 0.134],
    ];
    fallbackGroup.add(new THREE.Mesh(createExtrudedProfile(cabinProfile, 0.148, 0.009, 3), glassMat));
    const fbWheels = addCleanWheels(fallbackGroup, 0.102, 0.155, -0.135, 0.04, 0.035, rimColor, 0xc89f54);
    carRig.frontSteer = fbWheels.frontSteer;
    carRig.allSpin = fbWheels.allSpin;
    carRig.tailMats = [tailLightMat];
    group.add(fallbackGroup);

    // Hydrate with our Stealth Matte Black Mercedes-AMG GT 63 S GLB!
    void loadGlbModelBase("/models/amg-gt-63.glb?v=pbr2").then((base) => {
      if (!base) return;
      const amgClone = base.clone(true);
      const glbTailMats: THREE.MeshStandardMaterial[] = [];
      const isMatteDark = bodyColor === 0x161920 || bodyColor === 0x141820;
      amgClone.traverse((node) => {
        if (node instanceof THREE.Mesh) {
          node.castShadow = true;
          node.receiveShadow = true;
          const mats = Array.isArray(node.material) ? node.material : [node.material];
          const updated = mats.map((m) => {
            if (!(m instanceof THREE.MeshStandardMaterial)) return m;
            const cloned = m.clone();
            if (cloned.name === "CarPaint") {
              cloned.color.setHex(bodyColor);
              cloned.roughness = isMatteDark ? 0.50 : 0.34;
              cloned.metalness = isMatteDark ? 0.22 : 0.48;
              cloned.envMapIntensity = isMatteDark ? 0.55 : 0.65;
              return cloned;
            }
            if (cloned.name === "AlloyMachined") {
              cloned.color.setHex(rimColor);
              cloned.envMapIntensity = 0.68;
              return cloned;
            }
            if (
              cloned.name === "HeadlightLens" ||
              cloned.name === "HeadlightInnerLens" ||
              cloned.name === "TaillightLens"
            ) {
              cloned.transparent = true;
              cloned.depthWrite = false;
              return cloned;
            }
            if (cloned.name === "DRLWhite") {
              cloned.emissive.setHex(0xedf6ff);
              cloned.emissiveIntensity = 3.6;
              return cloned;
            }
            if (cloned.name.startsWith("TaillightRed")) {
              cloned.emissive.setHex(0xff1024);
              cloned.emissiveIntensity = 2.6;
              glbTailMats.push(cloned);
              return cloned;
            }
            cloned.envMapIntensity = 0.55;
            return cloned;
          });
          node.material = Array.isArray(node.material) ? updated : updated[0];
        }
      });
      const glbWheels = setupGlbWheelRig(amgClone);
      carRig.frontSteer = glbWheels.frontSteer;
      carRig.allSpin = glbWheels.allSpin;
      carRig.tailMats = glbTailMats;
      group.remove(fallbackGroup);
      group.add(amgClone);
    });
  } else {
    // --- Hyundai N Vision 74 (Instant lightweight fallback -> Remastered Blendkit N Vision 74 GLB!) ---
    const fallbackGroup = new THREE.Group();
    const lowerProfile: [number, number][] = [
      [-0.24, 0.02],
      [0.245, 0.02],
      [0.252, 0.056],
      [0.145, 0.082],
      [-0.14, 0.092],
      [-0.238, 0.084],
    ];
    fallbackGroup.add(new THREE.Mesh(createExtrudedProfile(lowerProfile, 0.215, 0.011, 3), paintMat));

    const cabinProfile: [number, number][] = [
      [-0.15, 0.086],
      [0.095, 0.076],
      [0.02, 0.128],
      [-0.08, 0.126],
    ];
    fallbackGroup.add(new THREE.Mesh(createExtrudedProfile(cabinProfile, 0.152, 0.008, 3), glassMat));
    const fbWheels = addCleanWheels(fallbackGroup, 0.106, 0.148, -0.142, 0.039, 0.036, rimColor, 0xe11d48);
    carRig.frontSteer = fbWheels.frontSteer;
    carRig.allSpin = fbWheels.allSpin;
    carRig.tailMats = [tailLightMat];
    group.add(fallbackGroup);

    // Hydrate with our remastered Hyundai N Vision 74 GLB (4 steerable turbofan wheels + parametric pixel LEDs!)
    void loadGlbModelBase("/models/n-vision-74.glb?v=pbr3").then((base) => {
      if (!base) return;
      const nvClone = base.clone(true);
      const glbTailMats: THREE.MeshStandardMaterial[] = [];
      const isMatteDark = bodyColor === 0x262b33 || bodyColor === 0x15181f || bodyColor === 0x161920;
      nvClone.traverse((node) => {
        if (node instanceof THREE.Mesh) {
          node.castShadow = true;
          node.receiveShadow = true;
          const mats = Array.isArray(node.material) ? node.material : [node.material];
          const updated = mats.map((m) => {
            if (!(m instanceof THREE.MeshStandardMaterial)) return m;
            const cloned = m.clone();
            if (cloned.name === "CarPaint") {
              cloned.color.setHex(bodyColor);
              cloned.roughness = isMatteDark ? 0.46 : 0.34;
              cloned.metalness = isMatteDark ? 0.36 : 0.46;
              cloned.envMapIntensity = isMatteDark ? 0.58 : 0.68;
              return cloned;
            }
            if (cloned.name === "AlloyMachined") {
              cloned.color.setHex(rimColor);
              cloned.envMapIntensity = 0.68;
              return cloned;
            }
            if (
              cloned.name === "HeadlightLens" ||
              cloned.name === "HeadlightInnerLens" ||
              cloned.name === "TaillightLens"
            ) {
              cloned.transparent = true;
              cloned.depthWrite = false;
              return cloned;
            }
            if (cloned.name.startsWith("DRLWhite")) {
              cloned.emissive.setHex(0xff9c24);
              cloned.emissiveIntensity = 3.8;
              return cloned;
            }
            if (cloned.name.startsWith("TaillightRed")) {
              cloned.emissive.setHex(0xff1024);
              cloned.emissiveIntensity = 2.6;
              glbTailMats.push(cloned);
              return cloned;
            }
            cloned.envMapIntensity = 0.56;
            return cloned;
          });
          node.material = Array.isArray(node.material) ? updated : updated[0];
        }
      });
      const glbWheels = setupGlbWheelRig(nvClone);
      carRig.frontSteer = glbWheels.frontSteer;
      carRig.allSpin = glbWheels.allSpin;
      carRig.tailMats = glbTailMats;
      group.remove(fallbackGroup);
      group.add(nvClone);
    });
  }

  group.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  });

  // Normalized car length is ~0.48 units -> scale directly to real-world meters (4.65m ~ 4.80m)!
  group.scale.setScalar(targetLengthMeters / 0.48);
  return group;
}
