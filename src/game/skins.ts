import type { WeaponId } from './types';

export interface WeaponSkinLevelSpec {
  level: number;
  cost: number; // free Vàng earned in game
  damageMult: number;
  fireRateMult: number;
  reloadMult: number; // < 1 means faster reload
  magBonus: number;
  armorPen: number; // 0..0.3 bonus armor bypass
  customTracer: boolean;
  hitEffect: boolean;
  killEffect: boolean;
  killBanner: boolean;
  perkLabel: string;
  perkTags: string[];
}

export interface WeaponSkinDef {
  id: string;
  weaponId: WeaponId;
  name: string;
  shortTitle: string;
  primaryHex: number;
  secondaryHex: number;
  accentHex: number;
  emissiveHex: number;
  tracerColor: string;
  uiAccent: string;
  killBannerText: string;
  levels: WeaponSkinLevelSpec[];
}

export const WEAPON_SKINS: Record<WeaponId, WeaponSkinDef> = {
  mp40: {
    id: 'mp40_cobra',
    weaponId: 'mp40',
    name: 'MP40 Rắn Hổ Mang',
    shortTitle: 'Hổ Mang',
    primaryHex: 0x1a0b10,
    secondaryHex: 0x991b1b,
    accentHex: 0xfacc15,
    emissiveHex: 0xff2d55,
    tracerColor: '#fb7185',
    uiAccent: '#f43f5e',
    killBannerText: 'NỌC ĐỘC HỔ MANG',
    levels: [
      {
        level: 1,
        cost: 0,
        damageMult: 1.0,
        fireRateMult: 1.0,
        reloadMult: 1.0,
        magBonus: 0,
        armorPen: 0,
        customTracer: false,
        hitEffect: false,
        killEffect: false,
        killBanner: false,
        perkLabel: 'Ngoại hình Hổ Mang cơ bản',
        perkTags: ['Dáng súng 3D'],
      },
      {
        level: 2,
        cost: 200,
        damageMult: 1.08,
        fireRateMult: 1.0,
        reloadMult: 0.94,
        magBonus: 0,
        armorPen: 0,
        customTracer: true,
        hitEffect: false,
        killEffect: false,
        killBanner: false,
        perkLabel: '+8% ST · +6% Tốc nạp · Đạn đỏ',
        perkTags: ['+8% ST', 'Tia đạn riêng'],
      },
      {
        level: 3,
        cost: 380,
        damageMult: 1.13,
        fireRateMult: 1.12,
        reloadMult: 0.88,
        magBonus: 4,
        armorPen: 0.08,
        customTracer: true,
        hitEffect: true,
        killEffect: false,
        killBanner: false,
        perkLabel: '+13% ST · +12% Tốc bắn · Trúng đòn Hổ Mang',
        perkTags: ['+12% Tốc bắn', 'Hiệu ứng trúng đòn', 'Mở giáp cánh'],
      },
      {
        level: 4,
        cost: 600,
        damageMult: 1.22,
        fireRateMult: 1.18,
        reloadMult: 0.8,
        magBonus: 6,
        armorPen: 0.16,
        customTracer: true,
        hitEffect: true,
        killEffect: true,
        killBanner: true,
        perkLabel: '+22% ST · Xuyên giáp 16% · Cột sáng hạ gục',
        perkTags: ['Hiệu ứng hạ gục', 'Thông báo hạ gục', 'Hào quang tối thượng'],
      },
    ],
  },
  ak47: {
    id: 'ak47_dragon',
    weaponId: 'ak47',
    name: 'AK47 Rồng Xanh',
    shortTitle: 'Rồng Xanh',
    primaryHex: 0x0b1724,
    secondaryHex: 0x0e7490,
    accentHex: 0x38bdf8,
    emissiveHex: 0x00e5ff,
    tracerColor: '#67e8f9',
    uiAccent: '#22d3ee',
    killBannerText: 'HƠI THỞ RỒNG XANH',
    levels: [
      {
        level: 1,
        cost: 0,
        damageMult: 1.0,
        fireRateMult: 1.0,
        reloadMult: 1.0,
        magBonus: 0,
        armorPen: 0,
        customTracer: false,
        hitEffect: false,
        killEffect: false,
        killBanner: false,
        perkLabel: 'Ngoại hình Vảy Rồng cơ bản',
        perkTags: ['Dáng súng 3D'],
      },
      {
        level: 2,
        cost: 200,
        damageMult: 1.08,
        fireRateMult: 1.0,
        reloadMult: 0.94,
        magBonus: 0,
        armorPen: 0,
        customTracer: true,
        hitEffect: false,
        killEffect: false,
        killBanner: false,
        perkLabel: '+8% ST · +6% Tốc nạp · Đạn lam',
        perkTags: ['+8% ST', 'Tia đạn riêng'],
      },
      {
        level: 3,
        cost: 380,
        damageMult: 1.14,
        fireRateMult: 1.1,
        reloadMult: 0.88,
        magBonus: 4,
        armorPen: 0.08,
        customTracer: true,
        hitEffect: true,
        killEffect: false,
        killBanner: false,
        perkLabel: '+14% ST · +10% Tốc bắn · Mở cánh Rồng',
        perkTags: ['+4 đạn băng', 'Hiệu ứng trúng đòn', 'Mở cánh Rồng'],
      },
      {
        level: 4,
        cost: 600,
        damageMult: 1.24,
        fireRateMult: 1.15,
        reloadMult: 0.8,
        magBonus: 8,
        armorPen: 0.16,
        customTracer: true,
        hitEffect: true,
        killEffect: true,
        killBanner: true,
        perkLabel: '+24% ST · Xuyên giáp 16% · Cột lửa Rồng',
        perkTags: ['Hiệu ứng hạ gục', 'Thông báo hạ gục', 'Hào quang tối thượng'],
      },
    ],
  },
  m1887: {
    id: 'm1887_phoenix',
    weaponId: 'm1887',
    name: 'M1887 Hỏa Kỳ Lân',
    shortTitle: 'Hỏa Kỳ Lân',
    primaryHex: 0x26120a,
    secondaryHex: 0xb45309,
    accentHex: 0xfde047,
    emissiveHex: 0xff6b00,
    tracerColor: '#fdba74',
    uiAccent: '#fb923c',
    killBannerText: 'HỎA DIỆM KỲ LÂN',
    levels: [
      {
        level: 1,
        cost: 0,
        damageMult: 1.0,
        fireRateMult: 1.0,
        reloadMult: 1.0,
        magBonus: 0,
        armorPen: 0,
        customTracer: false,
        hitEffect: false,
        killEffect: false,
        killBanner: false,
        perkLabel: 'Ngoại hình Hỏa Diệm cơ bản',
        perkTags: ['Dáng súng 3D'],
      },
      {
        level: 2,
        cost: 200,
        damageMult: 1.08,
        fireRateMult: 1.0,
        reloadMult: 0.92,
        magBonus: 0,
        armorPen: 0,
        customTracer: true,
        hitEffect: false,
        killEffect: false,
        killBanner: false,
        perkLabel: '+8% ST · +8% Tốc nạp · Đạn lửa',
        perkTags: ['+8% ST', 'Tia đạn lửa'],
      },
      {
        level: 3,
        cost: 380,
        damageMult: 1.15,
        fireRateMult: 1.1,
        reloadMult: 0.85,
        magBonus: 0,
        armorPen: 0.1,
        customTracer: true,
        hitEffect: true,
        killEffect: false,
        killBanner: false,
        perkLabel: '+15% ST · +15% Tốc nạp · Bùng nổ Hỏa',
        perkTags: ['Xuyên giáp 10%', 'Hiệu ứng trúng đòn', 'Mở cánh Phượng'],
      },
      {
        level: 4,
        cost: 600,
        damageMult: 1.24,
        fireRateMult: 1.18,
        reloadMult: 0.72,
        magBonus: 0,
        armorPen: 0.2,
        customTracer: true,
        hitEffect: true,
        killEffect: true,
        killBanner: true,
        perkLabel: '+28% Tốc nạp · Xuyên giáp 20% · Cột lửa',
        perkTags: ['Hiệu ứng hạ gục', 'Thông báo hạ gục', 'Hào quang tối thượng'],
      },
    ],
  },
  awm: {
    id: 'awm_frost',
    weaponId: 'awm',
    name: 'AWM Băng Đế',
    shortTitle: 'Băng Đế',
    primaryHex: 0x0f1b33,
    secondaryHex: 0x1d4ed8,
    accentHex: 0xe0f2fe,
    emissiveHex: 0x38bdf8,
    tracerColor: '#bae6fd',
    uiAccent: '#60a5fa',
    killBannerText: 'PHÁN QUYẾT BĂNG ĐẾ',
    levels: [
      {
        level: 1,
        cost: 0,
        damageMult: 1.0,
        fireRateMult: 1.0,
        reloadMult: 1.0,
        magBonus: 0,
        armorPen: 0,
        customTracer: false,
        hitEffect: false,
        killEffect: false,
        killBanner: false,
        perkLabel: 'Ngoại hình Băng Giá cơ bản',
        perkTags: ['Dáng súng 3D'],
      },
      {
        level: 2,
        cost: 200,
        damageMult: 1.08,
        fireRateMult: 1.0,
        reloadMult: 0.94,
        magBonus: 0,
        armorPen: 0,
        customTracer: true,
        hitEffect: false,
        killEffect: false,
        killBanner: false,
        perkLabel: '+8% ST · +6% Tốc nạp · Đạn băng',
        perkTags: ['+8% ST', 'Tia đạn băng'],
      },
      {
        level: 3,
        cost: 380,
        damageMult: 1.14,
        fireRateMult: 1.12,
        reloadMult: 0.86,
        magBonus: 1,
        armorPen: 0.12,
        customTracer: true,
        hitEffect: true,
        killEffect: false,
        killBanner: false,
        perkLabel: '+14% ST · +1 đạn · Pha lê băng bay',
        perkTags: ['+1 đạn băng', 'Hiệu ứng trúng đòn', 'Pha lê băng 3D'],
      },
      {
        level: 4,
        cost: 600,
        damageMult: 1.24,
        fireRateMult: 1.2,
        reloadMult: 0.78,
        magBonus: 2,
        armorPen: 0.22,
        customTracer: true,
        hitEffect: true,
        killEffect: true,
        killBanner: true,
        perkLabel: '+24% ST · Xuyên giáp 22% · Cột băng hạ gục',
        perkTags: ['Hiệu ứng hạ gục', 'Thông báo hạ gục', 'Hào quang tối thượng'],
      },
    ],
  },
};

