"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import {
  OrbitControls,
  TransformControls,
  PointerLockControls,
} from "@react-three/drei";
import * as THREE from "three";
import type { Group } from "three";
import { useRouter } from "next/navigation";
import Link from "next/link";
import jsQR from "jsqr";
import { CampusScene } from "./scene/CampusScene";
import { BackGarden } from "./scene/BackGarden";
import type { QrGrid } from "./scene/Vegetation";
import { createGinkgoLeafTexture } from "./scene/leafTexture";
import { SEASONS, DEFAULT_SEASON } from "./scene/seasons";
import { useAuth } from "./AuthProvider";
import type { ShowcaseItemView } from "./showcase/ShowcaseItems";
import ShareButton from "./ShareButton";

const config = SEASONS[DEFAULT_SEASON];
const PEDESTAL_TOP = 0.87;

type ViewName = "front" | "leftFront" | "rightFront" | "side" | "top";
const VIEWS: Record<ViewName, { pos: [number, number, number]; target: [number, number, number] }> = {
  front: { pos: [3, 1.7, 5.5], target: [0, 0.5, 0] },
  leftFront: { pos: [-4.6, 2.4, 3.1], target: [0, 0.4, 0] },
  rightFront: { pos: [4.6, 2.4, 3.1], target: [0, 0.4, 0] },
  side: { pos: [6, 1.4, 0.4], target: [0, 0.2, 0] },
  top: { pos: [1.0, 5.2, 1.15], target: [1.0, 0, 0.6] },
};

type TransformState = {
  position: [number, number, number];
  rotation: [number, number, number]; // 弧度
  scale: number; // 均匀缩放
};

const DEFAULT_TRANSFORM: TransformState = {
  position: [0, PEDESTAL_TOP, 0],
  rotation: [0, 0, 0],
  scale: 1,
};

// 展台底座（暖灰磨砂石材，环形分层）
function Pedestal() {
  return (
    <group>
      <mesh castShadow receiveShadow position={[0, 0.075, 0]}>
        <cylinderGeometry args={[1.3, 1.4, 0.15, 48]} />
        <meshStandardMaterial color="#9A938A" roughness={0.85} />
      </mesh>
      <mesh castShadow position={[0, 0.42, 0]}>
        <cylinderGeometry args={[0.28, 0.38, 0.55, 48]} />
        <meshStandardMaterial color="#8A837A" roughness={0.8} />
      </mesh>
      <mesh castShadow receiveShadow position={[0, 0.76, 0]}>
        <cylinderGeometry args={[0.9, 1.0, 0.12, 48]} />
        <meshStandardMaterial color="#A09A90" roughness={0.7} />
      </mesh>
    </group>
  );
}

// 第一人称漫游：WASD 行走 + PointerLock 视角
function WalkControls({ controls }: { controls: React.RefObject<unknown> }) {
  const keys = useRef({ f: false, b: false, l: false, r: false });

  useEffect(() => {
    const set = (code: string, v: boolean) => {
      if (code === "KeyW" || code === "ArrowUp") keys.current.f = v;
      if (code === "KeyS" || code === "ArrowDown") keys.current.b = v;
      if (code === "KeyA" || code === "ArrowLeft") keys.current.l = v;
      if (code === "KeyD" || code === "ArrowRight") keys.current.r = v;
    };
    const down = (e: KeyboardEvent) => set(e.code, true);
    const up = (e: KeyboardEvent) => set(e.code, false);
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
    };
  }, []);

  useFrame((state, delta) => {
    const c = controls.current as { isLocked?: boolean } | null;
    if (!c || !c.isLocked) return;
    const cam = state.camera;
    const speed = 2.5 * delta;
    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion);
    fwd.y = 0;
    fwd.normalize();
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(cam.quaternion);
    right.y = 0;
    right.normalize();
    const move = new THREE.Vector3();
    if (keys.current.f) move.add(fwd);
    if (keys.current.b) move.sub(fwd);
    if (keys.current.r) move.add(right);
    if (keys.current.l) move.sub(right);
    if (move.lengthSq() > 0) {
      move.normalize().multiplyScalar(speed);
      cam.position.add(move);
    }
    // 简单约束：保持眼高、不穿地
    cam.position.y = 1.6;
  });

  return null;
}

