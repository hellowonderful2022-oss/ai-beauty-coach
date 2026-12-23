import data from "./face-mesh-data.json";
import type { Point3 } from "@/types/beauty";

type Pair = [number, number];

/** MediaPipe 표준 얼굴 메쉬의 위상 정보. 인덱스는 FaceLandmarker 결과와 같다. */
export const MESH_VERTEX_COUNT = data.vertices.length;
export const CANONICAL_VERTICES: Point3[] = data.vertices.map(([x, y, z]) => ({ x, y, z }));
export const MESH_TRIANGLES = data.triangles as [number, number, number][];
export const MESH_EDGES = data.edges as Pair[];
export const MESH_CONTOURS = data.contours as unknown as Record<
  "oval" | "lips" | "eyes" | "brows",
  Pair[]
>;
/** 각 정점의 좌우 대칭 짝 */
export const MIRROR_INDEX: number[] = data.mirror;

export interface Subdivision {
  /** 새 정점 = 두 기존 정점의 중점. 순서대로 뒤에 붙는다. */
  midpoints: Pair[];
  triangles: [number, number, number][];
}

/** 음영을 부드럽게 하려고 삼각형을 4등분한다. */
export function subdivide(triangles: [number, number, number][], vertexCount: number): Subdivision {
  const midpoints: Pair[] = [];
  const seen = new Map<number, number>();
  const mid = (a: number, b: number) => {
    const key = Math.min(a, b) * 100_000 + Math.max(a, b);
    let index = seen.get(key);
    if (index === undefined) {
      index = vertexCount + midpoints.length;
      midpoints.push([a, b]);
      seen.set(key, index);
    }
    return index;
  };
  const out: [number, number, number][] = [];
  for (const [a, b, c] of triangles) {
    const ab = mid(a, b);
    const bc = mid(b, c);
    const ca = mid(c, a);
    out.push([a, ab, ca], [ab, b, bc], [ca, bc, c], [ab, bc, ca]);
  }
  return { midpoints, triangles: out };
}
