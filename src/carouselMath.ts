export interface CardGeometry {
  t: number;
  x: number;
  d: number;
  w: number;
  xL: number;
  xR: number;
  qL: number;
  qR: number;
  hL: number;
  hR: number;
  cy: number;
  cardH: number;
  cardLeft: number;
  cardTop: number;
}

export interface CarouselPhysicsState {
  offset: number;
  flingVelocity: number;
}

export interface RecipeItem {
  id: string;
  title: string;
  image: string;
  ingredients: string[];
  steps: string[];
}

export const CARD_PITCH = 196;
export const AUTO_SCROLL_SPEED = 50; // u per second, right -> left
export const DECAY_BASE = 0.05; // 95% velocity decay per second
export const CLICK_DRAG_THRESHOLD_PX = 6;

export function computeSlotCount(recipeCount: number, minSlots = 10): number {
  if (recipeCount <= 0) return 0;
  return Math.max(1, Math.ceil(minSlots / recipeCount)) * recipeCount;
}

export function wrapOffset(slotIndex: number, scrollOffset: number, slotCount = 10): number {
  const span = slotCount * CARD_PITCH;
  const raw = (((slotIndex * CARD_PITCH - scrollOffset) % span) + span) % span;
  return raw > span / 2 ? raw - span : raw;
}

export function computeCardGeometry(t: number): CardGeometry {
  const ratio = t / 706;
  const x = 720 + t * (1 + 0.083 * ratio * ratio);
  const d = Math.abs(x - 720) / 706;
  const w = 170 + 48 * d * d;
  const xL = x - w / 2;
  const xR = x + w / 2;
  const qL = Math.abs(xL - 720) / 706;
  const qR = Math.abs(xR - 720) / 706;
  const hL = 280 + 92 * Math.pow(qL, 2.6);
  const hR = 280 + 92 * Math.pow(qR, 2.6);
  const cy = 687 - 12 * d * d;
  const cardH = Math.max(hL, hR);
  const cardLeft = xL;
  const cardTop = cy - cardH / 2;
  return { t, x, d, w, xL, xR, qL, qR, hL, hR, cy, cardH, cardLeft, cardTop };
}

export function buildRoundedQuadPath(
  widthPx: number,
  heightPx: number,
  hLPx: number,
  hRPx: number,
  radiusPx: number
): string {
  const topL = (heightPx - hLPx) / 2;
  const botL = (heightPx + hLPx) / 2;
  const topR = (heightPx - hRPx) / 2;
  const botR = (heightPx + hRPx) / 2;

  const pts = [
    { x: 0, y: topL },
    { x: widthPx, y: topR },
    { x: widthPx, y: botR },
    { x: 0, y: botL },
  ];

  const fmt = (n: number) => n.toFixed(2);
  const segments: string[] = [];

  for (let i = 0; i < 4; i++) {
    const prev = pts[(i + 3) % 4];
    const curr = pts[i];
    const next = pts[(i + 1) % 4];

    const v1x = prev.x - curr.x;
    const v1y = prev.y - curr.y;
    const len1 = Math.hypot(v1x, v1y);
    const u1x = v1x / len1;
    const u1y = v1y / len1;

    const v2x = next.x - curr.x;
    const v2y = next.y - curr.y;
    const len2 = Math.hypot(v2x, v2y);
    const u2x = v2x / len2;
    const u2y = v2y / len2;

    const dot = Math.max(-1, Math.min(1, u1x * u2x + u1y * u2y));
    const angle = Math.acos(dot);
    const tanHalf = Math.tan(angle / 2);
    const maxDist = Math.min(len1 * 0.45, len2 * 0.45);
    const dist = Math.min(radiusPx / tanHalf, maxDist);
    const actualR = dist * tanHalf;

    const ax = curr.x + u1x * dist;
    const ay = curr.y + u1y * dist;
    const bx = curr.x + u2x * dist;
    const by = curr.y + u2y * dist;

    if (i === 0) {
      segments.push(`M ${fmt(ax)} ${fmt(ay)}`);
    } else {
      segments.push(`L ${fmt(ax)} ${fmt(ay)}`);
    }
    segments.push(`A ${fmt(actualR)} ${fmt(actualR)} 0 0 1 ${fmt(bx)} ${fmt(by)}`);
  }

  segments.push('Z');
  return segments.join(' ');
}

export function stepCarouselPhysics(
  state: CarouselPhysicsState,
  dtSec: number,
  autoScrollEnabled: boolean
): CarouselPhysicsState {
  const clampedDt = Math.max(0, Math.min(0.1, dtSec));
  const autoSpeed = autoScrollEnabled ? AUTO_SCROLL_SPEED : 0;
  const nextFling = state.flingVelocity * Math.pow(DECAY_BASE, clampedDt);
  const avgFling = (state.flingVelocity + nextFling) * 0.5;
  const nextOffset = state.offset + (autoSpeed + avgFling) * clampedDt;
  return {
    offset: nextOffset,
    flingVelocity: Math.abs(nextFling) < 0.05 ? 0 : nextFling,
  };
}

export function normalizeSearchText(str: string): string {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .toLowerCase()
    .trim();
}

export function filterRecipesByTitle<T extends { title: string; ar?: { title: string } }>(
  recipes: T[],
  query: string
): T[] {
  const needle = normalizeSearchText(query);
  if (!needle) return [];
  return recipes.filter((r) => {
    const frMatch = normalizeSearchText(r.title).includes(needle);
    const arMatch = r.ar ? normalizeSearchText(r.ar.title).includes(needle) : false;
    return frMatch || arMatch;
  });
}

export function isTrueClick(totalMovedPx: number): boolean {
  return totalMovedPx < CLICK_DRAG_THRESHOLD_PX;
}

export function findRecipeById<T extends { id: string | number }>(
  recipes: T[],
  id: string | number
): T | undefined {
  const target = String(id);
  return recipes.find((r) => String(r.id) === target);
}

export function isArabicRecipe(
  recipe: { lang?: string } | undefined,
  uiLang: 'fr' | 'ar'
): boolean {
  return uiLang === 'ar' || recipe?.lang === 'ar';
}

export const SHEET_DISMISS_DISTANCE_PX = 105;
export const SHEET_DISMISS_VELOCITY_PX_S = 620;
export const SHEET_VELOCITY_MIN_DRAG_PX = 36;

export function computeSheetDragOffset(rawDy: number): number {
  if (rawDy <= 0) return 0;
  if (rawDy <= 180) return rawDy;
  return 180 + (rawDy - 180) * 0.45;
}

export function computeSheetDismissProgress(
  offsetPx: number,
  thresholdPx = SHEET_DISMISS_DISTANCE_PX
): number {
  if (thresholdPx <= 0 || offsetPx <= 0) return 0;
  return Math.min(1, offsetPx / thresholdPx);
}

export function shouldDismissSheet(
  offsetPx: number,
  velocityPxPerSec: number,
  thresholdPx = SHEET_DISMISS_DISTANCE_PX,
  velocityThreshold = SHEET_DISMISS_VELOCITY_PX_S
): boolean {
  return (
    offsetPx >= thresholdPx ||
    (offsetPx >= SHEET_VELOCITY_MIN_DRAG_PX && velocityPxPerSec >= velocityThreshold)
  );
}

