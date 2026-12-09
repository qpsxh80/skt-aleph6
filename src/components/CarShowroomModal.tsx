"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import {
  Camera,
  CarFront,
  Lightbulb,
  Moon,
  Pause,
  Play,
  Rotate3d,
  Ruler,
  Sun,
  X,
} from "lucide-react";

export type ShowroomCarId = "m4" | "amg-gt" | "n-vision-74";

interface CarShowroomModalProps {
  initialCarId?: ShowroomCarId;
  onClose: () => void;
}

interface ShowroomCarMeta {
  id: ShowroomCarId;
  tabLabel: string;
  title: string;
  subtitle: string;
  modelUrl: string;
  lengthMeters: number;
  dimsText: string;
  wheelbaseText: string;
  powerText: string;
  accentColors: [string, string, string];
  defaultPaintId: string;
  defaultWheelId: string;
  drlHex: number;
  headlightPos: [number, number, number]; // [halfX, y, z]
  taillightPos: [number, number, number]; // [halfX, y, z]
  wheelPresetPos: [number, number, number];
  wheelPresetTarget: [number, number, number];
}

const SHOWROOM_CARS: Record<ShowroomCarId, ShowroomCarMeta> = {
  m4: {
    id: "m4",
    tabLabel: "BMW M4 Competition",
    title: "BMW M4 Competition (G82)",
    subtitle: "아일 오브 맨 그린 · 블랙 키드니 그릴 · 레이저라이트 DRL",
    modelUrl: "/models/bmw-m4-competition.glb?v=pbr3",
    lengthMeters: 4.794,
    dimsText: "4,794 × 1,887 × 1,393 mm",
    wheelbaseText: "휠베이스 2,857 mm",
    powerText: "530 PS · S58 3.0L I6",
    accentColors: ["#0ea5e9", "#1e3a8a", "#e11d48"],
    defaultPaintId: "iom-green",
    defaultWheelId: "black",
    drlHex: 0xcff4ff,
    headlightPos: [0.68, 0.72, 2.08],
    taillightPos: [0.66, 0.88, -2.14],
    wheelPresetPos: [2.65, 0.56, 2.2],
    wheelPresetTarget: [0.8, 0.36, 1.46],
  },
  "amg-gt": {
    id: "amg-gt",
    tabLabel: "AMG GT 63 S",
    title: "Mercedes-AMG GT 63 S 4-Door Coupé",
    subtitle: "스텔스 무광 블랙 랩핑 · 파나메리카나 그릴 · 멀티빔 LED",
    modelUrl: "/models/amg-gt-63.glb?v=pbr2",
    lengthMeters: 4.873,
    dimsText: "4,873 × 1,995 × 1,412 mm",
    wheelbaseText: "휠베이스 2,951 mm",
    powerText: "639 PS · 4.0L V8 바이터보",
    accentColors: ["#334155", "#64748b", "#e11d48"],
    defaultPaintId: "obsidian",
    defaultWheelId: "black",
    drlHex: 0xedf6ff,
    headlightPos: [0.70, 0.68, 2.08],
    taillightPos: [0.68, 0.84, -2.22],
    wheelPresetPos: [2.75, 0.56, 2.15],
    wheelPresetTarget: [0.85, 0.36, 1.42],
  },
  "n-vision-74": {
    id: "n-vision-74",
    tabLabel: "Hyundai N Vision 74",
    title: "Hyundai N Vision 74 (Hydrogen Hybrid)",
    subtitle: "사이버 실버 · 옵시디언 블랙 에어로 · 화이트 터보팬 휠",
    modelUrl: "/models/n-vision-74.glb?v=pbr3",
    lengthMeters: 4.952,
    dimsText: "4,952 × 1,995 × 1,331 mm",
    wheelbaseText: "휠베이스 2,905 mm",
    powerText: "680 PS · 수소 하이브리드",
    accentColors: ["#38bdf8", "#0f172a", "#e11d48"],
    defaultPaintId: "skyscraper",
    defaultWheelId: "white",
    drlHex: 0xff9820,
    headlightPos: [0.66, 0.65, 2.35],
    taillightPos: [0.68, 0.74, -2.18],
    wheelPresetPos: [2.8, 0.56, 2.25],
    wheelPresetTarget: [0.88, 0.38, 1.5],
  },
};