function withSkinTheme(
  base: WeaponSkinDef,
  override: Omit<WeaponSkinDef, 'weaponId' | 'levels'> & { lv1Label: string; lv2TracerLabel: string }
): WeaponSkinDef {
  return {
    ...base,
    id: override.id,
    name: override.name,
    shortTitle: override.shortTitle,
    primaryHex: override.primaryHex,
    secondaryHex: override.secondaryHex,
    accentHex: override.accentHex,
    emissiveHex: override.emissiveHex,
    tracerColor: override.tracerColor,
    uiAccent: override.uiAccent,
    killBannerText: override.killBannerText,
    levels: base.levels.map((lv, idx) =>
      idx === 0
        ? { ...lv, perkLabel: override.lv1Label }
        : idx === 1
          ? { ...lv, perkLabel: override.lv2TracerLabel }
          : lv
    ),
  };
}

export const WEAPON_SKIN_CATALOG: Record<WeaponId, WeaponSkinDef[]> = {
  mp40: [
    WEAPON_SKINS.mp40,
    withSkinTheme(WEAPON_SKINS.mp40, {
      id: 'mp40_cyber',
      name: 'MP40 Lôi Điện Cyber',
      shortTitle: 'Lôi Điện',
      primaryHex: 0x11102a,
      secondaryHex: 0x5b21b6,
      accentHex: 0x22d3ee,
      emissiveHex: 0xa855f7,
      tracerColor: '#67e8f9',
      uiAccent: '#a855f7',
      killBannerText: 'SẤM SÉT CYBER',
      lv1Label: 'Ngoại hình Lôi Điện Cyber',
      lv2TracerLabel: '+8% ST · +6% Tốc nạp · Đạn plasma',
    }),
    withSkinTheme(WEAPON_SKINS.mp40, {
      id: 'mp40_gold',
      name: 'MP40 Hoàng Kim',
      shortTitle: 'Hoàng Kim',
      primaryHex: 0x1c1917,
      secondaryHex: 0xb45309,
      accentHex: 0xfef08a,
      emissiveHex: 0xf59e0b,
      tracerColor: '#fde047',
      uiAccent: '#f59e0b',
      killBannerText: 'ĐẾ CHẾ HOÀNG KIM',
      lv1Label: 'Ngoại hình Hoàng Kim đế vương',
      lv2TracerLabel: '+8% ST · +6% Tốc nạp · Đạn vàng',
    }),
    withSkinTheme(WEAPON_SKINS.mp40, {
      id: 'mp40_arctic',
      name: 'MP40 Băng Tuyết',
      shortTitle: 'Băng Tuyết',
      primaryHex: 0x1e293b,
      secondaryHex: 0xe2e8f0,
      accentHex: 0x38bdf8,
      emissiveHex: 0x7dd3fc,
      tracerColor: '#bae6fd',
      uiAccent: '#38bdf8',
      killBannerText: 'BÃO TUYẾT BẮC CỰC',
      lv1Label: 'Ngoại hình Băng Tuyết Bắc Cực',
      lv2TracerLabel: '+8% ST · +6% Tốc nạp · Đạn băng',
    }),
    withSkinTheme(WEAPON_SKINS.mp40, {
      id: 'mp40_venom',
      name: 'MP40 Độc Xà Lục Bảo',
      shortTitle: 'Độc Xà',
      primaryHex: 0x0b1a14,
      secondaryHex: 0x065f46,
      accentHex: 0xa3e635,
      emissiveHex: 0x22c55e,
      tracerColor: '#86efac',
      uiAccent: '#22c55e',
      killBannerText: 'NỌC ĐỘC LỤC BẢO',
      lv1Label: 'Ngoại hình Độc Xà lục bảo',
      lv2TracerLabel: '+8% ST · +6% Tốc nạp · Đạn độc',
    }),
  ],
  ak47: [
    WEAPON_SKINS.ak47,
    withSkinTheme(WEAPON_SKINS.ak47, {
      id: 'ak47_inferno',
      name: 'AK47 Hỏa Long',
      shortTitle: 'Hỏa Long',
      primaryHex: 0x1f0c0a,
      secondaryHex: 0xb91c1c,
      accentHex: 0xfbbf24,
      emissiveHex: 0xff4500,
      tracerColor: '#fdba74',
      uiAccent: '#ef4444',
      killBannerText: 'CUỒNG NỘ HỎA LONG',
      lv1Label: 'Ngoại hình Hỏa Long địa ngục',
      lv2TracerLabel: '+8% ST · +6% Tốc nạp · Đạn lửa',
    }),
    withSkinTheme(WEAPON_SKINS.ak47, {
      id: 'ak47_phantom',
      name: 'AK47 Bóng Ma',
      shortTitle: 'Bóng Ma',
      primaryHex: 0x141022,
      secondaryHex: 0x4c1d95,
      accentHex: 0xf0abfc,
      emissiveHex: 0xc084fc,
      tracerColor: '#e879f9',
      uiAccent: '#c084fc',
      killBannerText: 'PHÁN QUYẾT BÓNG MA',
      lv1Label: 'Ngoại hình Bóng Ma tím huyền bí',
      lv2TracerLabel: '+8% ST · +6% Tốc nạp · Đạn tím',
    }),
    withSkinTheme(WEAPON_SKINS.ak47, {
      id: 'ak47_imperial',
      name: 'AK47 Đế Vương',
      shortTitle: 'Đế Vương',
      primaryHex: 0x292524,
      secondaryHex: 0xe7e5e4,
      accentHex: 0xf59e0b,
      emissiveHex: 0xfacc15,
      tracerColor: '#fef08a',
      uiAccent: '#eab308',
      killBannerText: 'UY QUYỀN ĐẾ VƯƠNG',
      lv1Label: 'Ngoại hình Đế Vương bạch kim',
      lv2TracerLabel: '+8% ST · +6% Tốc nạp · Đạn hoàng kim',
    }),
    withSkinTheme(WEAPON_SKINS.ak47, {
      id: 'ak47_jungle',
      name: 'AK47 Biệt Kích',
      shortTitle: 'Biệt Kích',
      primaryHex: 0x1a241b,
      secondaryHex: 0x4d5d3f,
      accentHex: 0xd9c28c,
      emissiveHex: 0x84cc16,
      tracerColor: '#bef264',
      uiAccent: '#84cc16',
      killBannerText: 'MŨI TÊN BIỆT KÍCH',
      lv1Label: 'Ngoại hình Biệt Kích rừng rậm',
      lv2TracerLabel: '+8% ST · +6% Tốc nạp · Đạn chiến thuật',
    }),
  ],
  m1887: [WEAPON_SKINS.m1887],
  awm: [WEAPON_SKINS.awm],
};

