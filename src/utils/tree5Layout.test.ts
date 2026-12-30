import assert from 'node:assert/strict';
import test from 'node:test';
import type { Marriage, Member } from '../types/genealogy';
import { buildTree5 } from './genealogy';
import { computeTree5Layout } from './tree5Layout';

function makeMember(
  id: string,
  fullName: string,
  gender: 'male' | 'female',
  generation: number,
  extra: Partial<Member> = {}
): Member {
  return {
    id,
    fullName,
    gender,
    generation,
    branch: 'Đinh Xuân',
    isLiving: true,
    visibility: 'public',
    spouseIds: [],
    ...extra,
  };
}

function buildFull5GenFixture(): { members: Member[]; marriages: Marriage[] } {
  const members: Member[] = [
    // Tier -2 Paternal GP
    makeMember('PGF', 'Đinh Xuân Nội Ông', 'male', 12, { birthYear: 1925, isLiving: false }),
    makeMember('PGM', 'Nguyễn Thị Nội Bà', 'female', 12, { birthYear: 1928, isLiving: false }),
    // Tier -2 Maternal GP
    makeMember('MGF', 'Trần Văn Ngoại Ông', 'male', 12, { birthYear: 1926, isLiving: false }),
    makeMember('MGM', 'Lê Thị Ngoại Bà', 'female', 12, { birthYear: 1930, isLiving: false }),
    // Tier -1 Father, Mother + Paternal & Maternal Aunts/Uncles
    makeMember('UNCLE_P', 'Đinh Xuân Bác', 'male', 13, {
      fatherId: 'PGF',
      motherId: 'PGM',
      birthYear: 1952,
      birthOrder: 1,
    }),
    makeMember('DAD', 'Đinh Xuân Cha', 'male', 13, {
      fatherId: 'PGF',
      motherId: 'PGM',
      birthYear: 1956,
      birthOrder: 2,
      province: 'P. Vũng Tàu, TP. Hồ Chí Minh',
    }),
    makeMember('MOM', 'Trần Thị Mẹ', 'female', 13, {
      fatherId: 'MGF',
      motherId: 'MGM',
      birthYear: 1959,
      birthOrder: 1,
    }),
    makeMember('UNCLE_M', 'Trần Văn Cậu', 'male', 13, {
      fatherId: 'MGF',
      motherId: 'MGM',
      birthYear: 1962,
      birthOrder: 2,
    }),
    // Tier 0 Focus + Spouse + Older & Younger Siblings
    makeMember('BRO_OLD', 'Đinh Xuân Anh', 'male', 14, {
      fatherId: 'DAD',
      motherId: 'MOM',
      birthYear: 1982,
      birthOrder: 1,
    }),
    makeMember('FOCUS', 'Đinh Xuân Trung Tâm', 'male', 14, {
      fatherId: 'DAD',
      motherId: 'MOM',
      birthYear: 1986,
      birthOrder: 2,
      occupation: 'CAND',
      province: 'Xã Long Điền, TP. Hồ Chí Minh',
    }),
    makeMember('WIFE', 'Phạm Thị Vợ', 'female', 14, {
      birthYear: 1988,
    }),
    makeMember('SIS_YOUNG', 'Đinh Thị Em', 'female', 14, {
      fatherId: 'DAD',
      motherId: 'MOM',
      birthYear: 1990,
      birthOrder: 3,
    }),
    // Tier +1 Children + Con dâu / Con rể
    makeMember('CHILD1', 'Đinh Xuân Con Cả', 'male', 15, {
      fatherId: 'FOCUS',
      motherId: 'WIFE',
      birthYear: 2010,
      birthOrder: 1,
    }),
    makeMember('CHILD1_SP', 'Hoàng Thị Dâu', 'female', 15, { birthYear: 2011 }),
    makeMember('CHILD2', 'Đinh Thị Con Thứ', 'female', 15, {
      fatherId: 'FOCUS',
      motherId: 'WIFE',
      birthYear: 2013,
      birthOrder: 2,
    }),
    makeMember('CHILD2_SP', 'Võ Văn Rể', 'male', 15, { birthYear: 2012 }),
    // Tier +2 Grandchildren under both children
    makeMember('GC1', 'Đinh Xuân Cháu 1', 'male', 16, {
      fatherId: 'CHILD1',
      motherId: 'CHILD1_SP',
      birthYear: 2035,
    }),
    makeMember('GC2', 'Đinh Thị Cháu 2', 'female', 16, {
      fatherId: 'CHILD1',
      motherId: 'CHILD1_SP',
      birthYear: 2037,
    }),
    makeMember('GC3', 'Võ Xuân Cháu Ngoại', 'male', 16, {
      fatherId: 'CHILD2_SP',
      motherId: 'CHILD2',
      birthYear: 2038,
    }),
  ];

  const marriages: Marriage[] = [
    { id: 'M1', husbandId: 'PGF', wifeId: 'PGM', order: 1, status: 'married', visibility: 'public' },
    { id: 'M2', husbandId: 'MGF', wifeId: 'MGM', order: 1, status: 'married', visibility: 'public' },
    { id: 'M3', husbandId: 'DAD', wifeId: 'MOM', order: 1, status: 'married', visibility: 'public' },
    { id: 'M4', husbandId: 'FOCUS', wifeId: 'WIFE', order: 1, status: 'married', visibility: 'public' },
    { id: 'M5', husbandId: 'CHILD1', wifeId: 'CHILD1_SP', order: 1, status: 'married', visibility: 'public' },
    { id: 'M6', husbandId: 'CHILD2_SP', wifeId: 'CHILD2', order: 1, status: 'married', visibility: 'public' },
  ];

  return { members, marriages };
}

