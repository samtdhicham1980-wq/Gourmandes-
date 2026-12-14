import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AUTO_SCROLL_SPEED,
  CARD_PITCH,
  buildRoundedQuadPath,
  computeCardGeometry,
  computeSheetDismissProgress,
  computeSheetDragOffset,
  computeSlotCount,
  filterRecipesByTitle,
  findRecipeById,
  isArabicRecipe,
  isTrueClick,
  shouldDismissSheet,
  stepCarouselPhysics,
  wrapOffset,
} from './carouselMath';

test('center card geometry is upright ~170x280 centered at (720, 687)', () => {
  const g = computeCardGeometry(0);
  assert.equal(g.x, 720);
  assert.equal(g.w, 170);
  assert.equal(g.cy, 687);
  assert.ok(Math.abs(g.hL - g.hR) < 1e-9);
  assert.ok(g.hL >= 280 && g.hL < 281);
});

test('edge cards grow taller on outer edge and arch upward', () => {
  const rightEdge = computeCardGeometry(588);
  assert.ok(rightEdge.x > 1300);
  assert.ok(rightEdge.hR > rightEdge.hL);
  assert.ok(rightEdge.hR > 365 && rightEdge.hR < 385);
  assert.ok(rightEdge.cy < 687);
});

test('computeSlotCount ensures seamless periodic track for any recipe count', () => {
  assert.equal(computeSlotCount(6), 12);
  assert.equal(computeSlotCount(10), 10);
  assert.equal(computeSlotCount(14), 14);
  assert.equal(computeSlotCount(3), 12);
});

test('wrapOffset seamlessly loops 12 slots (6 recipes x 2) across [-1176, 1176]', () => {
  const slotCount = computeSlotCount(6);
  const span = slotCount * CARD_PITCH;
  for (let i = 0; i < slotCount; i++) {
    const t0 = wrapOffset(i, 0, slotCount);
    const tLoop = wrapOffset(i, span, slotCount);
    assert.ok(Math.abs(t0 - tLoop) < 1e-9);
    assert.ok(t0 >= -span / 2 && t0 <= span / 2);
  }
});

test('buildRoundedQuadPath produces a valid closed SVG path with 4 arcs', () => {
  const g = computeCardGeometry(588);
  const path = buildRoundedQuadPath(g.w, g.cardH, g.hL, g.hR, 15);
  assert.ok(path.startsWith('M '));
  assert.ok(path.endsWith(' Z'));
  assert.equal((path.match(/\bA /g) || []).length, 4);
  assert.ok(!path.includes('NaN'));
});

test('stepCarouselPhysics decays fling velocity by ~95% per second and continues auto-scroll', () => {
  let state = { offset: 0, flingVelocity: 1000 };
  for (let step = 0; step < 60; step++) {
    state = stepCarouselPhysics(state, 1 / 60, true);
  }
  assert.ok(Math.abs(state.flingVelocity - 50) < 0.5);
  assert.ok(state.offset > AUTO_SCROLL_SPEED);
});

test('filterRecipesByTitle matches French accents and Arabic letter variants', () => {
  const sample = [
    {
      id: '1',
      title: 'Tajine de Poulet au Citron Confit & Olives',
      ar: { title: 'طاجين الدجاج بالليمون المصير والزيتون' },
    },
    {
      id: '2',
      title: "Brioche Feuilletée à la Fleur d'Oranger",
      ar: { title: 'بريوش مورق بماء الزهر' },
    },
    {
      id: '3',
      title: 'Salade Tiède de Carottes Rôties, Labneh & Herbes',
      ar: { title: 'سلطة دافئة بالجزر المشوي واللبنة والأعشاب' },
    },
  ];
  assert.equal(filterRecipesByTitle(sample, '').length, 0);
  assert.equal(filterRecipesByTitle(sample, 'feuilletee').length, 1);
  assert.equal(filterRecipesByTitle(sample, 'ROTIES')[0].id, '3');
  assert.equal(filterRecipesByTitle(sample, 'citron')[0].id, '1');
  assert.equal(filterRecipesByTitle(sample, 'طاجين')[0].id, '1');
  assert.equal(filterRecipesByTitle(sample, 'الاعشاب')[0].id, '3');
  assert.equal(filterRecipesByTitle(sample, 'سلطه')[0].id, '3');
  assert.equal(filterRecipesByTitle(sample, 'بيتزا').length, 0);
});

test('isTrueClick strictly enforces movement < 6px threshold', () => {
  assert.equal(isTrueClick(0), true);
  assert.equal(isTrueClick(5.9), true);
  assert.equal(isTrueClick(6), false);
  assert.equal(isTrueClick(24), false);
});

test('findRecipeById matches both numeric and string recipe IDs', () => {
  const recipes = [
    { id: 36, lang: 'ar', title: 'كنافة بالجبن' },
    { id: 'tajine-poulet', title: 'Tajine' },
  ];
  assert.equal(findRecipeById(recipes, '36')?.title, 'كنافة بالجبن');
  assert.equal(findRecipeById(recipes, 36)?.title, 'كنافة بالجبن');
  assert.equal(findRecipeById(recipes, 'tajine-poulet')?.title, 'Tajine');
});

test('isArabicRecipe activates RTL for lang="ar" recipes even when UI is French', () => {
  assert.equal(isArabicRecipe({ lang: 'ar' }, 'fr'), true);
  assert.equal(isArabicRecipe({ lang: 'fr' }, 'fr'), false);
  assert.equal(isArabicRecipe({}, 'fr'), false);
  assert.equal(isArabicRecipe({}, 'ar'), true);
});

test('computeSheetDragOffset clamps negative pulls and applies rubber-band damping past 180px', () => {
  assert.equal(computeSheetDragOffset(-30), 0);
  assert.equal(computeSheetDragOffset(0), 0);
  assert.equal(computeSheetDragOffset(90), 90);
  assert.equal(computeSheetDragOffset(180), 180);
  assert.ok(computeSheetDragOffset(280) > 180 && computeSheetDragOffset(280) < 280);
});

test('shouldDismissSheet triggers on sufficient pull distance or fast downward flick', () => {
  assert.equal(computeSheetDismissProgress(0), 0);
  assert.equal(computeSheetDismissProgress(105), 1);
  assert.equal(computeSheetDismissProgress(200), 1);
  assert.equal(shouldDismissSheet(110, 50), true);
  assert.equal(shouldDismissSheet(50, 750), true);
  assert.equal(shouldDismissSheet(20, 900), false);
  assert.equal(shouldDismissSheet(60, 120), false);
});

