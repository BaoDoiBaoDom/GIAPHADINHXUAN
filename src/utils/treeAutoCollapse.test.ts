import test from 'node:test';
import assert from 'node:assert/strict';
import type { Member } from '../types/genealogy';
import { buildTree5 } from './genealogy';
import {
  computeSmartV2CollapsedMap,
  computeTreeV1AutoBudget,
  computeTreeV1ExtraGen,
  computeTreeV2Layout,
  findBloodPathFromRoot,
} from './treeV2';

function makeMember(partial: Partial<Member> & { id: string; fullName: string }): Member {
  return {
    gender: 'male',
    generation: 1,
    branch: 'Chi chính',
    isLiving: true,
    spouseIds: [],
    visibility: 'public',
    ...partial,
  };
}

function createCrowdedFamily(): Member[] {
  const members: Member[] = [
    makeMember({ id: 'GGP', fullName: 'Đinh Xuân Cụ', birthYear: 1900, isLiving: false }),
    makeMember({
      id: 'GP',
      fullName: 'Đinh Xuân Ông',
      fatherId: 'GGP',
      birthYear: 1925,
      isLiving: false,
    }),
    makeMember({ id: 'DAD', fullName: 'Đinh Xuân Cha', fatherId: 'GP', birthYear: 1950 }),
    makeMember({ id: 'FOCUS', fullName: 'Đinh Xuân Trung Tâm', fatherId: 'DAD', birthYear: 1982 }),
  ];

  // 5 older siblings + 5 younger siblings
  for (let i = 1; i <= 5; i++) {
    members.push(
      makeMember({
        id: `OLD_${i}`,
        fullName: `Đinh Xuân Anh ${i}`,
        fatherId: 'DAD',
        birthYear: 1970 + i,
      })
    );
    members.push(
      makeMember({
        id: `YNG_${i}`,
        fullName: `Đinh Xuân Em ${i}`,
        fatherId: 'DAD',
        birthYear: 1985 + i,
      })
    );
  }

  // 7 children, first 2 have 3 grandchildren each, first grandchild has 1 great-grandchild
  for (let c = 1; c <= 7; c++) {
    const cid = `CH_${c}`;
    members.push(
      makeMember({
        id: cid,
        fullName: `Đinh Xuân Con ${c}`,
        fatherId: 'FOCUS',
        birthYear: 2005 + c,
      })
    );
    if (c <= 2) {
      for (let g = 1; g <= 3; g++) {
        const gcid = `GC_${c}_${g}`;
        members.push(
          makeMember({
            id: gcid,
            fullName: `Đinh Xuân Cháu ${c}.${g}`,
            fatherId: cid,
            birthYear: 2026 + g,
          })
        );
        if (c === 1 && g === 1) {
          members.push(
            makeMember({
              id: 'GGC_1',
              fullName: 'Đinh Xuân Chắt 1',
              fatherId: gcid,
              birthYear: 2050,
            })
          );
        }
      }
    }
  }

  // Wide off-path clan branches under GP (for V2 smart auto-collapse test)
  for (let u = 1; u <= 3; u++) {
    const uid = `UNCLE_${u}`;
    members.push(
      makeMember({
        id: uid,
        fullName: `Đinh Xuân Bác ${u}`,
        fatherId: 'GP',
        birthYear: 1945 + u,
      })
    );
    for (let cu = 1; cu <= 3; cu++) {
      members.push(
        makeMember({
          id: `COUSIN_${u}_${cu}`,
          fullName: `Đinh Xuân Họ ${u}.${cu}`,
          fatherId: uid,
          birthYear: 1975 + cu,
        })
      );
    }
  }

  return members;
}