export type SkinLevelsMap = Record<WeaponId, number>;
export type EquippedSkinsMap = Record<WeaponId, string>;

export interface PlayerProfile {
  gold: number; // Free currency earned in matches
  skinLevels: SkinLevelsMap;
  equippedSkins?: Partial<EquippedSkinsMap>;
}

export const PROFILE_STORAGE_KEY = 'lua_tu_do_profile_v1';

export function getSkinsForWeapon(weaponId: WeaponId): WeaponSkinDef[] {
  return WEAPON_SKIN_CATALOG[weaponId] ?? [WEAPON_SKINS[weaponId]];
}

export function getSkinById(weaponId: WeaponId, skinId?: string | null): WeaponSkinDef {
  const list = getSkinsForWeapon(weaponId);
  if (!skinId) return list[0];
  return list.find((s) => s.id === skinId) ?? list[0];
}

export function getEquippedSkinDef(profile: PlayerProfile, weaponId: WeaponId): WeaponSkinDef {
  return getSkinById(weaponId, profile.equippedSkins?.[weaponId]);
}

export function equipWeaponSkin(
  profile: PlayerProfile,
  weaponId: WeaponId,
  skinId: string
): PlayerProfile {
  const valid = getSkinById(weaponId, skinId);
  return {
    ...profile,
    equippedSkins: {
      mp40: profile.equippedSkins?.mp40 ?? WEAPON_SKINS.mp40.id,
      ak47: profile.equippedSkins?.ak47 ?? WEAPON_SKINS.ak47.id,
      m1887: profile.equippedSkins?.m1887 ?? WEAPON_SKINS.m1887.id,
      awm: profile.equippedSkins?.awm ?? WEAPON_SKINS.awm.id,
      [weaponId]: valid.id,
    },
  };
}

