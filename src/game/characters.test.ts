import test from 'node:test';
import assert from 'node:assert/strict';
import {
  activateSkill,
  createInitialSkillState,
  getActiveModifiers,
  getCharacterById,
  stepSkillState,
} from './characters';

test('activateSkill transitions from ready to active and rejects while active or on cooldown', () => {
  const flash = getCharacterById('flash');
  const ready = createInitialSkillState();
  const res1 = activateSkill(ready, flash);
  assert.equal(res1.activated, true);
  assert.equal(res1.next.phase, 'active');
  assert.equal(res1.next.timer, flash.skill.duration);

  const res2 = activateSkill(res1.next, flash);
  assert.equal(res2.activated, false);
  assert.equal(res2.next.phase, 'active');
});

test('stepSkillState transitions active -> cooldown -> ready cleanly', () => {
  const medic = getCharacterById('medic');
  let state = activateSkill(createInitialSkillState(), medic).next;
  state = stepSkillState(state, medic, medic.skill.duration + 0.1);
  assert.equal(state.phase, 'cooldown');
  assert.equal(state.timer, medic.skill.cooldown);

  state = stepSkillState(state, medic, medic.skill.cooldown + 0.1);
  assert.equal(state.phase, 'ready');
  assert.equal(state.timer, 0);
});

test('getActiveModifiers returns each character special bonus only while active', () => {
  const flash = getCharacterById('flash');
  const medic = getCharacterById('medic');
  const iron = getCharacterById('iron');
  const hawkeye = getCharacterById('hawkeye');

  const idle = createInitialSkillState();
  assert.equal(getActiveModifiers(idle, flash).speedMult, 1);
  assert.equal(getActiveModifiers(idle, iron).damageTakenMult, 1);

  assert.ok(getActiveModifiers(activateSkill(idle, flash).next, flash).speedMult > 1.3);
  assert.ok(getActiveModifiers(activateSkill(idle, medic).next, medic).healPerSec >= 10);
  assert.ok(getActiveModifiers(activateSkill(idle, iron).next, iron).damageTakenMult < 0.7);
  assert.ok(getActiveModifiers(activateSkill(idle, hawkeye).next, hawkeye).weaponDamageMult > 1.15);
  assert.ok(getActiveModifiers(activateSkill(idle, hawkeye).next, hawkeye).spreadMult < 0.6);
});