function assertNoOverlaps(boxes: Array<{ id: string; x: number; y: number; w: number; h: number }>) {
  for (let i = 0; i < boxes.length; i += 1) {
    for (let j = i + 1; j < boxes.length; j += 1) {
      const a = boxes[i];
      const b = boxes[j];
      const overlapX = a.x < b.x + b.w - 0.5 && a.x + a.w > b.x + 0.5;
      const overlapY = a.y < b.y + b.h - 0.5 && a.y + a.h > b.y + 0.5;
      assert.equal(
        overlapX && overlapY,
        false,
        `Box ${a.id} overlaps box ${b.id}`
      );
    }
  }
}

test('Tree5: buildTree5 separates paternalAuntsUncles and maternalAuntsUncles cleanly', () => {
  const { members, marriages } = buildFull5GenFixture();
  const model = buildTree5('FOCUS', members, marriages);
  assert.ok(model, 'Expected non-null Tree5Model');
  assert.deepEqual(
    model.paternalAuntsUncles.map((m) => m.id),
    ['UNCLE_P']
  );
  assert.deepEqual(
    model.maternalAuntsUncles.map((m) => m.id),
    ['UNCLE_M']
  );
});

test('Tree5 layout: zero side tier labels, distinct Icon tròn vs Thẻ đầy đủ, separated Cha–Mẹ, lightweight secondary spouses', () => {
  const { members, marriages } = buildFull5GenFixture();
  const model = buildTree5('FOCUS', members, marriages)!;

  const fullLayout = computeTree5Layout(model, {
    compact: false,
    showSpouses: true,
    showMaternalSide: true,
    showSiblings: true,
    showPaternalAuntsUncles: true,
    showMaternalAuntsUncles: true,
  });
  const circleLayout = computeTree5Layout(model, {
    compact: true,
    showSpouses: true,
    showMaternalSide: true,
    showSiblings: true,
    showPaternalAuntsUncles: true,
    showMaternalAuntsUncles: true,
  });

  // 1. No side tier labels
  assert.equal(fullLayout.tiers.length, 0);
  assert.equal(circleLayout.tiers.length, 0);

  // 2. Circle mode (Icon tròn) is dramatically narrower (~40%+) than Full mode (Thẻ đầy đủ)
  assert.ok(
    circleLayout.bounds.width < fullLayout.bounds.width * 0.72,
    `Expected Icon tròn width (${circleLayout.bounds.width}) to be substantially narrower than Full width (${fullLayout.bounds.width})`
  );

  // 3. Only Focus couple has ceremonial outer frame; Parents & Grandparents & Children are lightweight
  const framedUnits = fullLayout.units.filter((u) => u.showCeremonialFrame);
  assert.equal(framedUnits.length, 1);
  assert.equal(framedUnits[0].kind, 'focus');

  // 4. Parents Cha & Mẹ are clearly separated with a wide parents_split bridge (>= 50px)
  const parentsUnit = fullLayout.units.find((u) => u.kind === 'parents')!;
  assert.equal(parentsUnit.bridges.length, 1);
  assert.equal(parentsUnit.bridges[0].style, 'parents_split');
  assert.ok(
    parentsUnit.bridges[0].x2 - parentsUnit.bridges[0].x1 >= 50,
    'Parents should have clear separation bridge between Cha and Mẹ'
  );

  // 5. Full mode stacks Con Dâu / Con Rể cleanly below Child card; Icon tròn uses companion circle
  const childFull = fullLayout.units.find((u) => u.id === 'child-CHILD1')!;
  assert.equal(childFull.stackedSpouses, true);
  assert.equal(childFull.spouses[0].isStackedSpouse, true);
  assert.equal(childFull.w, childFull.primary.w);

  const childCircle = circleLayout.units.find((u) => u.id === 'child-CHILD1')!;
  assert.equal(childCircle.stackedSpouses, false);
  assert.equal(childCircle.spouses[0].isSecondaryCircle, true);

  // 6. Child with 2+ grandchildren uses vertical indented branch stack (eliminating horizontal dead air!)
  const gc1Full = fullLayout.units.find((u) => u.id === 'gc-GC1')!;
  const gc2Full = fullLayout.units.find((u) => u.id === 'gc-GC2')!;
  assert.equal(gc1Full.primary.isStackedGrandchild, true);
  assert.equal(gc2Full.primary.isStackedGrandchild, true);
  assert.equal(gc1Full.x, gc2Full.x);
  assert.ok(gc2Full.y > gc1Full.y + gc1Full.h);

  // 7. Zero pairwise AABB overlaps across ALL units AND ALL interactive chips
  assertNoOverlaps([...fullLayout.units, ...fullLayout.chips]);
  assertNoOverlaps([...circleLayout.units, ...circleLayout.chips]);
});