export function createDefaultProfile(): PlayerProfile {
  return {
    gold: 500, // generous starter free gold so players can upgrade skins immediately!
    skinLevels: {
      mp40: 1,
      ak47: 1,
      m1887: 1,
      awm: 1,
    },
    equippedSkins: {
      mp40: WEAPON_SKINS.mp40.id,
      ak47: WEAPON_SKINS.ak47.id,
      m1887: WEAPON_SKINS.m1887.id,
      awm: WEAPON_SKINS.awm.id,
    },
  };
}

export function getSkinLevelSpec(weaponId: WeaponId, level: number): WeaponSkinLevelSpec {
  const def = WEAPON_SKINS[weaponId];
  const clamped = Math.max(1, Math.min(def.levels.length, level));
  return def.levels[clamped - 1];
}

export function getNextSkinUpgradeCost(weaponId: WeaponId, currentLevel: number): number | null {
  const def = WEAPON_SKINS[weaponId];
  if (currentLevel >= def.levels.length) return null;
  return def.levels[currentLevel].cost;
}

export function upgradeWeaponSkin(
  profile: PlayerProfile,
  weaponId: WeaponId
): { next: PlayerProfile; upgraded: boolean; reason?: 'max_level' | 'not_enough_gold' } {
  const curLevel = profile.skinLevels[weaponId] ?? 1;
  const cost = getNextSkinUpgradeCost(weaponId, curLevel);
  if (cost === null) {
    return { next: profile, upgraded: false, reason: 'max_level' };
  }
  if (profile.gold < cost) {
    return { next: profile, upgraded: false, reason: 'not_enough_gold' };
  }
  return {
    next: {
      ...profile,
      gold: profile.gold - cost,
      skinLevels: {
        ...profile.skinLevels,
        [weaponId]: curLevel + 1,
      },
    },
    upgraded: true,
  };
}