interface PaintOption {
  id: string;
  name: string;
  hex: string;
  swatch: string;
  isMatte?: boolean;
}

interface WheelOption {
  id: string;
  name: string;
  hex: string;
  swatch: string;
}

type CameraPresetId = "hero" | "front" | "rear" | "side" | "wheel";

interface CameraPreset {
  id: CameraPresetId;
  label: string;
  pos: [number, number, number];
  target: [number, number, number];
}

const PAINT_OPTIONS: PaintOption[] = [
  { id: "obsidian", name: "무광 블랙 랩핑", hex: "#15181f", swatch: "#181c24", isMatte: true },
  { id: "skyscraper", name: "스카이스크래퍼 그레이", hex: "#9ea6b2", swatch: "#9ea6b2" },
  { id: "riviera", name: "리비에라 블루", hex: "#0b75d8", swatch: "#0b75d8" },
  { id: "saopaulo", name: "솔라빔 / 옐로우", hex: "#c8b21c", swatch: "#d4be22" },
  { id: "iom-green", name: "아일 오브 맨 그린", hex: "#084c3e", swatch: "#0c6b58" },
  { id: "toronto", name: "토론토 레드", hex: "#a81a22", swatch: "#b91e26" },
  { id: "alpine", name: "알파인 화이트", hex: "#dde3ea", swatch: "#eef2f6" },
];

const WHEEL_OPTIONS: WheelOption[] = [
  { id: "black", name: "매트 블랙", hex: "#1f242c", swatch: "#232933" },
  { id: "bicolor", name: "새틴 실버", hex: "#aeb8c6", swatch: "#b8c2d0" },
  { id: "white", name: "터보팬 화이트", hex: "#e6ebf2", swatch: "#f1f5f9" },
  { id: "gold", name: "프로즌 골드", hex: "#b89248", swatch: "#c49c52" },
];

function createLightGlowTexture(colorHex: number): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const size = 128;
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d");
  if (!ctx) return null;

  const col = new THREE.Color(colorHex);
  const r = Math.round(col.r * 255);
  const g = Math.round(col.g * 255);
  const b = Math.round(col.b * 255);

  const grad = ctx.createRadialGradient(size / 2, size / 2, 2, size / 2, size / 2, size / 2);
  grad.addColorStop(0, `rgba(255, 255, 255, 0.95)`);
  grad.addColorStop(0.25, `rgba(${r}, ${g}, ${b}, 0.72)`);
  grad.addColorStop(0.6, `rgba(${r}, ${g}, ${b}, 0.18)`);
  grad.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

