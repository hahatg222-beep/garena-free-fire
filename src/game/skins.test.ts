import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeMatchGoldReward,
  createDefaultProfile,
  equipWeaponSkin,
  getEquippedSkinDef,
  getSkinLevelSpec,
  getSkinsForWeapon,
  upgradeWeaponSkin,
} from './skins';
import { clampButtonTransform, createDefaultHudLayout } from './layout';

test('upgradeWeaponSkin deducts free gold and increments skin level until Lv4 max', () => {
  let profile = createDefaultProfile(); // starts with 500 gold
  const up1 = upgradeWeaponSkin(profile, 'mp40');
  assert.equal(up1.upgraded, true);
  assert.equal(up1.next.skinLevels.mp40, 2);
  assert.equal(up1.next.gold, 300);

  // Next upgrade costs 380 -> insufficient gold
  const up2 = upgradeWeaponSkin(up1.next, 'mp40');
  assert.equal(up2.upgraded, false);
  assert.equal(up2.reason, 'not_enough_gold');

  // With plenty of gold reaches Lv4 then stops
  profile = { gold: 2000, skinLevels: { mp40: 3, ak47: 1, m1887: 1, awm: 1 } };
  const up3 = upgradeWeaponSkin(profile, 'mp40');
  assert.equal(up3.upgraded, true);
  assert.equal(up3.next.skinLevels.mp40, 4);

  const upMax = upgradeWeaponSkin(up3.next, 'mp40');
  assert.equal(upMax.upgraded, false);
  assert.equal(upMax.reason, 'max_level');
});

test('upgraded weapon skins boost stats progressively', () => {
  const lv1 = getSkinLevelSpec('ak47', 1);
  const lv4 = getSkinLevelSpec('ak47', 4);
  assert.ok(lv4.damageMult > lv1.damageMult);
  assert.ok(lv4.fireRateMult > lv1.fireRateMult);
  assert.ok(lv4.magBonus > lv1.magBonus);
});

test('computeMatchGoldReward scales with win, kills, headshots, and mode', () => {
  const brLose = computeMatchGoldReward(false, 1, 0, 'survival');
  const brWin = computeMatchGoldReward(true, 5, 2, 'survival');
  assert.ok(brWin > brLose * 3);
  assert.ok(computeMatchGoldReward(true, 4, 1, 'clash') > 300);
});

test('clampButtonTransform bounds custom HUD coordinates, scale, and opacity safely', () => {
  const def = createDefaultHudLayout();
  assert.ok(def.buttons.fire.xPct > 0 && def.buttons.fire.yPct > 0);
  const clamped = clampButtonTransform({ xPct: -20, yPct: 140, scale: 3, opacity: 0.1 });
  assert.equal(clamped.xPct, 5);
  assert.equal(clamped.yPct, 94);
  assert.equal(clamped.scale, 1.4);
  assert.equal(clamped.opacity, 0.5);
});

test('Evo skin tiers unlock tracer, hitEffect, killEffect, killBanner, faster reload, and armor pen progressively', () => {
  const lv1 = getSkinLevelSpec('mp40', 1);
  const lv2 = getSkinLevelSpec('mp40', 2);
  const lv3 = getSkinLevelSpec('mp40', 3);
  const lv4 = getSkinLevelSpec('mp40', 4);
  assert.equal(lv1.customTracer, false);
  assert.equal(lv2.customTracer, true);
  assert.equal(lv2.hitEffect, false);
  assert.equal(lv3.hitEffect, true);
  assert.equal(lv3.killEffect, false);
  assert.equal(lv4.killEffect, true);
  assert.equal(lv4.killBanner, true);
  assert.ok(lv4.reloadMult < lv2.reloadMult && lv2.reloadMult < lv1.reloadMult);
  assert.ok(lv4.armorPen > lv3.armorPen && lv3.armorPen > 0);
});

test('SMG (MP40) and AR (AK47) catalogs include at least 5 free selectable skins each', () => {
  const mp40Skins = getSkinsForWeapon('mp40');
  const ak47Skins = getSkinsForWeapon('ak47');
  assert.ok(mp40Skins.length >= 5);
  assert.ok(ak47Skins.length >= 5);

  const ids = new Set([...mp40Skins.map((s) => s.id), ...ak47Skins.map((s) => s.id)]);
  assert.equal(ids.size, mp40Skins.length + ak47Skins.length);

  let profile = createDefaultProfile();
  profile = equipWeaponSkin(profile, 'mp40', 'mp40_cyber');
  profile = equipWeaponSkin(profile, 'ak47', 'ak47_inferno');
  assert.equal(getEquippedSkinDef(profile, 'mp40').id, 'mp40_cyber');
  assert.equal(getEquippedSkinDef(profile, 'ak47').id, 'ak47_inferno');

  // Unknown skin id safely falls back to default skin
  profile = equipWeaponSkin(profile, 'mp40', 'does_not_exist');
  assert.equal(getEquippedSkinDef(profile, 'mp40').id, 'mp40_cobra');
});