export function computeMatchGoldReward(
  won: boolean,
  kills: number,
  headshots: number,
  mode: 'survival' | 'clash'
): number {
  const base = mode === 'clash' ? (won ? 260 : 120) : won ? 360 : 100;
  return base + kills * 45 + headshots * 25;
}

export function loadPlayerProfile(): PlayerProfile {
  try {
    const raw = localStorage.getItem(PROFILE_STORAGE_KEY);
    if (!raw) return createDefaultProfile();
    const p = JSON.parse(raw) as Partial<PlayerProfile>;
    return {
      gold: typeof p.gold === 'number' && p.gold >= 0 ? Math.floor(p.gold) : 500,
      skinLevels: {
        mp40: Math.max(1, Math.min(4, Number(p.skinLevels?.mp40) || 1)),
        ak47: Math.max(1, Math.min(4, Number(p.skinLevels?.ak47) || 1)),
        m1887: Math.max(1, Math.min(4, Number(p.skinLevels?.m1887) || 1)),
        awm: Math.max(1, Math.min(4, Number(p.skinLevels?.awm) || 1)),
      },
      equippedSkins: {
        mp40: getSkinById('mp40', p.equippedSkins?.mp40).id,
        ak47: getSkinById('ak47', p.equippedSkins?.ak47).id,
        m1887: getSkinById('m1887', p.equippedSkins?.m1887).id,
        awm: getSkinById('awm', p.equippedSkins?.awm).id,
      },
    };
  } catch {
    return createDefaultProfile();
  }
}

export function persistPlayerProfile(profile: PlayerProfile): void {
  try {
    localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // ignore storage quota errors
  }
}
