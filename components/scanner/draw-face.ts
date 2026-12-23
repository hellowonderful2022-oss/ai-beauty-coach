import {
  MESH_CONTOURS,
  MESH_EDGES,
  MESH_TRIANGLES,
  MESH_VERTEX_COUNT,
  subdivide,
} from "@/lib/face-mesh";
import type { Point3 } from "@/types/beauty";
import { CANVAS } from "./theme";

type Ctx = CanvasRenderingContext2D;
type Rgb = [number, number, number];

export interface View {
  scale: number;
  x: number;
  y: number;
}

export const project = (points: Point3[], view: View): Point3[] =>
  points.map((p) => ({ x: p.x * view.scale + view.x, y: p.y * view.scale + view.y, z: p.z * view.scale }));

/* ── 샘플 얼굴 표면 ───────────────────────────────────────── */

const FINE = subdivide(MESH_TRIANGLES, MESH_VERTEX_COUNT);
const FINER = subdivide(FINE.triangles, MESH_VERTEX_COUNT + FINE.midpoints.length);

export type SurfaceLook = "scanner" | "skin";

const LOOKS: Record<SurfaceLook, { dark: Rgb; light: Rgb; rim: Rgb; rimPower: number }> = {
  scanner: { dark: [4, 14, 38], light: [30, 96, 200], rim: [0, 200, 255], rimPower: 0.55 },
  skin: { dark: [142, 96, 82], light: [240, 205, 186], rim: [120, 80, 74], rimPower: 0.35 },
};

function vertexNormals(points: Point3[]): Point3[] {
  const normals = Array.from({ length: MESH_VERTEX_COUNT }, () => ({ x: 0, y: 0, z: 0 }));
  for (const [ia, ib, ic] of MESH_TRIANGLES) {
    const a = points[ia], b = points[ib], c = points[ic];
    const ux = b.x - a.x, uy = b.y - a.y, uz = b.z - a.z;
    const vx = c.x - a.x, vy = c.y - a.y, vz = c.z - a.z;
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    for (const i of [ia, ib, ic]) {
      normals[i].x += nx;
      normals[i].y += ny;
      normals[i].z += nz;
    }
  }
  return normals;
}

const extend = (points: Point3[], midpoints: [number, number][]) => {
  const out = points.slice();
  for (const [a, b] of midpoints) {
    out.push({
      x: (out[a].x + out[b].x) / 2,
      y: (out[a].y + out[b].y) / 2,
      z: (out[a].z + out[b].z) / 2,
    });
  }
  return out;
};

