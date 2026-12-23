import { liftAnchors, scalpLine, skinRegions, volumeRegions } from "@/lib/face-regions";
import type { FacialAnalysisResult, Point3, SkinArea, SkinMetric } from "@/types/beauty";
import { CANVAS } from "./theme";

type Ctx = CanvasRenderingContext2D;

const METRIC_COLOR: Record<SkinMetric, string> = {
  수분: "#00E5FF",
  각질: "#DCEBFF",
  "붉은 기": "#FF6B8B",
  유분: "#FFD84D",
  모공: "#8FB4FF",
  입술: "#FF8FB8",
  흉터: "#C79BFF",
};
/** 넓게 번지는 증상은 점선 상자 대신 색 번짐으로 표시한다. */
const DIFFUSE: SkinMetric[] = ["붉은 기", "유분"];
/** 선택한 항목이 없으면 이 점수보다 낮은 항목 중 낮은 순으로 보여 준다. */
const SHOW_BELOW = 80;
const SHOW_COUNT = 3;

interface Label {
  text: string;
  color: string;
  anchor: Point3;
}

/** 분석 결과의 문제 부위를 얼굴 위에 표시한다. appear는 0→1 등장 진행도. */
export function drawMarkers(
  ctx: Ctx,
  points: Point3[],
  result: FacialAnalysisResult,
  focus: SkinMetric | null,
  now: number,
  appear: number,
  width: number,
) {
  const faceWidth = Math.abs(points[454].x - points[234].x) || 1;
  const volumeLossAreas = focus ? [] : result.contourDiagnosis.volumeLossAreas;
  const scalpTightnessAlert = !focus && result.contourDiagnosis.scalpTightnessAlert;
  const metrics = focus
    ? result.skinScores.filter((item) => item.metric === focus)
    : result.skinScores
        .filter((item) => item.score < SHOW_BELOW && item.areas.length > 0)
        .sort((a, b) => a.score - b.score)
        .slice(0, SHOW_COUNT);
  const left: Label[] = [];
  const right: Label[] = [];

  ctx.save();
  ctx.globalAlpha = appear;

  for (const area of volumeLossAreas) {
    const regions = volumeRegions(points, area);
    const anchors = liftAnchors(points);
    regions.forEach((region) => drawHeat(ctx, region.center, faceWidth * 0.15, now));
    regions.forEach((region, side) => drawLiftArrow(ctx, region.center, anchors[side], faceWidth, now));
    left.push({ text: `${area} 꺼짐`, color: CANVAS.orange, anchor: regions[0].center });
  }

  const names = new Map<SkinArea, SkinMetric[]>();
  for (const { metric, areas } of metrics) {
    for (const area of areas) {
      names.set(area, [...(names.get(area) ?? []), metric]);
      for (const region of skinRegions(points, area)) {
        const w = Math.max(region.halfWidth * 1.15, faceWidth * 0.055);
        const h = Math.max(region.halfHeight * 1.15, faceWidth * 0.055);
        if (DIFFUSE.includes(metric)) drawGlow(ctx, region.center, Math.max(w, h) * 1.5, METRIC_COLOR[metric]);
        else drawTarget(ctx, region.center, w, h, now, METRIC_COLOR[metric]);
      }
    }
  }
  for (const [area, labels] of names) {
    const regions = skinRegions(points, area);
    right.push({
      text: `${area} ${labels.join("·")}`.replace("입술 입술", "입술"),
      color: METRIC_COLOR[labels[0]],
      anchor: regions[regions.length - 1].center,
    });
  }

  if (scalpTightnessAlert) {
    const line = scalpLine(points, 0.16);
    drawScalp(ctx, line, faceWidth, now);
    left.push({ text: "두피 긴장", color: CANVAS.orange, anchor: line[3] });
  }

  drawLabels(ctx, left, "left", width, faceWidth);
  drawLabels(ctx, right, "right", width, faceWidth);
  ctx.restore();
}

function drawHeat(ctx: Ctx, center: Point3, radius: number, now: number) {
  const r = radius * (1 + Math.sin(now / 500) * 0.05);
  const heat = ctx.createRadialGradient(center.x, center.y, 0, center.x, center.y, r);
  heat.addColorStop(0, "rgba(255,52,52,0.78)");
  heat.addColorStop(0.45, "rgba(255,112,48,0.5)");
  heat.addColorStop(0.78, "rgba(255,170,60,0.18)");
  heat.addColorStop(1, "rgba(255,170,60,0)");
  ctx.fillStyle = heat;
  ctx.beginPath();
  ctx.arc(center.x, center.y, r, 0, Math.PI * 2);
  ctx.fill();
}

