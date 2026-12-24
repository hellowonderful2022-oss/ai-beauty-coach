"use client";

import { useEffect, useState } from "react";
import { measureFaceLine } from "./face-line";
import { segmentFaceSkin } from "./face-segmenter";
import type { FaceFrame, FaceLine } from "@/types/beauty";

export type FaceLineState = { status: "loading" } | { status: "unavailable" } | { status: "ready"; line: FaceLine };

/** 사진에서 얼굴 윤곽선이 들어간 곳을 잰다. 기기 안에서만 처리한다. */
export function useFaceLine({ image, landmarks }: FaceFrame): FaceLineState {
  const [state, setState] = useState<{ image: HTMLCanvasElement; line: FaceLine | null } | null>(null);
  useEffect(() => {
    if (!image || !landmarks) return;
    let live = true;
    segmentFaceSkin(image)
      .then((mask) => (mask ? measureFaceLine(mask, landmarks) : null))
      .catch(() => null)
      .then((line) => {
        if (live) setState({ image, line });
      });
    return () => {
      live = false;
    };
  }, [image, landmarks]);
  if (!image || !landmarks) return { status: "unavailable" };
  if (state?.image !== image) return { status: "loading" };
  return state.line ? { status: "ready", line: state.line } : { status: "unavailable" };
}