export default function CarShowroomModal({
  initialCarId = "m4",
  onClose,
}: CarShowroomModalProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);

  const initMeta = SHOWROOM_CARS[initialCarId];
  const [carId, setCarId] = useState<ShowroomCarId>(initialCarId);
  const [paintId, setPaintId] = useState<string>(initMeta.defaultPaintId);
  const [wheelId, setWheelId] = useState<string>(initMeta.defaultWheelId);
  const [darkStudio, setDarkStudio] = useState<boolean>(true);
  const [autoRotate, setAutoRotate] = useState<boolean>(true);
  const [lightsOn, setLightsOn] = useState<boolean>(true);
  const [activePreset, setActivePreset] = useState<CameraPresetId>("hero");
  const [loading, setLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<boolean>(false);

  const activeCar = SHOWROOM_CARS[carId];

  const cameraPresets: CameraPreset[] = [
    { id: "hero", label: "360° 히어로", pos: [4.3, 1.85, 4.9], target: [0, 0.65, 0] },
    { id: "front", label: "정면 그릴", pos: [0.0, 0.92, 5.5], target: [0, 0.62, 0.3] },
    { id: "rear", label: "후면 디퓨저", pos: [-1.4, 1.05, -5.3], target: [0, 0.64, -0.3] },
    { id: "side", label: "측면 실루엣", pos: [6.4, 0.95, 0.0], target: [0, 0.66, 0] },
    {
      id: "wheel",
      label: "휠 클로즈업",
      pos: activeCar.wheelPresetPos,
      target: activeCar.wheelPresetTarget,
    },
  ];

  // Refs for live Three.js updates
  const carRootRef = useRef<THREE.Group | null>(null);
  const lightFxGroupRef = useRef<THREE.Group | null>(null);
  const paintMatsRef = useRef<THREE.MeshStandardMaterial[]>([]);
  const wheelMatsRef = useRef<THREE.MeshStandardMaterial[]>([]);
  const drlMatsRef = useRef<THREE.MeshStandardMaterial[]>([]);
  const tailMatsRef = useRef<THREE.MeshStandardMaterial[]>([]);
  const controlsRef = useRef<OrbitControls | null>(null);
  const autoRotateRef = useRef<boolean>(true);
  const darkStudioRef = useRef<boolean>(true);
  const paintIdRef = useRef<string>(paintId);
  const wheelIdRef = useRef<string>(wheelId);
  const lightsOnRef = useRef<boolean>(lightsOn);
  const targetCamPosRef = useRef<THREE.Vector3 | null>(null);
  const targetLookAtRef = useRef<THREE.Vector3 | null>(null);
  const sceneThemeUpdaterRef = useRef<((dark: boolean) => void) | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  // Apply paint color & matte vs satin finish live
  useEffect(() => {
    paintIdRef.current = paintId;
    const opt = PAINT_OPTIONS.find((p) => p.id === paintId);
    if (!opt) return;
    for (const m of paintMatsRef.current) {
      m.color.set(opt.hex);
      if (opt.isMatte) {
        m.roughness = 0.52;
        m.metalness = 0.22;
        m.envMapIntensity = 0.72;
      } else {
        m.roughness = 0.32;
        m.metalness = 0.42;
        m.envMapIntensity = 0.85;
      }
      m.needsUpdate = true;
    }
  }, [paintId]);

  // Apply wheel color live
  useEffect(() => {
    wheelIdRef.current = wheelId;
    const opt = WHEEL_OPTIONS.find((w) => w.id === wheelId);
    if (!opt) return;
    for (const m of wheelMatsRef.current) {
      m.color.set(opt.hex);
    }
  }, [wheelId]);

  // Toggle real emissive LEDs + 3D headlight beams & glow sprites live!
  useEffect(() => {
    lightsOnRef.current = lightsOn;
    const drlHex = SHOWROOM_CARS[carId].drlHex;
    for (const m of drlMatsRef.current) {
      m.emissive.setHex(lightsOn ? drlHex : 0x000000);
      m.emissiveIntensity = lightsOn ? 3.8 : 0.0;
    }
    for (const m of tailMatsRef.current) {
      m.emissive.setHex(lightsOn ? 0xff1024 : 0x000000);
      m.emissiveIntensity = lightsOn ? 3.4 : 0.0;
    }
    if (lightFxGroupRef.current) {
      lightFxGroupRef.current.visible = lightsOn;
    }
  }, [lightsOn, carId]);

  useEffect(() => {
    autoRotateRef.current = autoRotate;
    if (controlsRef.current) {
      controlsRef.current.autoRotate = autoRotate;
    }
  }, [autoRotate]);

  useEffect(() => {
    darkStudioRef.current = darkStudio;
    sceneThemeUpdaterRef.current?.(darkStudio);
  }, [darkStudio]);

  const handleSwitchCar = (nextId: ShowroomCarId) => {
    const nextMeta = SHOWROOM_CARS[nextId];
    setCarId(nextId);
    setPaintId(nextMeta.defaultPaintId);
    setWheelId(nextMeta.defaultWheelId);
    setActivePreset("hero");
    targetCamPosRef.current = new THREE.Vector3(4.3, 1.85, 4.9);
    targetLookAtRef.current = new THREE.Vector3(0, 0.65, 0);
  };

  const handleSelectPreset = (preset: CameraPreset) => {
    setActivePreset(preset.id);
    targetCamPosRef.current = new THREE.Vector3(...preset.pos);
    targetLookAtRef.current = new THREE.Vector3(...preset.target);
    if (preset.id !== "hero") {
      setAutoRotate(false);
    }
  };

  // Initialize Three.js Studio Stage once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: "high-performance",
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.04;
    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();

    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmrem.fromScene(roomEnv, 0.045);
    scene.environment = envTarget.texture;
    roomEnv.dispose();
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 100);
    camera.position.set(4.3, 1.85, 4.9);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 0.65, 0);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.enablePan = false;
    controls.minDistance = 2.6;
    controls.maxDistance = 11.5;
    controls.minPolarAngle = 0.12;
    controls.maxPolarAngle = Math.PI * 0.485;
    controls.autoRotate = autoRotateRef.current;
    controls.autoRotateSpeed = 0.85;
    controlsRef.current = controls;

    const onControlStart = () => {
      targetCamPosRef.current = null;
      targetLookAtRef.current = null;
      if (autoRotateRef.current) {
        autoRotateRef.current = false;
        controls.autoRotate = false;
        setAutoRotate(false);
      }
    };
    controls.addEventListener("start", onControlStart);

    const hemiLight = new THREE.HemisphereLight(0xdbeafe, 0x1e293b, 0.72);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xffffff, 2.25);
    keyLight.position.set(6.5, 9.0, 6.5);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(2048, 2048);
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 30;
    keyLight.shadow.camera.left = -5.5;
    keyLight.shadow.camera.right = 5.5;
    keyLight.shadow.camera.top = 5.5;
    keyLight.shadow.camera.bottom = -5.5;
    keyLight.shadow.bias = -0.0004;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xcbd5e1, 1.5);
    rimLight.position.set(-6.0, 5.2, -6.5);
    scene.add(rimLight);

    const fillLight = new THREE.DirectionalLight(0xf8fafc, 0.85);
    fillLight.position.set(-6.0, 3.2, 4.5);
    scene.add(fillLight);

    const floorGeo = new THREE.CircleGeometry(28, 72);
    floorGeo.rotateX(-Math.PI / 2);
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.46,
      metalness: 0.14,
    });
    const floorMesh = new THREE.Mesh(floorGeo, floorMat);
    floorMesh.receiveShadow = true;
    scene.add(floorMesh);

    const turntableGeo = new THREE.CylinderGeometry(3.45, 3.55, 0.05, 72);
    const turntableMat = new THREE.MeshStandardMaterial({
      color: 0x161e2e,
      roughness: 0.4,
      metalness: 0.25,
    });
    const turntable = new THREE.Mesh(turntableGeo, turntableMat);
    turntable.position.y = -0.024;
    turntable.receiveShadow = true;
    scene.add(turntable);

    const ringGeo = new THREE.RingGeometry(3.42, 3.48, 72);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.5,
    });
    const glowRing = new THREE.Mesh(ringGeo, ringMat);
    glowRing.position.y = 0.004;
    scene.add(glowRing);

    const carSlot = new THREE.Group();
    scene.add(carSlot);
    carRootRef.current = carSlot;

    const lightFxGroup = new THREE.Group();
    scene.add(lightFxGroup);
    lightFxGroupRef.current = lightFxGroup;

    const applyStudioTheme = (dark: boolean) => {
      if (dark) {
        scene.background = new THREE.Color(0x090d16);
        scene.fog = new THREE.Fog(0x090d16, 13, 28);
        floorMat.color.setHex(0x0d1321);
        floorMat.roughness = 0.44;
        turntableMat.color.setHex(0x161f31);
        ringMat.color.setHex(0x38bdf8);
        ringMat.opacity = 0.5;
        hemiLight.intensity = 0.65;
        keyLight.intensity = 2.25;
        renderer.toneMappingExposure = 1.04;
      } else {
        scene.background = new THREE.Color(0xf1f5f9);
        scene.fog = new THREE.Fog(0xf1f5f9, 15, 30);
        floorMat.color.setHex(0xe2e8f0);
        floorMat.roughness = 0.58;
        turntableMat.color.setHex(0xf8fafc);
        ringMat.color.setHex(0x0284c7);
        ringMat.opacity = 0.3;
        hemiLight.intensity = 1.15;
        keyLight.intensity = 1.85;
        renderer.toneMappingExposure = 1.0;
      }
    };
    sceneThemeUpdaterRef.current = applyStudioTheme;
    applyStudioTheme(darkStudioRef.current);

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
    const animate = () => {
      animId = requestAnimationFrame(animate);

      if (targetCamPosRef.current && targetLookAtRef.current) {
        camera.position.lerp(targetCamPosRef.current, 0.085);
        controls.target.lerp(targetLookAtRef.current, 0.085);
        if (
          camera.position.distanceTo(targetCamPosRef.current) < 0.025 &&
          controls.target.distanceTo(targetLookAtRef.current) < 0.025
        ) {
          targetCamPosRef.current = null;
          targetLookAtRef.current = null;
        }
      }

      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(animId);
      controls.removeEventListener("start", onControlStart);
      controls.dispose();
      resizeObserver.disconnect();
      floorGeo.dispose();
      floorMat.dispose();
      turntableGeo.dispose();
      turntableMat.dispose();
      ringGeo.dispose();
      ringMat.dispose();
      envTarget.dispose();
      renderer.dispose();
      carRootRef.current = null;
      lightFxGroupRef.current = null;
    };
  }, []);

  // Load selected car GLB + real 3D Headlight/Taillight Glow & Floor Light Beams!
  useEffect(() => {
    const slot = carRootRef.current;
    const fxGroup = lightFxGroupRef.current;
    if (!slot || !fxGroup) return;

    let cancelled = false;
    setLoading(true);
    setLoadError(false);

    while (slot.children.length > 0) slot.remove(slot.children[0]);
    while (fxGroup.children.length > 0) fxGroup.remove(fxGroup.children[0]);
    paintMatsRef.current = [];
    wheelMatsRef.current = [];
    drlMatsRef.current = [];
    tailMatsRef.current = [];

    const meta = SHOWROOM_CARS[carId];
    const drlTex = createLightGlowTexture(meta.drlHex);
    const tailTex = createLightGlowTexture(0xff1024);

    // Build real Headlight Beams (casting pools on the turntable floor!) + soft LED Glow Sprites!
    const [hx, hy, hz] = meta.headlightPos;
    const [tx, ty, tz] = meta.taillightPos;
    const disposables: Array<{ dispose: () => void }> = [];
    if (drlTex) disposables.push(drlTex);
    if (tailTex) disposables.push(tailTex);

    for (const side of [-1, 1]) {
      // Front headlight soft radial flare sprite
      if (drlTex) {
        const mat = new THREE.SpriteMaterial({
          map: drlTex,
          color: meta.drlHex,
          transparent: true,
          opacity: 0.78,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        disposables.push(mat);
        const sp = new THREE.Sprite(mat);
        sp.position.set(side * hx, hy, hz);
        sp.scale.set(0.62, 0.36, 1);
        fxGroup.add(sp);
      }

      // Real Front Headlight SpotLight casting luminous beam onto the studio floor!
      const spot = new THREE.SpotLight(meta.drlHex, 14, 14, Math.PI * 0.24, 0.65, 1.6);
      spot.position.set(side * hx, hy, hz);
      spot.target.position.set(side * (hx * 1.15), 0.0, hz + 5.2);
      fxGroup.add(spot, spot.target);

      // Rear taillight soft ruby glow sprite
      if (tailTex) {
        const tMat = new THREE.SpriteMaterial({
          map: tailTex,
          color: 0xff1428,
          transparent: true,
          opacity: 0.68,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        disposables.push(tMat);
        const tsp = new THREE.Sprite(tMat);
        tsp.position.set(side * tx, ty, tz);
        tsp.scale.set(0.65, 0.32, 1);
        fxGroup.add(tsp);
      }
    }
    // Subtle ruby rear bounce light onto floor behind diffuser
    const rearBounce = new THREE.PointLight(0xff1428, 3.2, 5.5, 1.8);
    rearBounce.position.set(0, 0.68, tz - 0.55);
    fxGroup.add(rearBounce);
    fxGroup.visible = lightsOnRef.current;

    const loader = new GLTFLoader();
    loader.load(
      meta.modelUrl,
      (gltf) => {
        if (cancelled) return;
        const root = gltf.scene;
        root.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(root);
        const size = new THREE.Vector3();
        const center = new THREE.Vector3();
        box.getSize(size);
        box.getCenter(center);

        const scale = meta.lengthMeters / Math.max(size.z, 0.001);
        root.scale.setScalar(scale);
        root.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale);

        const paintOpt =
          PAINT_OPTIONS.find((p) => p.id === paintIdRef.current) ?? PAINT_OPTIONS[0];
        const wheelOpt =
          WHEEL_OPTIONS.find((w) => w.id === wheelIdRef.current) ?? WHEEL_OPTIONS[0];

        root.traverse((node) => {
          if (node instanceof THREE.Mesh) {
            node.castShadow = true;
            node.receiveShadow = true;
            const mats = Array.isArray(node.material) ? node.material : [node.material];
            const nextMats = mats.map((m) => {
              if (!(m instanceof THREE.MeshStandardMaterial)) return m;
              const cloned = m.clone();
              if (cloned.name === "CarPaint") {
                cloned.color.set(paintOpt.hex);
                if (paintOpt.isMatte) {
                  cloned.roughness = 0.52;
                  cloned.metalness = 0.22;
                  cloned.envMapIntensity = 0.72;
                } else {
                  cloned.roughness = 0.32;
                  cloned.metalness = 0.42;
                  cloned.envMapIntensity = 0.85;
                }
                paintMatsRef.current.push(cloned);
              } else if (cloned.name === "AlloyMachined") {
                cloned.color.set(wheelOpt.hex);
                cloned.envMapIntensity = 0.72;
                wheelMatsRef.current.push(cloned);
              } else if (cloned.name === "BrakeRotor") {
                cloned.envMapIntensity = 0.45;
              } else if (
                cloned.name === "HeadlightLens" ||
                cloned.name === "HeadlightInnerLens" ||
                cloned.name === "TaillightLens" ||
                cloned.name === "BadgeClearCoat"
              ) {
                cloned.transparent = true;
                cloned.depthWrite = false;
              } else if (cloned.name.startsWith("DRLWhite")) {
                cloned.emissive.setHex(lightsOnRef.current ? meta.drlHex : 0x000000);
                cloned.emissiveIntensity = lightsOnRef.current ? 3.8 : 0.0;
                drlMatsRef.current.push(cloned);
              } else if (cloned.name.startsWith("TaillightRed")) {
                cloned.emissive.setHex(lightsOnRef.current ? 0xff1024 : 0x000000);
                cloned.emissiveIntensity = lightsOnRef.current ? 3.4 : 0.0;
                tailMatsRef.current.push(cloned);
              }
              return cloned;
            });
            node.material = Array.isArray(node.material) ? nextMats : nextMats[0];
          }
        });

        slot.add(root);
        setLoading(false);
      },
      undefined,
      () => {
        if (!cancelled) {
          setLoading(false);
          setLoadError(true);
        }
      }
    );

    return () => {
      cancelled = true;
      for (const d of disposables) d.dispose();
    };
  }, [carId]);

  const activePaintName = PAINT_OPTIONS.find((p) => p.id === paintId)?.name ?? "";
  const activeWheelName = WHEEL_OPTIONS.find((w) => w.id === wheelId)?.name ?? "";

  return (
    <div className="fixed inset-0 z-50 flex flex-col overflow-hidden bg-slate-950 select-none">
      {/* Full-Bleed 3D Showroom Canvas */}
      <div
        ref={mountRef}
        className="h-full w-full cursor-grab active:cursor-grabbing"
        title="드래그하여 360° 회전 · 마우스 휠로 확대/축소"
      />

      {loading && (
        <div className="pointer-events-none fixed inset-0 z-20 flex items-center justify-center">
          <div className="rounded-2xl bg-slate-950/85 px-6 py-4 text-sm font-bold text-white shadow-xl backdrop-blur-md">
            {activeCar.title} 3D 모델 로딩 중...
          </div>
        </div>
      )}

      {loadError && (
        <div className="pointer-events-none fixed inset-0 z-20 flex items-center justify-center">
          <div className="rounded-2xl bg-rose-600/90 px-6 py-4 text-sm font-bold text-white shadow-xl">
            3D 모델을 불러오지 못했습니다. ({activeCar.modelUrl})
          </div>
        </div>
      )}

      {/* Top Bar: Vehicle Switcher + Title + Spec Pill + Studio Controls + Close */}
      <div className="pointer-events-none fixed inset-x-0 top-0 z-20 flex flex-wrap items-start justify-between gap-3 p-4 sm:p-5">
        <div className="pointer-events-auto flex flex-col gap-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <div
              className={`inline-flex items-center rounded-2xl p-1 shadow-lg backdrop-blur-md ${
                darkStudio
                  ? "border border-white/10 bg-slate-950/80"
                  : "border border-slate-200/90 bg-white/90"
              }`}
            >
              {(Object.values(SHOWROOM_CARS) as ShowroomCarMeta[]).map((c) => {
                const selected = c.id === carId;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => handleSwitchCar(c.id)}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-extrabold transition ${
                      selected
                        ? "bg-sky-500 text-slate-950 shadow-xs"
                        : darkStudio
                          ? "text-slate-300 hover:bg-white/10 hover:text-white"
                          : "text-slate-600 hover:bg-slate-100 hover:text-slate-950"
                    }`}
                  >
                    <CarFront className="size-3.5" />
                    {c.tabLabel}
                  </button>
                );
              })}
            </div>
          </div>

          <div
            className={`inline-flex items-center gap-2.5 rounded-2xl px-4 py-2.5 shadow-lg backdrop-blur-md ${
              darkStudio
                ? "border border-white/10 bg-slate-950/75 text-white"
                : "border border-slate-200/90 bg-white/90 text-slate-900"
            }`}
          >
            <div className="flex items-center gap-0.5">
              {activeCar.accentColors.map((hex, i) => (
                <span
                  key={i}
                  className="h-4 w-1.5 -skew-x-12 rounded-xs"
                  style={{ backgroundColor: hex }}
                />
              ))}
            </div>
            <div>
              <h2 className="text-sm font-extrabold tracking-tight sm:text-base">
                {activeCar.title}
              </h2>
              <p
                className={`text-[11px] font-medium ${
                  darkStudio ? "text-slate-400" : "text-slate-500"
                }`}
              >
                {activeCar.subtitle} · {activePaintName} · {activeWheelName}
              </p>
            </div>
          </div>

          <div
            className={`hidden items-center gap-2 rounded-xl px-3 py-1.5 font-mono text-[11px] font-medium backdrop-blur-md sm:inline-flex ${
              darkStudio
                ? "border border-white/10 bg-slate-950/65 text-slate-300"
                : "border border-slate-200/90 bg-white/85 text-slate-600"
            }`}
          >
            <Ruler className="size-3.5 text-sky-500" />
            <span>{activeCar.dimsText}</span>
            <span className="opacity-40">|</span>
            <span>{activeCar.wheelbaseText}</span>
            <span className="opacity-40">|</span>
            <span>{activeCar.powerText}</span>
          </div>
        </div>

        <div className="pointer-events-auto flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setAutoRotate((v) => !v)}
            className={`inline-flex h-9 items-center gap-1.5 rounded-xl px-3 text-xs font-bold shadow-md backdrop-blur-md transition ${
              autoRotate
                ? "bg-sky-500 text-slate-950 hover:bg-sky-400"
                : "bg-slate-950/75 text-white hover:bg-slate-900"
            }`}
            title="360° 자동 회전 켜기/끄기"
          >
            {autoRotate ? <Pause className="size-3.5" /> : <Play className="size-3.5" />}
            자동 회전
          </button>

          <button
            type="button"
            onClick={() => setLightsOn((v) => !v)}
            className={`inline-flex h-9 items-center gap-1.5 rounded-xl px-3 text-xs font-bold shadow-md backdrop-blur-md transition ${
              lightsOn
                ? "bg-amber-400 text-slate-950 hover:bg-amber-300"
                : "bg-slate-950/75 text-slate-300 hover:bg-slate-900"
            }`}
            title="헤드라이트 / 리어램프 점등"
          >
            <Lightbulb className="size-3.5" />
            라이트 {lightsOn ? "ON" : "OFF"}
          </button>

          <button
            type="button"
            onClick={() => setDarkStudio((v) => !v)}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-slate-950/75 px-3 text-xs font-bold text-white shadow-md backdrop-blur-md transition hover:bg-slate-900"
            title="다크 쇼룸 / 화이트 스튜디오 전환"
          >
            {darkStudio ? <Sun className="size-3.5 text-amber-300" /> : <Moon className="size-3.5 text-sky-300" />}
            {darkStudio ? "화이트" : "다크"}
          </button>

          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-9 items-center gap-1 rounded-xl bg-rose-600 px-3.5 text-xs font-bold text-white shadow-md transition hover:bg-rose-700"
            title="쇼룸 나가기 (ESC)"
          >
            <X className="size-3.5" />
            나가기
          </button>
        </div>
      </div>

      {/* Bottom Dock: Camera Presets + Paint & Wheel Configurator */}
      <div className="pointer-events-none fixed inset-x-0 bottom-0 z-20 flex flex-col items-center gap-2.5 p-4 sm:p-5">
        <div
          className={`pointer-events-auto flex flex-wrap items-center justify-center gap-1 rounded-2xl p-1 shadow-lg backdrop-blur-md ${
            darkStudio
              ? "border border-white/10 bg-slate-950/75"
              : "border border-slate-200/90 bg-white/90"
          }`}
        >
          <span className="hidden items-center gap-1 px-2 text-[11px] font-semibold text-slate-400 sm:inline-flex">
            <Camera className="size-3.5" />
            시점
          </span>
          {cameraPresets.map((preset) => {
            const active = activePreset === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => handleSelectPreset(preset)}
                className={`rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                  active
                    ? "bg-sky-500 text-slate-950 shadow-xs"
                    : darkStudio
                      ? "text-slate-300 hover:bg-white/10 hover:text-white"
                      : "text-slate-600 hover:bg-slate-100 hover:text-slate-950"
                }`}
              >
                {preset.label}
              </button>
            );
          })}
        </div>

        <div
          className={`pointer-events-auto flex flex-wrap items-center justify-center gap-4 rounded-2xl px-4 py-2.5 shadow-xl backdrop-blur-md ${
            darkStudio
              ? "border border-white/10 bg-slate-950/80 text-white"
              : "border border-slate-200/90 bg-white/92 text-slate-900"
          }`}
        >
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-bold text-slate-400">외장 컬러</span>
            <div className="flex items-center gap-1.5">
              {PAINT_OPTIONS.map((p) => {
                const selected = p.id === paintId;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setPaintId(p.id)}
                    title={p.name}
                    className={`size-6 rounded-full border-2 transition ${
                      selected
                        ? "scale-115 border-sky-400 ring-2 ring-sky-400/40"
                        : "border-white/30 hover:scale-105"
                    }`}
                    style={{ backgroundColor: p.swatch }}
                  />
                );
              })}
            </div>
          </div>

          <span className="hidden h-5 w-px bg-slate-500/30 sm:block" />

          <div className="flex items-center gap-2">
            <span className="text-[11px] font-bold text-slate-400">휠 컬러</span>
            <div className="flex items-center gap-1.5">
              {WHEEL_OPTIONS.map((w) => {
                const selected = w.id === wheelId;
                return (
                  <button
                    key={w.id}
                    type="button"
                    onClick={() => setWheelId(w.id)}
                    title={w.name}
                    className={`size-6 rounded-full border-2 transition ${
                      selected
                        ? "scale-115 border-sky-400 ring-2 ring-sky-400/40"
                        : "border-white/30 hover:scale-105"
                    }`}
                    style={{ backgroundColor: w.swatch }}
                  />
                );
              })}
            </div>
          </div>

          <span className="hidden h-5 w-px bg-slate-500/30 md:block" />

          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-400">
            <Rotate3d className="size-3.5" />
            드래그 360° · 휠 줌
          </span>
        </div>
      </div>
    </div>
  );
}
