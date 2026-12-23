import type { FaceLandmarker } from "@mediapipe/tasks-vision";
import { MESH_VERTEX_COUNT } from "./face-mesh";
import type { Point3 } from "@/types/beauty";

let loading: Promise<FaceLandmarker> | null = null;
let runningMode: "VIDEO" | "IMAGE" = "VIDEO";

async function create(): Promise<FaceLandmarker> {
  const { FaceLandmarker, FilesetResolver } = await import("@mediapipe/tasks-vision");
  const fileset = await FilesetResolver.forVisionTasks("/mediapipe");
  const build = (delegate: "GPU" | "CPU") =>
    FaceLandmarker.createFromOptions(fileset, {
      baseOptions: { modelAssetPath: "/models/face_landmarker.task", delegate },
      runningMode: "VIDEO",
      numFaces: 1,
    });
  return build("GPU").catch(() => build("CPU"));
}

/** 모델은 한 번만 불러온다. 실패하면 다음 호출에서 다시 시도한다. */
export function loadFaceLandmarker(): Promise<FaceLandmarker> {
  loading ??= create().catch((error) => {
    loading = null;
    throw error;
  });
  return loading;
}

type Raw = { x: number; y: number; z: number }[] | undefined;

// z는 이미지 폭 기준으로 정규화되어 있다.
const toPixels = (raw: Raw, canvas: HTMLCanvasElement): Point3[] | null =>
  raw && raw.length >= MESH_VERTEX_COUNT
    ? raw.map((p) => ({ x: p.x * canvas.width, y: p.y * canvas.height, z: p.z * canvas.width }))
    : null;

export async function detectInImage(canvas: HTMLCanvasElement): Promise<Point3[] | null> {
  const landmarker = await loadFaceLandmarker();
  if (runningMode !== "IMAGE") {
    await landmarker.setOptions({ runningMode: "IMAGE" });
    runningMode = "IMAGE";
  }
  return toPixels(landmarker.detect(canvas).faceLandmarks[0], canvas);
}

export async function prepareVideoDetector() {
  const landmarker = await loadFaceLandmarker();
  if (runningMode !== "VIDEO") {
    await landmarker.setOptions({ runningMode: "VIDEO" });
    runningMode = "VIDEO";
  }
  return (canvas: HTMLCanvasElement, now: number): Point3[] | null =>
    toPixels(landmarker.detectForVideo(canvas, now).faceLandmarks[0], canvas);
}