// 漫游落叶环：三环均匀等角排布，环绕相机；近环大、远环小成同心圆；底部淡出无瞬移
function WalkLeaves({ texture }: { texture: THREE.Texture }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);

  const { data, count } = useMemo(() => {
    const rings = [
      { radius: 1.4, scale: 1.7, n: 44 }, // 近环（放大朝向镜头）
      { radius: 2.6, scale: 1.05, n: 64 }, // 中环
      { radius: 4.2, scale: 0.5, n: 88 }, // 远环（飘远成圆环）
    ];
    const leaves: {
      angle: number;
      radius: number;
      scale: number;
      height: number;
      fallSpeed: number;
      spin: number;
      spinSpeed: number;
      drift: number;
    }[] = [];
    for (const ring of rings) {
      for (let i = 0; i < ring.n; i++) {
        leaves.push({
          angle: (i / ring.n) * Math.PI * 2 + (Math.random() - 0.5) * 0.06,
          radius: ring.radius + (Math.random() - 0.5) * 0.35,
          scale: ring.scale * (0.85 + Math.random() * 0.3),
          height: Math.random() * 3.2,
          fallSpeed: 0.28 + Math.random() * 0.28,
          spin: Math.random() * Math.PI * 2,
          spinSpeed: (Math.random() - 0.5) * 1.4,
          drift: (Math.random() - 0.5) * 0.12,
        });
      }
    }
    return { data: leaves, count: leaves.length };
  }, []);

  useFrame((state, delta) => {
    const m = ref.current;
    if (!m) return;
    const cam = state.camera;
    for (let i = 0; i < count; i++) {
      const d = data[i];
      d.height -= d.fallSpeed * delta;
      d.angle += d.drift * delta;
      d.spin += d.spinSpeed * delta;
      if (d.height < 0.02) {
        d.height = 3.2; // 回到顶部，不换角度（避免瞬移卡顿）
      }
      const fade = Math.min(1, d.height / 0.5); // 近地面淡出，循环平滑
      dummy.position.set(
        cam.position.x + Math.cos(d.angle) * d.radius,
        cam.position.y + d.height,
        cam.position.z + Math.sin(d.angle) * d.radius,
      );
      dummy.lookAt(cam.position);
      dummy.rotateZ(d.spin);
      dummy.scale.setScalar(d.scale * fade);
      dummy.updateMatrix();
      m.setMatrixAt(i, dummy.matrix);
    }
    m.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={ref} args={[undefined, undefined, count]}>
      <planeGeometry args={[0.18, 0.18]} />
      <meshStandardMaterial
        map={texture}
        transparent
        alphaTest={0.3}
        side={THREE.DoubleSide}
        roughness={0.7}
        depthWrite={false}
      />
    </instancedMesh>
  );
}

type Status = "idle" | "scanning" | "loading" | "done" | "error";
type Mode = "orbit" | "walk";
type TransformMode = "translate" | "rotate" | "scale";

// jsQR 精确采样：用 code.version 算真实模块数 + finder 中心几何，逐模块采样（深色格=1）
// 识别失败返回 null（不整图回退，避免码错位）
function extractQrGrid(img: HTMLImageElement): QrGrid | null {
  const iw = img.naturalWidth || img.width || 1;
  const ih = img.naturalHeight || img.height || 1;
  const scale = Math.min(1, 640 / Math.max(iw, ih));
  const w = Math.max(1, Math.round(iw * scale));
  const h = Math.max(1, Math.round(ih * scale));
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0, w, h);
  const imageData = ctx.getImageData(0, 0, w, h);
  const data = imageData.data;

  const code = jsQR(data, w, h);
  if (!code || !code.location) return null;

  const N = 4 * code.version + 17; // 真实模块数（版本→模块：21/25/29/...）
  const tl = code.location.topLeftFinderPattern;
  const tr = code.location.topRightFinderPattern;
  const bl = code.location.bottomLeftFinderPattern;

  // 每模块基向量（finder 中心间距 / (N-7)，finder 中心间隔 N-7 模块）
  const ux = (tr.x - tl.x) / (N - 7);
  const uy = (tr.y - tl.y) / (N - 7);
  const vx = (bl.x - tl.x) / (N - 7);
  const vy = (bl.y - tl.y) / (N - 7);

  // 外沿角 (0,0) = finder 中心 - 3.5 模块
  const ox = tl.x - 3.5 * ux - 3.5 * vx;
  const oy = tl.y - 3.5 * uy - 3.5 * vy;

  const grid: QrGrid = [];
  for (let r = 0; r < N; r++) {
    const row: (0 | 1)[] = [];
    for (let col = 0; col < N; col++) {
      const x = ox + (col + 0.5) * ux + (r + 0.5) * vx;
      const y = oy + (col + 0.5) * uy + (r + 0.5) * vy;
      const px = Math.max(0, Math.min(w - 1, Math.floor(x)));
      const py = Math.max(0, Math.min(h - 1, Math.floor(y)));
      const idx = (py * w + px) * 4;
      const lum = (data[idx] + data[idx + 1] + data[idx + 2]) / 3;
      row.push(lum < 128 ? 1 : 0);
    }
    grid.push(row);
  }
  return grid;
}

function Card({
  flipped,
  onFlip,
  items,
  placementRef,
  flowerGrid,
  lowQuality,
}: {
  flipped: boolean;
  onFlip: () => void;
  items: ShowcaseItemView[];
  placementRef: React.RefObject<Group | null>;
  flowerGrid: QrGrid | null;
  lowQuality: boolean;
}) {
  const group = useRef<Group>(null);
  const target = useRef(0);

  useEffect(() => {
    target.current = flipped ? Math.PI : 0;
  }, [flipped]);

  useFrame(() => {
    if (group.current) {
      group.current.rotation.x += (target.current - group.current.rotation.x) * 0.12;
    }
  });

  return (
    <group
      ref={group}
      onClick={(e) => {
        e.stopPropagation();
        onFlip();
      }}
    >
      <CampusScene flowerGrid={flowerGrid} lowQuality={lowQuality} />
      <group position={[0, -0.3, 0]} rotation={[Math.PI, 0, 0]}>
        <BackGarden items={items} placementRef={placementRef} />
        <Pedestal />
      </group>
    </group>
  );
}

