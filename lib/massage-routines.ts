import { MIRROR_INDEX } from "./face-mesh";
import { scalpLine } from "./face-regions";
import type { MassageRoutineId, Point3 } from "@/types/beauty";

export interface MassageStep {
  title: string;
  guide: string;
  seconds: number;
  /** 손이나 괄사가 지나갈 랜드마크 경로(화면 왼쪽 기준). "scalp"는 두피 방향 */
  stroke: number[] | "scalp";
}

export interface MassageRoutine {
  id: MassageRoutineId;
  title: string;
  effect: string;
  /** 앱 안에서 재생할 유튜브 영상 */
  videos: { youtubeId: string; title: string }[];
  /** 관련 영상을 찾을 검색어 */
  searchQuery: string;
  steps: MassageStep[];
}

export const MASSAGE_ROUTINES: Record<MassageRoutineId, MassageRoutine> = {
  "cheek-lift-guasha": {
    id: "cheek-lift-guasha",
    title: "옆볼 리프팅 괄사",
    effect: "옆볼과 턱선의 뭉침을 풀고 붓기를 빼요",
    videos: [
      { youtubeId: "LDkoRPfx-1Y", title: "따라하기 좋은 자기 전 10분 괄사 얼굴 마사지법" },
      { youtubeId: "d4Ew9xr1374", title: "하루 5분 붓기 림프순환 괄사 마사지법" },
    ],
    searchQuery: "옆볼 리프팅 괄사 마사지",
    steps: [
      { title: "턱선 쓸어올리기", guide: "턱 끝에서 귀밑까지 괄사를 눕혀 천천히 밀어요.", seconds: 30, stroke: [148, 149, 150, 136, 172, 58, 132] },
      { title: "광대 아래 풀기", guide: "콧방울 옆에서 광대 아래를 지나 귀 앞까지 밀어요.", seconds: 30, stroke: [203, 206, 207, 187, 147, 177] },
      { title: "관자까지 끌어올리기", guide: "입꼬리에서 관자까지 사선으로 끌어올려요.", seconds: 30, stroke: [57, 216, 207, 187, 123, 116, 143, 156, 70] },
      { title: "두피 근막 연결", guide: "손끝을 헤어라인에 대고 정수리 쪽으로 밀어 올려요.", seconds: 30, stroke: "scalp" },
    ],
  },
  "nasolabial-release": {
    id: "nasolabial-release",
    title: "팔자 근막 이완",
    effect: "입 주변 긴장을 풀어 팔자 음영을 부드럽게 해요",
    videos: [
      { youtubeId: "ZYFbsqtHeRQ", title: "팔자주름 셀프 얼굴 마사지 순서" },
      { youtubeId: "88eHDmP4niI", title: "팔자주름 관리 마사지" },
    ],
    searchQuery: "팔자주름 근막 마사지",
    steps: [
      { title: "콧방울 옆 누르기", guide: "콧방울 옆을 검지로 지그시 누르며 내려와요.", seconds: 30, stroke: [129, 203, 206, 216] },
      { title: "입꼬리 올리기", guide: "입꼬리에서 광대 쪽으로 가볍게 올려요.", seconds: 30, stroke: [57, 216, 207, 187, 123] },
      { title: "광대 바깥으로 펴기", guide: "광대 안쪽에서 귀 앞쪽으로 넓게 펴요.", seconds: 30, stroke: [203, 36, 50, 123, 137, 177] },
    ],
  },
  "scalp-fascia-lift": {
    id: "scalp-fascia-lift",
    title: "두피 근막 리프팅",
    effect: "굳은 두피를 풀어 이마와 눈가를 가볍게 해요",
    videos: [],
    searchQuery: "두피 근막 마사지 리프팅",
    steps: [
      { title: "관자 원 그리기", guide: "관자놀이에서 헤어라인 쪽으로 작게 원을 그려요.", seconds: 40, stroke: [143, 156, 70, 71, 21] },
      { title: "이마 밀어 올리기", guide: "눈썹 위에서 헤어라인까지 손바닥으로 밀어요.", seconds: 40, stroke: [105, 104, 103] },
      { title: "정수리로 당기기", guide: "헤어라인에 손끝을 대고 정수리 쪽으로 당겨요.", seconds: 40, stroke: "scalp" },
    ],
  },
};

/** 한 단계의 이동 경로. 양손 동작이라 항상 좌우 두 벌 이상이다. */
export function strokePaths(landmarks: Point3[], step: MassageStep): Point3[][] {
  if (step.stroke === "scalp") {
    const levels = [0, 0.3, 0.6, 0.9].map((h) => scalpLine(landmarks, h));
    return [3, 5, 9, 11].map((i) => levels.map((line) => line[i]));
  }
  const path = step.stroke;
  return [path.map((i) => landmarks[i]), path.map((i) => landmarks[MIRROR_INDEX[i]])];
}