test('Tree5 layout: Choice 1A Bên ngoại toggle hides Ông Bà Ngoại & Cậu/Dì while keeping thẻ Mẹ', () => {
  const { members, marriages } = buildFull5GenFixture();
  const model = buildTree5('FOCUS', members, marriages)!;

  const layoutNoMaternal = computeTree5Layout(model, {
    compact: false,
    showSpouses: true,
    showMaternalSide: false,
    showSiblings: true,
    showPaternalAuntsUncles: false,
    showMaternalAuntsUncles: true, // even if true, maternal side OFF suppresses it
  });

  // Mother stays visible next to Father
  assert.ok(layoutNoMaternal.memberToSlot['MOM'], 'Mother card must remain visible');
  // Maternal grandparents & maternal aunts/uncles hidden
  assert.equal(layoutNoMaternal.memberToSlot['MGF'], undefined);
  assert.equal(layoutNoMaternal.memberToSlot['MGM'], undefined);
  assert.equal(layoutNoMaternal.memberToSlot['UNCLE_M'], undefined);
  assert.equal(
    layoutNoMaternal.chips.find((c) => c.kind === 'maternal_au'),
    undefined
  );
  // Paternal grandparents & paternal AU chip stay intact
  assert.ok(layoutNoMaternal.memberToSlot['PGF']);
  assert.ok(layoutNoMaternal.chips.find((c) => c.kind === 'paternal_au'));
  assertNoOverlaps([...layoutNoMaternal.units, ...layoutNoMaternal.chips]);
});

test('Tree5 layout: per-child grandchild collapse & interactive +N chips carry exact counts with zero overlap', () => {
  const { members, marriages } = buildFull5GenFixture();
  const model = buildTree5('FOCUS', members, marriages)!;

  const layout = computeTree5Layout(model, {
    compact: true,
    showSpouses: true,
    showMaternalSide: true,
    showSiblings: false,
    showPaternalAuntsUncles: false,
    showMaternalAuntsUncles: false,
    collapsedChildIds: { CHILD1: true }, // Collapse CHILD1 (2 grandchildren), keep CHILD2 (1 grandchild) open!
  });

  // Siblings collapsed into +2 ACE chip
  const sibChip = layout.chips.find((c) => c.kind === 'siblings');
  assert.ok(sibChip);
  assert.equal(sibChip.expanded, false);
  assert.equal(sibChip.count, 2);
  assert.equal(sibChip.label, '+2 ACE');

  // Paternal & Maternal AU collapsed into +1 chips
  const pauChip = layout.chips.find((c) => c.kind === 'paternal_au');
  const mauChip = layout.chips.find((c) => c.kind === 'maternal_au');
  assert.equal(pauChip?.label, '+1 Cô/Bác');
  assert.equal(mauChip?.label, '+1 Cậu/Dì');

  // CHILD1 grandchildren hidden with +2 cháu chip; CHILD2 grandchild visible with − chip
  assert.equal(layout.memberToSlot['GC1'], undefined);
  assert.equal(layout.memberToSlot['GC2'], undefined);
  assert.ok(layout.memberToSlot['GC3']);

  const child1Chip = layout.chips.find((c) => c.childMemberId === 'CHILD1');
  const child2Chip = layout.chips.find((c) => c.childMemberId === 'CHILD2');
  assert.equal(child1Chip?.expanded, false);
  assert.equal(child1Chip?.label, '+2 cháu');
  assert.equal(child2Chip?.expanded, true);
  assert.equal(child2Chip?.label, '−');

  assertNoOverlaps([...layout.units, ...layout.chips]);
});

test('Tree5 layout: computes continuous selection lineage paths back to Focus for every relative tier', () => {
  const { members, marriages } = buildFull5GenFixture();
  const model = buildTree5('FOCUS', members, marriages)!;

  const layout = computeTree5Layout(model, {
    compact: true,
    showSpouses: true,
    showMaternalSide: true,
    showSiblings: true,
    showPaternalAuntsUncles: true,
    showMaternalAuntsUncles: true,
  });

  // Verify zero overlap after Icon-mode stacked grandchild capsule sizing update
  assertNoOverlaps([...layout.units, ...layout.chips]);

  // Every non-focus unit must have a valid continuous lineage highlight path back to focusUnitId
  for (const unit of layout.units) {
    if (unit.id === layout.focusUnitId) {
      assert.deepEqual(layout.selectionUnitIds[unit.id], [layout.focusUnitId]);
      continue;
    }
    const paths = layout.selectionPaths[unit.id];
    const chain = layout.selectionUnitIds[unit.id];
    assert.ok(paths && paths.length > 0, `Missing selectionPaths for ${unit.id} (${unit.kind})`);
    assert.ok(
      chain && chain.includes(layout.focusUnitId) && chain.includes(unit.id),
      `selectionUnitIds for ${unit.id} must link to focusUnitId`
    );
  }
});

