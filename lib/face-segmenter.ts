import type { ImageSegmenter } from "@mediapipe/tasks-vision";

/** 모델이 구분하는 영역 중 얼굴 피부 */
const FACE_SKIN = 3;

let loading: Promise<ImageSegmenter> | null = null;

async function create() {
  const { FilesetResolver, ImageSegmenter } = await import("@mediapipe/tasks-vision");
  const fileset = await FilesetResolver.forVisionTasks("/mediapipe");
  return ImageSegmenter.createFromOptions(fileset, {
    baseOptions: { modelAssetPath: "/models/selfie_multiclass_256x256.tflite", delegate: "CPU" },
    runningMode: "IMAGE",
    outputCategoryMask: true,
    outputConfidenceMasks: false,
  });
}

export interface SkinMask {
  width: number;
  height: number;
  isSkin: (x: number, y: number) => boolean;
}

/** 머리카락·목·배경을 뺀 얼굴 피부 영역을 찾는다. 약 16MB 모델이라 필요할 때만 불러온다. */
export async function segmentFaceSkin(image: HTMLCanvasElement): Promise<SkinMask | null> {
  loading ??= create().catch((error) => {
    loading = null;
    throw error;
  });
  const mask = (await loading).segment(image).categoryMask;
  if (!mask) return null;
  const { width, height } = mask;
  const data = mask.getAsUint8Array().slice();
  mask.close();
  return { width, height, isSkin: (x, y) => data[y * width + x] === FACE_SKIN };
}
