export type CharacterId = 'flash' | 'medic' | 'iron' | 'hawkeye';

export interface CharacterSkillSpec {
  name: string;
  shortDesc: string;
  duration: number; // seconds active
  cooldown: number; // seconds recharge after ending
  accentHex: string;
  speedMult: number;
  healPerSec: number;
  damageTakenMult: number;
  weaponDamageMult: number;
  spreadMult: number;
}

export interface CharacterDef {
  id: CharacterId;
  name: string;
  role: string;
  jacketHex: number;
  vestHex: number;
  helmetHex: number;
  visorHex: number;
  auraHex: number;
  skill: CharacterSkillSpec;
}

export interface SkillRuntimeState {
  phase: 'ready' | 'active' | 'cooldown';
  timer: number; // remaining seconds of active or cooldown
}

export const CHARACTER_STORAGE_KEY = 'lua_tu_do_character_v1';

export const CHARACTERS: CharacterDef[] = [
  {
    id: 'flash',
    name: 'Tia Chớp',
    role: 'Cơ động',
    jacketHex: 0x0c4a6e,
    vestHex: 0xfacc15,
    helmetHex: 0x0f172a,
    visorHex: 0x38bdf8,
    auraHex: 0xfacc15,
    skill: {
      name: 'Bứt Tốc',
      shortDesc: '+42% tốc chạy',
      duration: 5.5,
      cooldown: 16,
      accentHex: '#facc15',
      speedMult: 1.42,
      healPerSec: 0,
      damageTakenMult: 1,
      weaponDamageMult: 1,
      spreadMult: 1,
    },
  },
  {
    id: 'medic',
    name: 'Bác Sĩ',
    role: 'Hỗ trợ',
    jacketHex: 0xe2e8f0,
    vestHex: 0x10b981,
    helmetHex: 0x065f46,
    visorHex: 0x6ee7b7,
    auraHex: 0x22c55e,
    skill: {
      name: 'Hồi Phục',
      shortDesc: '+14 HP/giây',
      duration: 5.0,
      cooldown: 20,
      accentHex: '#22c55e',
      speedMult: 1,
      healPerSec: 14,
      damageTakenMult: 1,
      weaponDamageMult: 1,
      spreadMult: 1,
    },
  },
  {
    id: 'iron',
    name: 'Thiết Giáp',
    role: 'Phòng thủ',
    jacketHex: 0x334155,
    vestHex: 0xf97316,
    helmetHex: 0x1e293b,
    visorHex: 0xfb923c,
    auraHex: 0x38bdf8,
    skill: {
      name: 'Khiên Thép',
      shortDesc: '-45% sát thương',
      duration: 6.0,
      cooldown: 22,
      accentHex: '#38bdf8',
      speedMult: 1,
      healPerSec: 0,
      damageTakenMult: 0.55,
      weaponDamageMult: 1,
      spreadMult: 1,
    },
  },
  {
    id: 'hawkeye',
    name: 'Xạ Thủ',
    role: 'Tấn công',
    jacketHex: 0x365314,
    vestHex: 0xd97706,
    helmetHex: 0x1a2e05,
    visorHex: 0xfde047,
    auraHex: 0xf97316,
    skill: {
      name: 'Chuẩn Xác',
      shortDesc: '+22% ST · ít giật',
      duration: 5.5,
      cooldown: 18,
      accentHex: '#f97316',
      speedMult: 1,
      healPerSec: 0,
      damageTakenMult: 1,
      weaponDamageMult: 1.22,
      spreadMult: 0.45,
    },
  },
];

export const DEFAULT_CHARACTER_ID: CharacterId = 'flash';

export function getCharacterById(id: CharacterId): CharacterDef {
  return CHARACTERS.find((c) => c.id === id) ?? CHARACTERS[0];
}

export function createInitialSkillState(): SkillRuntimeState {
  return { phase: 'ready', timer: 0 };
}

export function activateSkill(
  state: SkillRuntimeState,
  char: CharacterDef
): { next: SkillRuntimeState; activated: boolean } {
  if (state.phase !== 'ready') {
    return { next: state, activated: false };
  }
  return {
    next: { phase: 'active', timer: char.skill.duration },
    activated: true,
  };
}

export function stepSkillState(
  state: SkillRuntimeState,
  char: CharacterDef,
  dt: number
): SkillRuntimeState {
  if (state.phase === 'ready') return state;
  const remaining = state.timer - dt;
  if (remaining > 0) {
    return { phase: state.phase, timer: remaining };
  }
  if (state.phase === 'active') {
    return { phase: 'cooldown', timer: char.skill.cooldown };
  }
  return { phase: 'ready', timer: 0 };
}

export function getActiveModifiers(
  state: SkillRuntimeState,
  char: CharacterDef
): {
  speedMult: number;
  healPerSec: number;
  damageTakenMult: number;
  weaponDamageMult: number;
  spreadMult: number;
} {
  if (state.phase !== 'active') {
    return {
      speedMult: 1,
      healPerSec: 0,
      damageTakenMult: 1,
      weaponDamageMult: 1,
      spreadMult: 1,
    };
  }
  const s = char.skill;
  return {
    speedMult: s.speedMult,
    healPerSec: s.healPerSec,
    damageTakenMult: s.damageTakenMult,
    weaponDamageMult: s.weaponDamageMult,
    spreadMult: s.spreadMult,
  };
}

export function loadSelectedCharacterId(): CharacterId {
  try {
    const raw = localStorage.getItem(CHARACTER_STORAGE_KEY);
    if (raw && CHARACTERS.some((c) => c.id === raw)) {
      return raw as CharacterId;
    }
  } catch {
    // ignore storage errors
  }
  return DEFAULT_CHARACTER_ID;
}

export function persistSelectedCharacterId(id: CharacterId): void {
  try {
    localStorage.setItem(CHARACTER_STORAGE_KEY, id);
  } catch {
    // ignore storage errors
  }
}
