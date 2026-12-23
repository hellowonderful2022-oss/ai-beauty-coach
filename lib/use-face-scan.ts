"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { requestAnalysis } from "./analysis-client";
import { measureFace } from "./face-geometry";
import { detectInImage, prepareVideoDetector } from "./face-landmarker";
import { measurePores } from "./pore-analysis";
import { sampleFrame } from "./sample-face";
import type { FaceFrame, FaceMeasurements, FacialAnalysisResult, ScanMode } from "@/types/beauty";

/** 화면이 레이저 애니메이션을 맞출 수 있도록 공개한다. */
export const SCAN_DURATION_MS = 2000;
export const SCAN_STAGES = [
  "3D 윤곽 대칭 측정 중...",
  "볼륨 꺼짐 및 두피 탄력 분석 중...",
  "수분·각질 맵핑 중...",
] as const;

const FRAME_MAX = 960;
const UPLOAD_MAX = 1280;
/** 모공을 재려면 원본에 가까운 해상도가 필요하다. */
const PHOTO_MAX = 4096;

/** 스캔 전에 실시간으로 보여 주는 값. 모공은 스캔할 때만 잰다. */
export type HeadPose = Omit<FaceMeasurements, "pores">;
export type ScanPhase = "ready" | "scanning" | "done";
export type ScanNotice =
  | "camera-denied"
  | "camera-unavailable"
  | "camera-insecure"
  | "model-failed"
  | "photo-unreadable"
  | "photo-no-face"
  | "analysis-failed";

export interface FaceScan {
  mode: ScanMode;
  phase: ScanPhase;
  /** 카메라나 인식 모델을 준비하는 중 */
  preparing: boolean;
  /** 지금 화면에서 얼굴이 잡혔는지 */
  faceFound: boolean;
  measurements: HeadPose | null;
  /** SCAN_STAGES 인덱스 */
  stage: number;
  /** performance.now() 기준 스캔 시작 시각. phase가 scanning일 때만 의미가 있다. */
  startedAt: number;
  notice: ScanNotice | null;
  result: FacialAnalysisResult | null;
  /** 스캔한 순간의 정지 프레임 */
  capture: FaceFrame | null;
  /** 매 프레임 호출해 지금 그릴 얼굴을 얻는다. */
  readFrame: (now: number) => FaceFrame | null;
  openCamera: () => Promise<void>;
  openSample: () => void;
  openPhoto: (file: File) => Promise<void>;
  start: () => Promise<void>;
  reset: () => void;
}

function createCanvas(width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(width);
  canvas.height = Math.round(height);
  return canvas;
}

function scaledCopy(source: CanvasImageSource, width: number, height: number, max: number) {
  const ratio = Math.min(1, max / Math.max(width, height));
  const canvas = createCanvas(width * ratio, height * ratio);
  const context = canvas.getContext("2d")!;
  context.imageSmoothingQuality = "high";
  context.drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas;
}