/** 꺼진 부위에서 관자 쪽으로 흐르는 화살촉 세 개 */
function drawLiftArrow(ctx: Ctx, from: Point3, anchor: Point3, faceWidth: number, now: number) {
  const angle = Math.atan2(anchor.y - from.y, anchor.x - from.x);
  const length = faceWidth * 0.3;
  const size = faceWidth * 0.034;
  ctx.save();
  ctx.translate(from.x, from.y);
  ctx.rotate(angle);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.strokeStyle = "#FFE3CC";
  const alpha = ctx.globalAlpha;
  for (let i = 0; i < 3; i++) {
    const t = (i / 3 + now / 1500) % 1;
    const x = length * (0.15 + t * 0.85);
    ctx.globalAlpha = alpha * Math.sin(t * Math.PI);
    ctx.lineWidth = Math.max(2, faceWidth * 0.012);
    ctx.beginPath();
    ctx.moveTo(x - size, -size);
    ctx.lineTo(x, 0);
    ctx.lineTo(x - size, size);
    ctx.stroke();
  }
  ctx.restore();
}

function drawGlow(ctx: Ctx, center: Point3, radius: number, color: string) {
  const glow = ctx.createRadialGradient(center.x, center.y, 0, center.x, center.y, radius);
  glow.addColorStop(0, `${color}A6`);
  glow.addColorStop(0.55, `${color}4D`);
  glow.addColorStop(1, `${color}00`);
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(center.x, center.y, radius, 0, Math.PI * 2);
  ctx.fill();
}

function drawTarget(ctx: Ctx, center: Point3, w: number, h: number, now: number, color: string) {
  const corner = Math.min(w, h) * 0.45;
  ctx.save();
  ctx.translate(center.x, center.y);
  ctx.strokeStyle = color;
  ctx.fillStyle = `${color}17`;
  ctx.fillRect(-w, -h, w * 2, h * 2);
  ctx.lineWidth = 1.2;
  ctx.setLineDash([4, 4]);
  ctx.lineDashOffset = -now / 60;
  ctx.strokeRect(-w, -h, w * 2, h * 2);
  ctx.setLineDash([]);
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    ctx.moveTo(sx * w, sy * (h - corner));
    ctx.lineTo(sx * w, sy * h);
    ctx.lineTo(sx * (w - corner), sy * h);
  }
  ctx.stroke();
  ctx.restore();
}

function drawScalp(ctx: Ctx, line: Point3[], faceWidth: number, now: number) {
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  const path = () => {
    ctx.beginPath();
    line.slice(2, -2).forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
  };
  const alpha = ctx.globalAlpha;
  ctx.strokeStyle = CANVAS.orange;
  ctx.globalAlpha = alpha * (0.2 + 0.08 * Math.sin(now / 500));
  ctx.lineWidth = faceWidth * 0.07;
  path();
  ctx.stroke();
  ctx.globalAlpha = alpha;
  ctx.lineWidth = 1.8;
  ctx.setLineDash([2, 7]);
  path();
  ctx.stroke();
  ctx.restore();
}

/** 라벨을 화면 양옆에 세로로 정렬하고 겹치지 않게 밀어낸다. */
function drawLabels(ctx: Ctx, labels: Label[], side: "left" | "right", width: number, faceWidth: number) {
  const fontSize = Math.max(12, Math.min(15, faceWidth * 0.06));
  const height = fontSize + 12;
  const gap = height + 6;
  const margin = 12;
  labels.sort((a, b) => a.anchor.y - b.anchor.y);
  const ys = labels.map((label) => label.anchor.y);
  for (let i = 1; i < ys.length; i++) ys[i] = Math.max(ys[i], ys[i - 1] + gap);
  // 밀려난 만큼 전체를 다시 가운데로 되돌린다.
  const drift = labels.reduce((sum, label, i) => sum + ys[i] - label.anchor.y, 0) / (labels.length || 1);

  ctx.font = `600 ${fontSize}px ${CANVAS.font}`;
  ctx.textBaseline = "middle";
  labels.forEach((label, i) => {
    const y = ys[i] - drift;
    const w = ctx.measureText(label.text).width + 18;
    const x = side === "left" ? margin : width - margin - w;
    const edge = side === "left" ? x + w : x;

    ctx.strokeStyle = label.color;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(edge, y);
    ctx.lineTo(label.anchor.x, label.anchor.y);
    ctx.stroke();
    ctx.fillStyle = label.color;
    ctx.beginPath();
    ctx.arc(label.anchor.x, label.anchor.y, 2.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "rgba(5,10,21,0.86)";
    ctx.beginPath();
    ctx.roundRect(x, y - height / 2, w, height, 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = CANVAS.text;
    ctx.fillText(label.text, x + 9, y + 0.5);
  });
}
