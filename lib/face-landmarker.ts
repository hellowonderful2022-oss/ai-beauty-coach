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

const crop = (image: HTMLCanvasElement, x: number, y: number, side: number) => {
  const canvas = document.createElement("canvas");
  canvas.width = side;
  canvas.height = side;
  canvas.getContext("2d")!.drawImage(image, x, y, side, side, 0, 0, side, side);
  return canvas;
};

export interface FoundFace {
  /** 좌표의 기준이 되는 사진(잘라 낸 조각일 수 있다) */
  image: HTMLCanvasElement;
  landmarks: Point3[];
}

/**
 * 전신 사진이나 캡처 화면처럼 얼굴이 작은 사진에서도 얼굴을 찾는다.
 * 모델은 사진을 작게 줄여서 보기 때문에, 못 찾으면 겹치는 조각으로 나눠 가장 큰 얼굴을 고른다.
 */
export async function detectSmallFace(image: HTMLCanvasElement): Promise<FoundFace | null> {
  const whole = await detectInImage(image);
  if (whole) return { image, landmarks: whole };
  const short = Math.min(image.width, image.height);
  for (const part of [1, 2, 3]) {
    const side = Math.floor(short / part);
    let best: { x: number; y: number; width: number } | null = null;
    for (let y = 0; ; y = Math.min(y + side / 2, image.height - side)) {
      for (let x = 0; ; x = Math.min(x + side / 2, image.width - side)) {
        const face = await detectInImage(crop(image, x, y, side));
        if (face) {
          const xs = face.map((p) => p.x);
          const ys = face.map((p) => p.y);
          const [left, right, top, bottom] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
          if (!best || right - left > best.width) {
            best = { x: x + (left + right) / 2, y: y + (top + bottom) / 2, width: right - left };
          }
        }
        if (x >= image.width - side) break;
      }
      if (y >= image.height - side) break;
    }
    // 조각 경계에서 잘린 얼굴일 수 있으니 얼굴을 가운데 두고 다시 잰다.
    if (best) {
      const close = crop(image, best.x - best.width, best.y - best.width, Math.round(best.width * 2));
      const landmarks = await detectInImage(close);
      return landmarks && { image: close, landmarks };
    }
  }
  return null;
}
