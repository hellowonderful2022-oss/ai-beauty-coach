"use client";

import { useCallback, useRef, useState } from "react";
import { compareFaces } from "./face-comparison";
import { measureFace } from "./face-geometry";
import { detectSmallFace } from "./face-landmarker";
import { CANONICAL_VERTICES } from "./face-mesh";
import { readPhoto } from "./use-face-scan";
import type { FaceComparison, Point3 } from "@/types/beauty";

export type ReferenceStatus = "idle" | "loading" | "ready" | "unreadable" | "no-face" | "failed";

/** 고개가 이보다 돌아가면 가려진 쪽을 추정하게 되어 비율이 부정확하다. */
const MAX_YAW_DEG = 12;
/** 얼굴이 작게 찍힌 사진도 쓸 수 있게 크게 읽는다. */
const REFERENCE_MAX = 2560;

/** 추구미 사진과 내 얼굴을 비교한다. 추구미 사진은 서버로 보내지 않고 기기 안에서만 쓴다. */
export function useReferenceFace(mine: Point3[] | null) {
  const [status, setStatus] = useState<ReferenceStatus>("idle");
  const [comparison, setComparison] = useState<FaceComparison | null>(null);
  const [isExample, setIsExample] = useState(false);
  const [isTurned, setIsTurned] = useState(false);
  const latest = useRef(0);

  const openPhoto = useCallback(
    async (file: File) => {
      const id = ++latest.current;
      const finish = (next: ReferenceStatus, result: FaceComparison | null = null, turned = false) => {
        if (latest.current !== id) return;
        setComparison(result);
        setIsExample(false);
        setIsTurned(turned);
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
        const target = await detectSmallFace(image);
        if (target) {
          finish("ready", compareFaces(mine, target), Math.abs(measureFace(target).yawDeg) > MAX_YAW_DEG);
        }
        else finish("no-face");
      } catch {
        finish("failed");
      }
    },
    [mine],
  );

  /** 사진 없이 기능을 미리 볼 때 쓰는 3D 기본 얼굴. 미의 기준이 아니다. */
  const openStandard = useCallback(() => {
    if (!mine) return;
    latest.current++;
    setComparison(compareFaces(mine, CANONICAL_VERTICES));
    setIsExample(true);
    setIsTurned(false);
    setStatus("ready");
  }, [mine]);

  return { status, comparison, isExample, isTurned, openPhoto, openStandard };
}