export default function FlipCard({ targetUserId = null }: { targetUserId?: string | null }) {
  const router = useRouter();
  const { profile, loading, loggedIn } = useAuth();
  const [flipped, setFlipped] = useState(false);
  const [view, setView] = useState<ViewName>("front");
  const [mode, setMode] = useState<Mode>("orbit");
  const [transformMode, setTransformMode] = useState<TransformMode>("translate");
  // 展示模式 / 编辑模式：编辑仅名片所有者可进入，且与展示互斥
  const [editorMode, setEditorMode] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const isOwner = !targetUserId && loggedIn;

  // 分享场景：?user=<id> 拉取对方公开档案，正面显示对方姓名/学院
  const [targetProfile, setTargetProfile] = useState<{ name: string; college: string | null; major: string | null } | null>(null);

  useEffect(() => {
    if (!targetUserId) {
      setTargetProfile(null);
      return;
    }
    let cancelled = false;
    fetch(`/api/site?userId=${encodeURIComponent(targetUserId)}`)
      .then((r) => r.json())
      .then((d) => {
        if (!cancelled) setTargetProfile(d?.profile ?? null);
      })
      .catch(() => {
        if (!cancelled) setTargetProfile(null);
      });
    return () => {
      cancelled = true;
    };
  }, [targetUserId]);

  const [imageUrl, setImageUrl] = useState("");
  const [showcaseItems, setShowcaseItems] = useState<ShowcaseItemView[]>([]);
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState("");
  const [lowQuality, setLowQuality] = useState(false);
  const [ready, setReady] = useState(false);

  const [transform, setTransform] = useState<TransformState>(DEFAULT_TRANSFORM);
  const [undoStack, setUndoStack] = useState<TransformState[]>([]);
  const [redoStack, setRedoStack] = useState<TransformState[]>([]);

  const controlsRef = useRef<React.ElementRef<typeof OrbitControls>>(null);
  const plRef = useRef<React.ElementRef<typeof PointerLockControls>>(null);
  const placementRef = useRef<Group | null>(null);
  const dragStart = useRef<TransformState>(DEFAULT_TRANSFORM);
  const [walkLeafTexture, setWalkLeafTexture] = useState<THREE.Texture | null>(null);
  const [flowerGrid, setFlowerGrid] = useState<QrGrid | null>(null);
  const [qrError, setQrError] = useState("");
  const [qrVersion, setQrVersion] = useState(0);
  const [qrStatus, setQrStatus] = useState<"idle" | "extracting" | "uploading" | "ready" | "failed">("idle");
  const [showcaseVersion, setShowcaseVersion] = useState(0);
  const [saveStatus, setSaveStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [saveError, setSaveError] = useState("");
  const qrFileRef = useRef<HTMLInputElement>(null);

  async function handleQrFile(file: File) {
    setQrError("");
    setQrStatus("extracting");
    const url = URL.createObjectURL(file);
    const img = new Image();
    const { promise, resolve } = Promise.withResolvers<QrGrid | null>();
    img.onload = () => resolve(extractQrGrid(img));
    img.onerror = () => resolve(null);
    img.src = url;
    const grid = await promise;
    URL.revokeObjectURL(url);

    if (!isOwner) {
      // 非所有者：仅本地预览，不写库
      if (grid) {
        setFlowerGrid(grid);
        setQrStatus("ready");
      } else {
        setFlowerGrid(null);
        setQrStatus("failed");
        setQrError("二维码识别失败，请用清晰的正方形二维码图");
      }
      return;
    }

    setQrStatus("uploading");
    try {
      const token = localStorage.getItem("token") ?? "";
      const fd = new FormData();
      fd.append("file", file);
      fd.append("purpose", "qr");
      const up = await fetch("/api/upload", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: fd,
      });
      const upD = await up.json();
      if (!up.ok) throw new Error(upD?.error ?? "二维码上传失败");

      const nextVersion = qrVersion + 1;
      const body: Record<string, unknown> = { qrImageUrl: upD.url };
      if (grid) {
        body.qrMatrix = grid;
        body.qrMatrixVersion = nextVersion;
      }
      const save = await fetch("/api/card", {
        method: "PUT",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify(body),
      });
      const saveD = await save.json();
      if (!save.ok) throw new Error(saveD?.error ?? "二维码保存失败");

      setQrVersion(nextVersion);
      if (grid) {
        setFlowerGrid(grid);
        setQrStatus("ready");
      } else {
        setFlowerGrid(null);
        setQrStatus("failed");
        setQrError("原图已保存，但二维码解析失败；请换清晰图片重试");
      }
    } catch (e) {
      setQrStatus("failed");
      setQrError(e instanceof Error ? e.message : "二维码保存失败");
    }
  }

  async function saveLayout() {
    if (!isOwner) return;
    setSaveStatus("saving");
    setSaveError("");
    try {
      const token = localStorage.getItem("token") ?? "";
      const items = showcaseItems.map((it, i) => ({
        id: it.id.startsWith("local-") ? undefined : it.id,
        title: it.title ?? null,
        category: it.category ?? null,
        description: it.description ?? null,
        modelUrl: it.modelUrl,
        pos: i === 0 ? transform.position : it.pos,
        rot: i === 0 ? transform.rotation : it.rot,
        scale: i === 0 ? transform.scale : it.scale,
        sortOrder: i,
        isPublic: it.isPublic === true,
        projectId: it.projectId ?? null,
      }));
      const r = await fetch("/api/showcase", {
        method: "PUT",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ version: showcaseVersion, items }),
      });
      const d = await r.json();
      if (r.status === 409) {
        setSaveStatus("error");
        setSaveError(`布局已被其他设备修改（最新 v${d.currentVersion}），请刷新后重试`);
        return;
      }
      if (!r.ok) throw new Error(d?.error ?? "保存失败");
      setShowcaseVersion(d.version);
      setSaveStatus("saved");
    } catch (e) {
      setSaveStatus("error");
      setSaveError(e instanceof Error ? e.message : "保存失败");
    }
  }

  // 客户端懒创建落叶纹理（SSR 无 document）
  useEffect(() => {
    setWalkLeafTexture(createGinkgoLeafTexture("#E8B52A"));
  }, []);

  // 载入已保存的名片 / 展示台（仅所有者；刷新/重登后恢复）
  useEffect(() => {
    if (!isOwner) return;
    let cancelled = false;
    (async () => {
      try {
        const token = typeof window !== "undefined" ? localStorage.getItem("token") : null;
        if (!token) return;
        const r = await fetch("/api/card", { headers: { Authorization: `Bearer ${token}` } });
        if (!r.ok) return;
        const d = await r.json();
        if (cancelled) return;
        if (d.card?.qrMatrix) {
          try {
            setFlowerGrid(JSON.parse(d.card.qrMatrix) as QrGrid);
          } catch {
            /* 旧矩阵损坏则忽略，等待重新提取 */
          }
        }
        setQrVersion(d.card?.qrMatrixVersion ?? 0);
        if (d.showcase) {
          setShowcaseVersion(d.showcase.version ?? 0);
          const items: ShowcaseItemView[] = (d.showcase.items ?? []).map((it: Record<string, unknown>) => ({
            id: String(it.id),
            modelUrl: typeof it.modelUrl === "string" ? it.modelUrl : null,
            pos: [Number(it.positionX ?? 0), Number(it.positionY ?? 0), Number(it.positionZ ?? 0)] as [number, number, number],
            rot: [Number(it.rotationX ?? 0), Number(it.rotationY ?? 0), Number(it.rotationZ ?? 0)] as [number, number, number],
            scale: Number(it.scale ?? 1),
            title: typeof it.title === "string" ? it.title : null,
            category: typeof it.category === "string" ? it.category : null,
            description: typeof it.description === "string" ? it.description : null,
            isPublic: it.isPublic === true,
            projectId: typeof it.projectId === "string" ? it.projectId : null,
          }));
          setShowcaseItems(items);
          const first = items[0];
          if (first?.modelUrl) {
            setTransform({ position: first.pos, rotation: first.rot, scale: first.scale });
            setStatus("done");
          }
        }
      } catch {
        /* 加载失败：保留本地状态，不误报成功 */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isOwner]);

  // 视角切换
  useEffect(() => {
    const c = controlsRef.current;
    if (!c) return;
    const { pos, target } = VIEWS[view];
    c.object.position.set(pos[0], pos[1], pos[2]);
    c.target.set(target[0], target[1], target[2]);
    c.update();
  }, [view]);

  // 数值/撤销 更新 → 写回 group
  useEffect(() => {
    const g = placementRef.current;
    if (!g) return;
    g.position.set(transform.position[0], transform.position[1], transform.position[2]);
    g.rotation.set(transform.rotation[0], transform.rotation[1], transform.rotation[2]);
    g.scale.setScalar(transform.scale);
  }, [transform]);

  // Esc 退出漫游
  useEffect(() => {
    const onChange = () => {
      if (document.pointerLockElement === null) setMode("orbit");
    };
    document.addEventListener("pointerlockchange", onChange);
    return () => document.removeEventListener("pointerlockchange", onChange);
  }, []);

  const readTransform = useCallback((): TransformState => {
    const g = placementRef.current;
    if (!g) return DEFAULT_TRANSFORM;
    return {
      position: [g.position.x, g.position.y, g.position.z].map((v) =>
        Math.round(v * 1000) / 1000,
      ) as [number, number, number],
      rotation: [g.rotation.x, g.rotation.y, g.rotation.z].map((v) =>
        Math.round(v * 1000) / 1000,
      ) as [number, number, number],
      scale: Math.round(g.scale.x * 1000) / 1000,
    };
  }, []);

  const commit = useCallback(
    (prev: TransformState, next: TransformState) => {
      setUndoStack((s) => [...s, prev]);
      setRedoStack([]);
      setTransform(next);
    },
    [],
  );

  const undo = useCallback(() => {
    if (undoStack.length === 0) return;
    const prev = undoStack[undoStack.length - 1];
    setUndoStack(undoStack.slice(0, -1));
    setRedoStack([...redoStack, transform]);
    setTransform(prev);
  }, [undoStack, redoStack, transform]);

  const redo = useCallback(() => {
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setRedoStack(redoStack.slice(0, -1));
    setUndoStack([...undoStack, transform]);
    setTransform(next);
  }, [undoStack, redoStack, transform]);

  async function handleScan() {
    if (!imageUrl.trim() || status === "scanning") return;
    setStatus("scanning");
    setError("");
    try {
      const token = typeof window !== "undefined" ? localStorage.getItem("token") : null;
      if (!token) throw new Error("请先登录后再扫描");
      const res = await fetch("/api/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          imageUrl: imageUrl.trim(),
          provider: "tripo",
          idempotencyKey: crypto.randomUUID(),
        }),
      });
      const data = await res.json();
      const modelUrl = data?.task?.modelUrl ?? data?.modelUrl;
      if (!res.ok || !modelUrl) {
        throw new Error(data?.error || `扫描失败（HTTP ${res.status}）`);
      }
      setShowcaseItems((prev) => {
        const base: ShowcaseItemView[] =
          prev.length > 0
            ? prev
            : [
                {
                  id: `local-${Date.now()}`,
                  modelUrl: null,
                  pos: [0, 0, 0],
                  rot: [0, 0, 0],
                  scale: 1,
                  isPublic: false,
                  projectId: null,
                },
              ];
        return base.map((it, i) => (i === 0 ? { ...it, modelUrl } : it));
      });
      setStatus("loading");
    } catch (e) {
      setStatus("error");
      setError(e instanceof Error ? e.message : "扫描失败");
    }
  }

  const setField = (field: "position" | "rotation" | "scale", i: number, v: number) => {
    const next: TransformState = { ...transform };
    if (field === "scale") {
      next.scale = v;
    } else {
      const arr = [...(transform[field] as number[])] as [number, number, number];
      arr[i] = v;
      (next as unknown as Record<string, unknown>)[field] = arr;
    }
    commit(transform, next);
  };

  const editing = editorMode && flipped && !!showcaseItems[0]?.modelUrl && mode === "orbit";

  const nickname = targetUserId
    ? targetProfile
      ? `华科学子 · ${targetProfile.name}${targetProfile.college ? ` · ${targetProfile.college}` : ""}`
      : "华科学子 · …"
    : loading
      ? "华科学子 · …"
      : !loggedIn
        ? "华科学子 · 登录"
        : profile?.name
          ? `华科学子 · ${profile.name}${profile.college ? ` · ${profile.college}` : ""}`
          : "华科学子 · 完善档案";

  return (
    <div className="relative h-full w-full">
      <Canvas
        shadows={lowQuality ? false : "soft"}
        dpr={lowQuality ? 1 : [1, 2]}
        camera={{ position: [4.2, 2.5, 7.2], fov: 40 }}
        onCreated={() => setReady(true)}
      >
        <color attach="background" args={[config.skyColor]} />
        <Card flipped={flipped} onFlip={() => setFlipped((f) => !f)} items={showcaseItems} placementRef={placementRef} flowerGrid={flowerGrid} lowQuality={lowQuality} />

        {editing && (
          <TransformControls
            object={placementRef.current!}
            mode={transformMode}
            size={0.7}
            onMouseDown={() => {
              dragStart.current = readTransform();
              if (controlsRef.current) controlsRef.current.enabled = false;
            }}
            onMouseUp={() => {
              commit(dragStart.current, readTransform());
              if (controlsRef.current) controlsRef.current.enabled = true;
            }}
          />
        )}

        {mode === "orbit" ? (
          <OrbitControls ref={controlsRef} makeDefault enablePan={false} target={[0, 0.3, 0]} minDistance={3.5} maxDistance={15} />
        ) : (
          <PointerLockControls ref={plRef} />
        )}
        {mode === "walk" && <WalkControls controls={plRef} />}
        {mode === "walk" && walkLeafTexture && <WalkLeaves texture={walkLeafTexture} />}
      </Canvas>

      {/* 场景加载遮罩 */}
      <div
        className={`pointer-events-none absolute inset-0 z-20 flex items-center justify-center bg-white/70 transition-opacity duration-700 ${
          ready ? "opacity-0" : "opacity-100"
        }`}
      >
        <div className="flex flex-col items-center gap-3">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-[#2F6FED]/25 border-t-[#2F6FED]" />
          <span className="text-sm font-medium text-gray-600">场景加载中…</span>
        </div>
      </div>

      {/* 顶部栏：昵称 + 分享/编辑（前后共用） */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-30 flex items-start justify-between gap-2 p-4 sm:p-5">
        <div
          onClick={() => router.push(targetUserId ? `/site?user=${targetUserId}` : loggedIn ? "/profile" : "/login")}
          className="pointer-events-auto min-w-0 cursor-pointer select-none truncate rounded-full bg-black/35 px-4 py-2 text-sm font-semibold text-white backdrop-blur transition hover:bg-black/55"
        >
          {nickname}
        </div>
        <div className="pointer-events-auto flex shrink-0 items-center gap-2">
          <ShareButton shareTarget="site" />
          {isOwner && (
            <button
              onClick={() => setEditorMode((v) => !v)}
              className={`rounded-full px-4 py-2 text-sm font-medium shadow backdrop-blur transition ${
                editorMode
                  ? "bg-[#2F6FED] text-white hover:bg-[#1E5BD8]"
                  : "bg-white/90 text-gray-700 hover:bg-white"
              }`}
            >
              {editorMode ? "完成编辑" : "编辑"}
            </button>
          )}
        </div>
      </div>

      {/* 编辑模式提示 */}
      {editorMode && (
        <div className="absolute left-1/2 top-28 z-30 -translate-x-1/2 whitespace-nowrap rounded-full bg-[#2F6FED] px-4 py-1.5 text-xs font-medium text-white shadow">
          {flipped ? "编辑展示台 · 调整后点「完成编辑」" : "编辑模式 · 仅你可见"}
        </div>
      )}

      {/* 正面 · 编辑模式：更换二维码（展示模式不显示） */}
      {!flipped && editorMode && (
        <div className="absolute right-5 top-1/2 z-20 flex -translate-y-1/2 flex-col items-end gap-2">
          <input
            ref={qrFileRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) handleQrFile(f);
              e.target.value = "";
            }}
          />
          <button
            onClick={() => qrFileRef.current?.click()}
            className="flex items-center gap-1.5 rounded-full bg-white/90 px-4 py-2 text-sm font-medium text-gray-700 shadow backdrop-blur transition hover:bg-white"
          >
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 16v-4" />
              <path d="M12 8h.01" />
              <path d="M21 12a9 9 0 1 1-9-9" />
              <path d="M16 3v4" />
              <path d="M16 3h4" />
            </svg>
            导入微信二维码
          </button>
          {qrStatus !== "idle" && (
            <span
              className={`rounded px-2 py-1 text-right text-[11px] ${
                qrStatus === "failed"
                  ? "bg-red-500/80 text-white"
                  : qrStatus === "ready"
                    ? "bg-emerald-600/80 text-white"
                    : "bg-black/50 text-white"
              }`}
            >
              {qrStatus === "extracting"
                ? "二维码解析中…"
                : qrStatus === "uploading"
                  ? "二维码保存中…"
                  : qrStatus === "ready"
                    ? "二维码已保存 ✓"
                    : "二维码保存失败"}
            </span>
          )}
          {flowerGrid && (
            <button
              onClick={() => {
                setFlowerGrid(null);
                setQrError("");
              }}
              className="rounded-full bg-white/70 px-4 py-2 text-xs text-gray-500 transition hover:bg-white"
            >
              清除白花
            </button>
          )}
          {qrError && (
            <p className="max-w-[180px] rounded bg-red-500/80 px-2 py-1 text-right text-[11px] leading-tight text-white">
              {qrError}
            </p>
          )}
          <p className="hidden max-w-[160px] rounded bg-black/40 px-2 py-1 text-right text-[11px] leading-tight text-white/80 sm:block">
            俯视视角下，白花拼成你的微信二维码
          </p>
        </div>
      )}

      {/* 底部：设置（左）· 正面/背面/复位（中）· 背面入口（右） */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-30 flex items-end justify-between gap-2 p-4 sm:p-5">
        <div className="pointer-events-auto relative">
          <button
            onClick={() => setSettingsOpen((o) => !o)}
            className="rounded-full bg-white/90 px-3 py-1.5 text-xs font-medium text-gray-700 shadow backdrop-blur transition hover:bg-white"
          >
            设置
          </button>
          {settingsOpen && (
            <div className="absolute bottom-12 left-0 w-52 rounded-xl bg-white p-3 shadow-xl">
              <div className="mb-2 text-[11px] font-semibold text-gray-400">视角</div>
              <div className="mb-3 grid grid-cols-2 gap-1">
                {(
                  [
                    ["front", "正面"],
                    ["leftFront", "左前"],
                    ["rightFront", "右前"],
                    ["side", "侧面"],
                    ["top", "俯视"],
                  ] as [ViewName, string][]
                ).map(([name, label]) => (
                  <button
                    key={name}
                    onClick={() => {
                      setView(name);
                      setSettingsOpen(false);
                    }}
                    className={`rounded-lg px-2 py-1.5 text-xs font-medium transition ${
                      view === name ? "bg-[#2F6FED] text-white" : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <button
                onClick={() => setLowQuality((q) => !q)}
                className={`w-full rounded-lg px-2 py-1.5 text-xs font-medium transition ${
                  lowQuality ? "bg-[#2F6FED] text-white" : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                }`}
              >
                {lowQuality ? "低画质：开" : "低画质：关"}
              </button>
            </div>
          )}
        </div>

        <div className="pointer-events-auto flex rounded-full bg-white/90 p-1 shadow-lg backdrop-blur">
          <button
            onClick={() => {
              setFlipped(false);
              setView("front");
            }}
            className={`rounded-full px-2.5 py-1.5 text-xs font-medium transition sm:px-3.5 sm:py-2 sm:text-sm ${
              !flipped ? "bg-[#2F6FED] text-white shadow" : "text-gray-600 hover:bg-black/5 hover:text-gray-900"
            }`}
          >
            正面
          </button>
          <button
            onClick={() => setFlipped(true)}
            className={`rounded-full px-2.5 py-1.5 text-xs font-medium transition sm:px-3.5 sm:py-2 sm:text-sm ${
              flipped ? "bg-[#2F6FED] text-white shadow" : "text-gray-600 hover:bg-black/5 hover:text-gray-900"
            }`}
          >
            背面
          </button>
          <button
            onClick={() => setView("front")}
            className="rounded-full px-2.5 py-1.5 text-xs font-medium text-gray-600 transition hover:bg-black/5 hover:text-gray-900 sm:px-3.5 sm:py-2 sm:text-sm"
          >
            复位
          </button>
        </div>

        <div className="pointer-events-auto flex flex-col items-end gap-2 sm:flex-row sm:items-center">
          {flipped && !editorMode && (
            <>
              <button
                onClick={() => {
                  if (mode === "walk") {
                    setMode("orbit");
                  } else {
                    setMode("walk");
                    plRef.current?.lock();
                  }
                }}
                className="rounded-full bg-emerald-600 px-4 py-2 text-sm font-semibold text-white shadow transition hover:bg-emerald-700"
              >
                {mode === "walk" ? "退出漫游" : "进入漫游"}
              </button>
              <Link
                href="/team"
                className="rounded-full bg-white/90 px-4 py-2 text-sm font-medium text-gray-700 shadow backdrop-blur transition hover:bg-white"
              >
                团队名片
              </Link>
              <button
                onClick={() => router.push(targetUserId ? `/site?user=${targetUserId}` : profile?.userId ? `/site?user=${profile.userId}` : "/site")}
                className="rounded-full bg-white/90 px-4 py-2 text-sm font-medium text-gray-700 shadow backdrop-blur transition hover:bg-white"
              >
                进入个人详细网站
              </button>
            </>
          )}
        </div>
      </div>

      {/* 展示模式提示 */}
      {!editorMode && (
        <div className="pointer-events-none absolute bottom-20 left-1/2 z-10 hidden -translate-x-1/2 whitespace-nowrap rounded-full bg-black/40 px-3 py-1 text-[11px] text-white/80 sm:block">
          {flipped ? "拖拽旋转展示台 · 进入漫游可第一人称参观" : "拖拽旋转 · 点击卡片翻转"}
        </div>
      )}

      {/* 背面：扫描 + 精确摆放 + 漫游 */}
      {flipped && editorMode && (
        <>
          {/* 扫描栏 */}
          <div className="absolute left-1/2 top-16 flex w-[min(94vw,620px)] -translate-x-1/2 items-center gap-2">
            <input
              value={imageUrl}
              onChange={(e) => setImageUrl(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleScan()}
              placeholder="图片 URL（如 https://picsum.photos/512/512）"
              className="min-w-0 flex-1 rounded-full border border-gray-300 bg-white/95 px-4 py-2 text-sm shadow outline-none focus:border-[#2F6FED]"
            />
            <button
              onClick={handleScan}
              disabled={status === "scanning" || status === "loading"}
              className="shrink-0 rounded-full bg-[#2F6FED] px-5 py-2 text-sm font-semibold text-white shadow transition hover:bg-[#1E5BD8] disabled:opacity-60"
            >
              {status === "scanning" || status === "loading" ? "处理中…" : "扫描"}
            </button>
            <button
              onClick={() => {
                if (mode === "walk") {
                  setMode("orbit");
                } else {
                  setMode("walk");
                  plRef.current?.lock();
                }
              }}
              className="shrink-0 rounded-full bg-emerald-600 px-4 py-2 text-sm font-semibold text-white shadow transition hover:bg-emerald-700"
            >
              {mode === "walk" ? "退出漫游" : "进入漫游"}
            </button>
          </div>

          {/* 背面入口：团队名片 + 个人网站 */}
          <div className="absolute bottom-4 right-4 z-10 flex items-center gap-2 sm:bottom-5 sm:right-5">
            <Link
              href="/team"
              className="flex items-center gap-1.5 rounded-full bg-white/90 px-4 py-2 text-sm font-medium text-gray-700 shadow backdrop-blur transition hover:bg-white"
            >
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
                <circle cx="9" cy="7" r="4" />
                <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
                <path d="M16 3.13a4 4 0 0 1 0 7.75" />
              </svg>
              团队名片
            </Link>
            <button
              onClick={() => router.push(targetUserId ? `/site?user=${targetUserId}` : profile?.userId ? `/site?user=${profile.userId}` : "/site")}
              className="flex items-center gap-1.5 rounded-full bg-white/90 px-4 py-2 text-sm font-medium text-gray-700 shadow backdrop-blur transition hover:bg-white"
            >
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
                <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
              </svg>
              进入个人详细网站
            </button>
          </div>

          {status === "scanning" && (
            <div className="absolute left-1/2 top-40 -translate-x-1/2 rounded-full bg-black/60 px-4 py-2 text-sm text-white">
              扫描中（约 40 秒），请稍候…
            </div>
          )}
          {status === "loading" && (
            <div className="absolute left-1/2 top-40 -translate-x-1/2 rounded-full bg-black/60 px-4 py-2 text-sm text-white">
              模型下载中…
            </div>
          )}
          {status === "error" && (
            <div className="absolute left-1/2 top-40 w-[min(94vw,620px)] -translate-x-1/2 rounded-xl bg-red-50 px-4 py-2 text-sm text-red-600">
              {error}
            </div>
          )}

          {/* 精确摆放面板 */}
          {editing && (
            <div className="absolute right-4 top-1/2 w-56 -translate-y-1/2 rounded-xl bg-white/95 p-3 shadow-lg">
              <div className="mb-2 flex items-center justify-between">
                <span className="text-sm font-semibold text-gray-800">精确摆放</span>
                <div className="flex gap-1">
                  <button
                    onClick={undo}
                    disabled={undoStack.length === 0}
                    className="rounded bg-gray-100 px-2 py-1 text-xs text-gray-700 disabled:opacity-40"
                  >
                    撤销
                  </button>
                  <button
                    onClick={redo}
                    disabled={redoStack.length === 0}
                    className="rounded bg-gray-100 px-2 py-1 text-xs text-gray-700 disabled:opacity-40"
                  >
                    重做
                  </button>
                </div>
              </div>

              <div className="mb-2 flex gap-1">
                {(
                  [
                    ["translate", "移动"],
                    ["rotate", "旋转"],
                    ["scale", "缩放"],
                  ] as [TransformMode, string][]
                ).map(([m, label]) => (
                  <button
                    key={m}
                    onClick={() => setTransformMode(m)}
                    className={`flex-1 rounded px-1 py-1 text-xs ${
                      transformMode === m ? "bg-[#2F6FED] text-white" : "bg-gray-100 text-gray-600"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <NumRow label="位置 X" value={transform.position[0]} onChange={(v) => setField("position", 0, v)} />
              <NumRow label="位置 Y" value={transform.position[1]} onChange={(v) => setField("position", 1, v)} />
              <NumRow label="位置 Z" value={transform.position[2]} onChange={(v) => setField("position", 2, v)} />
              <NumRow label="旋转 X°" value={transform.rotation[0]} onChange={(v) => setField("rotation", 0, v)} deg />
              <NumRow label="旋转 Y°" value={transform.rotation[1]} onChange={(v) => setField("rotation", 1, v)} deg />
              <NumRow label="旋转 Z°" value={transform.rotation[2]} onChange={(v) => setField("rotation", 2, v)} deg />
              <NumRow label="缩放" value={transform.scale} onChange={(v) => setField("scale", 0, v)} />

              <p className="mt-2 text-[11px] text-gray-400">拖动模型或输入数值；Enter 提交</p>
            </div>
          )}

          {editing && (
            <div className="absolute bottom-24 right-4 z-20 flex flex-col items-end gap-1">
              <button
                onClick={saveLayout}
                disabled={saveStatus === "saving"}
                className="rounded-full bg-[#2F6FED] px-5 py-2 text-sm font-semibold text-white shadow transition hover:bg-[#1E5BD8] disabled:opacity-60"
              >
                {saveStatus === "saving" ? "保存中…" : "保存布局"}
              </button>
              {saveStatus === "saved" && (
                <span className="rounded bg-emerald-600/90 px-2 py-1 text-[11px] text-white">已保存</span>
              )}
              {saveStatus === "error" && (
                <span className="max-w-[240px] rounded bg-red-500/90 px-2 py-1 text-right text-[11px] text-white">
                  {saveError}
                </span>
              )}
            </div>
          )}

          {status === "done" && mode === "orbit" && (
            <div className="absolute bottom-5 left-1/2 -translate-x-1/2 rounded-full bg-black/50 px-4 py-2 text-xs text-white">
              拖拽旋转视角 · 选中模型可拖动摆放
            </div>
          )}
          {mode === "walk" && (
            <div className="absolute bottom-5 left-1/2 -translate-x-1/2 rounded-full bg-black/60 px-4 py-2 text-xs text-white">
              WASD 行走 · 鼠标转视角 · Esc 退出
            </div>
          )}
        </>
      )}
    </div>
  );
}

function NumRow({
  label,
  value,
  onChange,
  deg = false,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  deg?: boolean;
}) {
  const display = deg ? (value * 180) / Math.PI : value;
  return (
    <label className="mb-1 flex items-center gap-2 text-xs text-gray-600">
      <span className="w-14 shrink-0">{label}</span>
      <input
        type="number"
        step={deg ? 1 : 0.05}
        value={Number(display.toFixed(2))}
        onChange={(e) => {
          const v = parseFloat(e.target.value);
          if (Number.isNaN(v)) return;
          onChange(deg ? (v * Math.PI) / 180 : v);
        }}
        className="min-w-0 flex-1 rounded border border-gray-200 px-2 py-1 text-right text-gray-800 outline-none focus:border-[#2F6FED]"
      />
    </label>
  );
}