/** 표면을 음영으로 채운다. fine은 정지 화면용 고해상도. */
export function drawSurface(ctx: Ctx, landmarks: Point3[], look: SurfaceLook, fine = false) {
  const base = landmarks.slice(0, MESH_VERTEX_COUNT);
  let points = extend(base, FINE.midpoints);
  let normals = extend(vertexNormals(base), FINE.midpoints);
  let triangles = FINE.triangles;
  if (fine) {
    points = extend(points, FINER.midpoints);
    normals = extend(normals, FINER.midpoints);
    triangles = FINER.triangles;
  }

  const { dark, light, rim, rimPower } = LOOKS[look];
  const depth = triangles.map(([a, b, c]) => points[a].z + points[b].z + points[c].z);
  const order = triangles.map((_, i) => i).sort((a, b) => depth[b] - depth[a]);

  ctx.save();
  ctx.lineWidth = 0.8;
  ctx.lineJoin = "round";
  for (const i of order) {
    const [a, b, c] = triangles[i];
    const nx = normals[a].x + normals[b].x + normals[c].x;
    const ny = normals[a].y + normals[b].y + normals[c].y;
    const nz = normals[a].z + normals[b].z + normals[c].z;
    const length = Math.hypot(nx, ny, nz) || 1;
    const facing = -nz / length;
    if (facing < -0.15) continue;
    // 왼쪽 위 앞에서 비추는 조명
    const diffuse = Math.max(0, (-0.38 * nx - 0.5 * ny - 0.78 * nz) / length);
    const lit = Math.pow(diffuse, 1.25);
    const edge = Math.pow(1 - Math.max(0, facing), 2.4) * rimPower;
    const channel = (k: number) =>
      Math.round((dark[k] + (light[k] - dark[k]) * lit) * (1 - edge) + rim[k] * edge);
    const color = `rgb(${channel(0)},${channel(1)},${channel(2)})`;
    ctx.fillStyle = color;
    ctx.strokeStyle = color;
    ctx.beginPath();
    ctx.moveTo(points[a].x, points[a].y);
    ctx.lineTo(points[b].x, points[b].y);
    ctx.lineTo(points[c].x, points[c].y);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

/* ── 와이어프레임 ─────────────────────────────────────────── */

const DEPTH_BUCKETS = 6;

export interface MeshOptions {
  opacity: number;
  /** 레이저의 y좌표. 가까운 선이 밝아진다. */
  laserY?: number;
  /** 사진이나 카메라 위에서는 배경에 묻히지 않도록 선을 강하게 그린다. */
  overPhoto?: boolean;
}

function strokeEdges(ctx: Ctx, points: Point3[], edges: [number, number][]) {
  ctx.beginPath();
  for (const [a, b] of edges) {
    ctx.moveTo(points[a].x, points[a].y);
    ctx.lineTo(points[b].x, points[b].y);
  }
  ctx.stroke();
}

export function drawMesh(ctx: Ctx, points: Point3[], { opacity, laserY, overPhoto = false }: MeshOptions) {
  let near = Infinity;
  let far = -Infinity;
  for (let i = 0; i < MESH_VERTEX_COUNT; i++) {
    near = Math.min(near, points[i].z);
    far = Math.max(far, points[i].z);
  }
  const range = far - near || 1;
  const faceWidth = Math.abs(points[454].x - points[234].x);
  const unit = Math.min(1.6, Math.max(0.7, faceWidth / 320));

  const buckets: [number, number][][] = Array.from({ length: DEPTH_BUCKETS }, () => []);
  const hot: [number, number][] = [];
  const reach = faceWidth * 0.13;
  for (const edge of MESH_EDGES) {
    const [a, b] = edge;
    const closeness = 1 - ((points[a].z + points[b].z) / 2 - near) / range;
    buckets[Math.min(DEPTH_BUCKETS - 1, Math.floor(closeness * DEPTH_BUCKETS))].push(edge);
    if (laserY !== undefined && Math.abs((points[a].y + points[b].y) / 2 - laserY) < reach) hot.push(edge);
  }

  ctx.save();
  ctx.lineCap = "round";
  // 앞쪽일수록 시안, 뒤쪽일수록 코발트
  buckets.forEach((edges, i) => {
    const t = i / (DEPTH_BUCKETS - 1);
    ctx.globalAlpha = Math.min(1, opacity * (0.28 + 0.42 * t) * (overPhoto ? 1.6 : 1));
    ctx.strokeStyle = `rgb(${Math.round(41 * (1 - t))},${Math.round(121 + 108 * t)},255)`;
    ctx.lineWidth = unit * (0.55 + 0.25 * t) * (overPhoto ? 1.35 : 1);
    strokeEdges(ctx, points, edges);
  });

  if (hot.length) {
    ctx.globalAlpha = 0.95;
    ctx.strokeStyle = "#B8F7FF";
    ctx.lineWidth = unit * 1.1;
    strokeEdges(ctx, points, hot);
  }

  ctx.strokeStyle = CANVAS.cyan;
  const outlines = [MESH_CONTOURS.oval, MESH_CONTOURS.lips, MESH_CONTOURS.eyes, MESH_CONTOURS.brows, NOSE_LINES];
  for (const edges of outlines) {
    ctx.globalAlpha = opacity * 0.2;
    ctx.lineWidth = unit * 5;
    strokeEdges(ctx, points, edges);
    ctx.globalAlpha = Math.min(1, opacity * 1.05);
    ctx.lineWidth = unit * 1.5;
    strokeEdges(ctx, points, edges);
  }
  ctx.restore();
}

const chain = (indices: number[]): [number, number][] =>
  indices.slice(1).map((index, i) => [indices[i], index]);

const NOSE_LINES = [
  ...chain([168, 6, 197, 195, 5, 4]),
  ...chain([129, 98, 97, 2, 326, 327, 358]),
];