test('computeTreeV1AutoBudget mirrors GAS Z1: auto-compact on mobile, 2+2/4 mobile caps & 3+3/5 desktop caps', () => {
  const members = createCrowdedFamily();
  const tree5 = buildTree5('FOCUS', members, []);
  assert.ok(tree5);

  const mobileBudget = computeTreeV1AutoBudget(tree5, {
    isMobile: true,
    displayMode: 'auto',
    autoCollapseEnabled: true,
  });
  assert.equal(mobileBudget.effectiveCompact, true);
  assert.equal(mobileBudget.olderVisible.length, 2);
  assert.equal(mobileBudget.olderHiddenCount, 3);
  assert.equal(mobileBudget.youngerVisible.length, 2);
  assert.equal(mobileBudget.youngerHiddenCount, 3);
  assert.equal(mobileBudget.childrenVisible.length, 4);
  assert.equal(mobileBudget.childrenHiddenCount, 3);
  assert.equal(mobileBudget.collapsedGrandchildrenMap['CH_1'], true);
  assert.equal(mobileBudget.collapsedGrandchildrenMap['CH_2'], true);
  assert.ok(mobileBudget.hiddenTotalCount >= 15);

  const desktopBudget = computeTreeV1AutoBudget(tree5, {
    isMobile: false,
    displayMode: 'full',
    autoCollapseEnabled: true,
  });
  assert.equal(desktopBudget.effectiveCompact, false);
  assert.equal(desktopBudget.olderVisible.length, 3);
  assert.equal(desktopBudget.olderHiddenCount, 2);
  assert.equal(desktopBudget.youngerVisible.length, 3);
  assert.equal(desktopBudget.youngerHiddenCount, 2);
  assert.equal(desktopBudget.childrenVisible.length, 5);
  assert.equal(desktopBudget.childrenHiddenCount, 2);

  // Expanding siblings, children, and CH_1 grandchildren restores full list
  const expandedBudget = computeTreeV1AutoBudget(tree5, {
    isMobile: true,
    displayMode: 'auto',
    autoCollapseEnabled: true,
    expandedSiblings: true,
    expandedChildren: true,
    expandedGrandchildrenIds: { CH_1: true },
  });
  assert.equal(expandedBudget.olderVisible.length, 5);
  assert.equal(expandedBudget.youngerVisible.length, 5);
  assert.equal(expandedBudget.childrenVisible.length, 7);
  assert.equal(expandedBudget.collapsedGrandchildrenMap['CH_1'], undefined);
  assert.equal(expandedBudget.collapsedGrandchildrenMap['CH_2'], true);
});

test('computeTreeV1ExtraGen discovers great-grandparents (Đời -3) and great-grandchildren (Đời +3)', () => {
  const members = createCrowdedFamily();
  const tree5 = buildTree5('FOCUS', members, []);
  assert.ok(tree5);

  const extra = computeTreeV1ExtraGen(tree5, members);
  assert.equal(extra.hasAnyExtraGen, true);
  assert.equal(extra.paternalGreatGrandparents.length, 1);
  assert.equal(extra.paternalGreatGrandparents[0].id, 'GGP');
  assert.equal(extra.greatGrandchildrenByGrandchildId['GC_1_1']?.length, 1);
  assert.equal(extra.greatGrandchildrenByGrandchildId['GC_1_1'][0].id, 'GGC_1');
});

test('computeSmartV2CollapsedMap keeps active bloodline open and auto-collapses off-path wide branches on mobile', () => {
  const members = createCrowdedFamily();
  const highlightPath = findBloodPathFromRoot('GP', 'FOCUS', members);
  assert.deepEqual(highlightPath, ['GP', 'DAD', 'FOCUS']);

  const smart = computeSmartV2CollapsedMap({
    members,
    marriages: [],
    rootId: 'GP',
    focusId: 'FOCUS',
    highlightPathIds: highlightPath,
    isMobile: true,
    maxDepth: 3,
  });

  // Active lineage nodes MUST stay open
  assert.equal(smart.collapsedMap['GP'], undefined);
  assert.equal(smart.collapsedMap['DAD'], undefined);
  assert.equal(smart.collapsedMap['FOCUS'], undefined);

  // Off-path uncles with children MUST be auto-collapsed on mobile
  assert.equal(smart.collapsedMap['UNCLE_1'], true);
  assert.equal(smart.collapsedMap['UNCLE_2'], true);
  assert.equal(smart.collapsedMap['UNCLE_3'], true);
  assert.ok(smart.autoCollapsedCount >= 3);

  // Verify V2 vertical layout dramatically reduces rendered width & node count when smart collapse is applied
  const fullLayout = computeTreeV2Layout({
    members,
    marriages: [],
    rootId: 'GP',
    orientation: 'vertical',
    compact: true,
    maxDepth: 3,
    collapsedMap: {},
  });
  const collapsedLayout = computeTreeV2Layout({
    members,
    marriages: [],
    rootId: 'GP',
    orientation: 'vertical',
    compact: true,
    maxDepth: 3,
    collapsedMap: smart.collapsedMap,
  });
  assert.ok(
    collapsedLayout.width < fullLayout.width,
    `Expected smart-collapsed width (${collapsedLayout.width}) < full width (${fullLayout.width})`
  );
  assert.ok(
    collapsedLayout.totalNodes < fullLayout.totalNodes,
    `Expected smart-collapsed totalNodes (${collapsedLayout.totalNodes}) < full (${fullLayout.totalNodes})`
  );
  assert.ok(collapsedLayout.nodeById['FOCUS'], 'Focus node must remain visible');
});
