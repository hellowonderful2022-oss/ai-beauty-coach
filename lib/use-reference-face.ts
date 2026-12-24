"use client";

import { useCallback, useRef, useState } from "react";
import { compareFaces } from "./face-comparison";
import { CANONICAL_VERTICES } from "./face-mesh";
import { readPhoto } from "./use-face-scan";
import { detectSmallFace, type FoundFace } from "./face-landmarker";
import { readLookColors } from "./look-colors";
import type { FaceComparison, FaceFrame, LookColors } from "@/types/beauty";

export type ReferenceStatus = "idle" | "loading" | "ready" | "unreadable" | "no-face" | "failed";

/** 얼굴이 작게 찍힌 사진도 쓸 수 있게 크게 읽는다. */
const REFERENCE_MAX = 2560;

/** 추구미 사진과 내 얼굴을 비교한다. 추구미 사진은 서버로 보내지 않고 기기 안에서만 쓴다. */
export function useReferenceFace(frame: FaceFrame) {
  const mine = frame.landmarks;
  const [colors, setColors] = useState<LookColors | null>(null);
  const [status, setStatus] = useState<ReferenceStatus>("idle");
  const [comparison, setComparison] = useState<FaceComparison | null>(null);
  const [isExample, setIsExample] = useState(false);
  /** 비교할 때마다 늘어난다. 화면이 이전 선택을 버리는 데 쓴다 */
  const [version, setVersion] = useState(0);
  const latest = useRef(0);

  const openPhoto = useCallback(
    async (file: File) => {
      const id = ++latest.current;
      const finish = (next: ReferenceStatus, result: FaceComparison | null = null, look: LookColors | null = null) => {
        if (latest.current !== id) return;
        setComparison(result);
        setColors(look);
        setVersion((value) => value + 1);
        setIsExample(false);
        setStatus(next);
      };
      if (!mine) return;
      setStatus("loading");
      let image: HTMLCanvasElement;
      try {
        image = await readPhoto(file, REFERENCE_MAX);
      } catch {
        finish("unreadable");
        return;
      }
      try {
        const target: FoundFace | null = await detectSmallFace(image);
        if (target) finish("ready", compareFaces(mine, target.landmarks, frame), readLookColors(target.image, target.landmarks));
        else finish("no-face");
      } catch {
        finish("failed");
      }
    },
    [mine, frame],
  );

  /** 사진 없이 기능을 미리 볼 때 쓰는 3D 기본 얼굴. 미의 기준이 아니다. */
  const openStandard = useCallback(() => {
    if (!mine) return;
    latest.current++;
    setComparison(compareFaces(mine, CANONICAL_VERTICES, frame));
    setIsExample(true);
    setColors(null);
    setVersion((value) => value + 1);
    setStatus("ready");
  }, [mine, frame]);

  return { status, comparison, colors, isExample, version, openPhoto, openStandard };
}