export async function readPhoto(file: File, max: number): Promise<HTMLCanvasElement> {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  const canvas = scaledCopy(bitmap, bitmap.width, bitmap.height, max);
  bitmap.close();
  return canvas;
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * 스캐너의 모든 상태와 동작. 화면 디자인을 통째로 바꿔도 이 훅은 그대로 쓴다.
 */
export function useFaceScan(): FaceScan {
  const [mode, setMode] = useState<ScanMode>("sample");
  const [phase, setPhase] = useState<ScanPhase>("ready");
  const [preparing, setPreparing] = useState(false);
  const [faceFound, setFaceFound] = useState(true);
  const [measurements, setMeasurements] = useState<HeadPose | null>(null);
  const [stage, setStage] = useState(0);
  const [startedAt, setStartedAt] = useState(0);
  const [notice, setNotice] = useState<ScanNotice | null>(null);
  const [result, setResult] = useState<FacialAnalysisResult | null>(null);
  const [capture, setCapture] = useState<FaceFrame | null>(null);

  const stream = useRef<MediaStream | null>(null);
  const video = useRef<HTMLVideoElement | null>(null);
  const detect = useRef<Awaited<ReturnType<typeof prepareVideoDetector>> | null>(null);
  const live = useRef<FaceFrame | null>(null);
  const lastVideoTime = useRef(-1);
  const lastReport = useRef(0);
  const sway = useRef(1);
  /** 입력을 바꾸거나 초기화할 때마다 올려서, 늦게 도착한 이전 작업을 버린다. */
  const session = useRef(0);
  const request = useRef<AbortController | null>(null);

  const stopCamera = useCallback(() => {
    stream.current?.getTracks().forEach((track) => track.stop());
    stream.current = null;
    if (video.current) video.current.srcObject = null;
    video.current = null;
    detect.current = null;
  }, []);

  /** 진행 중이던 모든 것을 정리하고 새 세션 번호를 돌려준다. */
  const beginSession = useCallback(
    (nextMode: ScanMode) => {
      request.current?.abort();
      stopCamera();
      live.current = null;
      setMode(nextMode);
      setPhase("ready");
      setPreparing(false);
      setNotice(null);
      setResult(null);
      setCapture(null);
      setMeasurements(null);
      setFaceFound(nextMode === "sample");
      return ++session.current;
    },
    [stopCamera],
  );

  const startSample = useCallback(() => {
    beginSession("sample");
  }, [beginSession]);

  const startCamera = useCallback(async () => {
    const id = beginSession("camera");
    const fail = (reason: ScanNotice) => {
      if (session.current !== id) return;
      beginSession("sample");
      setNotice(reason);
    };
    if (!navigator.mediaDevices?.getUserMedia) {
      fail(window.isSecureContext ? "camera-unavailable" : "camera-insecure");
      return;
    }
    setPreparing(true);

    try {
      const media = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 960 } },
        audio: false,
      });
      if (session.current !== id) {
        media.getTracks().forEach((track) => track.stop());
        return;
      }
      stream.current = media;
      const element = document.createElement("video");
      element.muted = true;
      element.playsInline = true;
      element.srcObject = media;
      video.current = element;
      lastVideoTime.current = -1;
      await element.play();
    } catch (error) {
      const denied = error instanceof DOMException && error.name === "NotAllowedError";
      fail(denied ? "camera-denied" : "camera-unavailable");
      return;
    }

    try {
      const detector = await prepareVideoDetector();
      if (session.current !== id) return;
      detect.current = detector;
      setPreparing(false);
    } catch {
      fail("model-failed");
    }
  }, [beginSession]);

  const loadPhoto = useCallback(
    async (file: File) => {
      const id = beginSession("photo");
      setPreparing(true);
      const fail = (reason: ScanNotice) => {
        if (session.current !== id) return;
        setPreparing(false);
        setNotice(reason);
      };

      let image: HTMLCanvasElement;
      try {
        image = await readPhoto(file, PHOTO_MAX);
      } catch {
        fail("photo-unreadable");
        return;
      }
      if (session.current !== id) return;
      live.current = { image, width: image.width, height: image.height, landmarks: null };

      try {
        const landmarks = await detectInImage(image);
        if (session.current !== id) return;
        if (!landmarks) {
          fail("photo-no-face");
          return;
        }
        live.current = { image, width: image.width, height: image.height, landmarks };
        setMeasurements(measureFace(landmarks));
        setFaceFound(true);
        setPreparing(false);
      } catch {
        fail("model-failed");
      }
    },
    [beginSession],
  );

  const readFrame = useCallback(
    (now: number): FaceFrame | null => {
      if (mode === "sample") {
        const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        const target = still || phase === "scanning" ? 0 : 1;
        sway.current += (target - sway.current) * (target ? 0.03 : 0.14);
        return sampleFrame(now, sway.current);
      }
      if (phase !== "ready") return capture;
      if (mode === "photo") return live.current;

      const element = video.current;
      if (!element || element.readyState < 2 || element.currentTime === lastVideoTime.current) {
        return live.current;
      }
      lastVideoTime.current = element.currentTime;
      const ratio = Math.min(1, FRAME_MAX / Math.max(element.videoWidth, element.videoHeight));
      const width = Math.round(element.videoWidth * ratio);
      const height = Math.round(element.videoHeight * ratio);
      let image = live.current?.image;
      if (!image || image.width !== width || image.height !== height) {
        image = createCanvas(width, height);
      }
      // 거울 모드: 인식 전에 뒤집어 두면 이후 좌표를 다시 뒤집을 필요가 없다.
      const context = image.getContext("2d")!;
      context.setTransform(-1, 0, 0, 1, width, 0);
      context.drawImage(element, 0, 0, width, height);
      context.setTransform(1, 0, 0, 1, 0, 0);

      const landmarks = detect.current?.(image, now) ?? null;
      live.current = { image, width, height, landmarks };

      if (now - lastReport.current > 200) {
        lastReport.current = now;
        setFaceFound(landmarks !== null);
        setMeasurements(landmarks && measureFace(landmarks));
      }
      return live.current;
    },
    [mode, phase, capture],
  );

  const start = useCallback(async () => {
    if (phase !== "ready") return;
    const source = mode === "sample" ? sampleFrame(0, 0) : live.current;
    if (!source?.landmarks) return;

    const id = session.current;
    const frame: FaceFrame = {
      ...source,
      image: source.image && scaledCopy(source.image, source.width, source.height, Infinity),
    };
    const measured = measureFace(source.landmarks);
    stopCamera();
    setCapture(frame);
    setMeasurements(measured);
    setNotice(null);
    setStage(0);
    setStartedAt(performance.now());
    setPhase("scanning");

    const controller = new AbortController();
    request.current = controller;
    const animation = (async () => {
      for (let i = 1; i <= SCAN_STAGES.length; i++) {
        await wait(SCAN_DURATION_MS / SCAN_STAGES.length);
        if (session.current !== id) return;
        if (i < SCAN_STAGES.length) setStage(i);
      }
    })();
    const analysis = requestAnalysis(
      {
        mode,
        image:
          frame.image &&
          scaledCopy(frame.image, frame.width, frame.height, UPLOAD_MAX).toDataURL("image/jpeg", 0.88),
        measurements: { ...measured, pores: frame.image && measurePores(frame.image, source.landmarks) },
      },
      controller.signal,
    );

    try {
      const [analyzed] = await Promise.all([analysis, animation]);
      if (session.current !== id) return;
      setResult(analyzed);
      setPhase("done");
    } catch {
      if (session.current !== id) return;
      // 카메라는 이미 꺼졌으므로 다시 켜서 바로 재시도할 수 있게 한다.
      if (mode === "camera") await startCamera();
      else setPhase("ready");
      setNotice((current) => current ?? "analysis-failed");
    }
  }, [mode, phase, startCamera, stopCamera]);

  const reset = useCallback(() => {
    if (mode === "camera") void startCamera();
    else if (mode === "sample") startSample();
    else {
      // 같은 사진으로 다시 스캔할 수 있도록 사진은 유지한다.
      request.current?.abort();
      session.current++;
      setResult(null);
      setCapture(null);
      setPhase("ready");
    }
  }, [mode, startCamera, startSample]);

  // 매일 쓰는 사람은 이미 권한을 허용했으므로 앱을 켜자마자 카메라로 시작한다.
  useEffect(() => {
    let active = true;
    navigator.permissions
      ?.query({ name: "camera" as PermissionName })
      .then((status) => {
        if (active && status.state === "granted" && session.current === 0) void startCamera();
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [startCamera]);

  useEffect(
    () => () => {
      session.current++;
      request.current?.abort();
      stopCamera();
    },
    [stopCamera],
  );

  return {
    mode,
    phase,
    preparing,
    faceFound,
    measurements,
    stage,
    startedAt,
    notice,
    result,
    capture,
    readFrame,
    openCamera: startCamera,
    openSample: startSample,
    openPhoto: loadPhoto,
    start,
    reset,
  };
}
