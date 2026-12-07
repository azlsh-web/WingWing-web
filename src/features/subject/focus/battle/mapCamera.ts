/**
 * 탑뷰 탐험 맵 전용 카메라 줌(시점 거리) 계산 유틸리티.
 * - 브라우저 페이지 확대 대신 맵 월드 카메라 배율만 부드럽게 조절한다.
 * - 화면 크기와 월드 크기에 맞춰 지나친 축소(가독성 붕괴·여백 노출)와 과도한 확대를 막는다.
 */

export const MAP_MOBILE_BREAKPOINT = 760;

/** PC·모바일별 기본 시점과 축소/확대 안전 범위 */
export const MAP_ZOOM_DESKTOP = {
  min: 0.55,
  default: 0.92,
  max: 1.4,
} as const;

export const MAP_ZOOM_MOBILE = {
  min: 0.45,
  default: 0.72,
  max: 1.2,
} as const;

/** 버튼·키보드 1회 조작 시 시점 확대/축소 배율 */
export const MAP_ZOOM_STEP_FACTOR = 1.15;

export interface MapZoomBounds {
  min: number;
  default: number;
  max: number;
}

export interface CameraPos {
  x: number;
  y: number;
}

function roundScale(v: number): number {
  return Math.round(v * 1000) / 1000;
}

function ceilScale(v: number): number {
  return Math.ceil(v * 1000) / 1000;
}

/** 뷰포트와 월드 크기를 기준으로 축소·기본·확대 시점 범위를 계산한다 */
export function computeMapZoomBounds(
  viewWidth: number,
  viewHeight: number,
  worldWidth: number,
  worldHeight: number,
): MapZoomBounds {
  const safeViewW = Math.max(320, viewWidth);
  const safeViewH = Math.max(240, viewHeight);
  const safeWorldW = Math.max(1, worldWidth);
  const safeWorldH = Math.max(1, worldHeight);
  const preset = safeViewW < MAP_MOBILE_BREAKPOINT ? MAP_ZOOM_MOBILE : MAP_ZOOM_DESKTOP;

  // 맵 바깥 빈 배경이 드러나지 않는 최소 덮개 배율과 읽기 가능한 최소 시점 중 큰 값을 올림해 채택한다
  const minCover = Math.max(safeViewW / safeWorldW, safeViewH / safeWorldH);
  const min = ceilScale(Math.max(preset.min, minCover));
  const def = roundScale(Math.max(preset.default, min));
  const max = roundScale(Math.max(preset.max, def));
  return { min, default: def, max };
}

export function clampMapZoom(scale: number, bounds: MapZoomBounds): number {
  if (!Number.isFinite(scale)) return bounds.default;
  return roundScale(Math.max(bounds.min, Math.min(bounds.max, scale)));
}

/** 월드 영역 밖 빈 공간이 보이지 않도록 카메라 오프셋을 제한한다 */
export function clampMapCamera(
  cx: number,
  cy: number,
  scale: number,
  viewWidth: number,
  viewHeight: number,
  worldWidth: number,
  worldHeight: number,
): CameraPos {
  const scaledW = worldWidth * scale;
  const scaledH = worldHeight * scale;
  const x = scaledW <= viewWidth ? (viewWidth - scaledW) / 2 : Math.max(viewWidth - scaledW, Math.min(0, cx));
  const y = scaledH <= viewHeight ? (viewHeight - scaledH) / 2 : Math.max(viewHeight - scaledH, Math.min(0, cy));
  return { x, y };
}

/**
 * 기준 화면 좌표(anchorX, anchorY) 아래의 월드 지점이 확대·축소 후에도
 * 목표 화면 좌표(targetAnchorX, targetAnchorY)에 그대로 유지되도록 카메라 위치를 계산한다.
 */
export function zoomCameraAroundPoint(params: {
  camX: number;
  camY: number;
  prevScale: number;
  nextScale: number;
  anchorX: number;
  anchorY: number;
  targetAnchorX?: number;
  targetAnchorY?: number;
  viewWidth: number;
  viewHeight: number;
  worldWidth: number;
  worldHeight: number;
}): CameraPos {
  const {
    camX,
    camY,
    prevScale,
    nextScale,
    anchorX,
    anchorY,
    targetAnchorX = anchorX,
    targetAnchorY = anchorY,
    viewWidth,
    viewHeight,
    worldWidth,
    worldHeight,
  } = params;
  const safePrev = prevScale > 0 ? prevScale : 1;
  const worldX = (anchorX - camX) / safePrev;
  const worldY = (anchorY - camY) / safePrev;
  return clampMapCamera(
    targetAnchorX - worldX * nextScale,
    targetAnchorY - worldY * nextScale,
    nextScale,
    viewWidth,
    viewHeight,
    worldWidth,
    worldHeight,
  );
}

/**
 * 마우스 휠·트랙패드 핀치의 deltaY를 연속적인 배율 계수로 변환한다.
 * - 트랙패드 핀치(ctrlKey + 작은 deltaY)는 프레임마다 부드럽게 반응하고
 * - 일반 마우스 휠 1칸(±100~120)은 한 번에 약 12~13%씩 안정적으로 변한다.
 */
export function wheelDeltaToZoomFactor(deltaY: number, deltaMode: number, isPinchGesture: boolean): number {
  if (!Number.isFinite(deltaY) || Math.abs(deltaY) < 0.01) return 1;
  const pxDelta =
    deltaMode === 1
      ? deltaY * 24
      : deltaMode === 2
        ? deltaY * 240
        : deltaY;
  const clamped = Math.max(-80, Math.min(80, pxDelta));
  // 트랙패드 핀치(작은 연속 델타)는 손가락 간격에 민감하게, 휠 1칸은 일정 폭으로 반응시킨다
  const sensitivity = isPinchGesture && Math.abs(pxDelta) < 40 ? 0.006 : 0.0015;
  return Math.exp(-clamped * sensitivity);
}

/** 기본 시점 대비 백분율(예: 100%) 표시용 정수 계산 */
export function relativeZoomPercent(scale: number, bounds: MapZoomBounds): number {
  if (bounds.default <= 0) return 100;
  return Math.round((scale / bounds.default) * 100);
}
