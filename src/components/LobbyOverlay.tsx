import { useState } from 'react';
import {
  Crosshair,
  Flame,
  HeartPulse,
  Maximize2,
  Minimize2,
  Settings,
  Shield,
  Sparkles,
  Swords,
  Users,
  Zap,
} from 'lucide-react';
import { CHARACTERS, getCharacterById, type CharacterId } from '../game/characters';
import {
  getEquippedSkinDef,
  getNextSkinUpgradeCost,
  getSkinsForWeapon,
} from '../game/skins';
import type { DifficultyMode, GameMode, HudSnapshot, WeaponId } from '../game/types';

type LobbyTab = 'home' | 'characters' | 'armory';

const WEAPON_IDS: WeaponId[] = ['mp40', 'ak47', 'm1887', 'awm'];

function CharacterIcon({ id, className }: { id: CharacterId; className?: string }) {
  if (id === 'flash') return <Zap className={className} />;
  if (id === 'medic') return <HeartPulse className={className} />;
  if (id === 'iron') return <Shield className={className} />;
  return <Crosshair className={className} />;
}

function rankTierLabel(totalBooyahs: number): string {
  if (totalBooyahs >= 10) return 'Huyền Thoại';
  if (totalBooyahs >= 5) return 'Cao Thủ';
  if (totalBooyahs >= 2) return 'Kim Cương';
  return 'Bạch Kim';
}

interface LobbyOverlayProps {
  snap: HudSnapshot;
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
  onStart: () => void;
  onSetMode: (mode: GameMode) => void;
  onSetDifficulty: (mode: DifficultyMode) => void;
  onSelectCharacter: (id: CharacterId) => void;
  onPreviewWeapon: (weaponId: WeaponId) => void;
  onArmoryInspect: (active: boolean) => void;
  onPreviewLevel: (level: number | null) => void;
  onRotateArmory: (dx: number) => void;
  onUpgradeSkin: (weaponId: WeaponId) => void;
  onEquipSkin: (weaponId: WeaponId, skinId: string) => void;
  onOpenSettings: () => void;
}

export function LobbyOverlay({
  snap,
  isFullscreen,
  onToggleFullscreen,
  onStart,
  onSetMode,
  onSetDifficulty,
  onSelectCharacter,
  onPreviewWeapon,
  onArmoryInspect,
  onPreviewLevel,
  onRotateArmory,
  onUpgradeSkin,
  onEquipSkin,
  onOpenSettings,
}: LobbyOverlayProps) {
  const [tab, setTab] = useState<LobbyTab>('home');
  const [selectedWeapon, setSelectedWeapon] = useState<WeaponId>('ak47');
  const [previewLevel, setPreviewLevel] = useState<number | null>(null);
  const [dragLastX, setDragLastX] = useState<number | null>(null);
  const activeChar = getCharacterById(snap.selectedCharacterId);
  const rankTier = rankTierLabel(snap.bestStats.totalBooyahs);

  const switchTab = (next: LobbyTab) => {
    setTab(next);
    if (next === 'armory') {
      onPreviewWeapon(selectedWeapon);
      onArmoryInspect(true);
    } else {
      onArmoryInspect(false);
      setPreviewLevel(null);
      onPreviewLevel(null);
    }
  };

  const handleSelectWeapon = (id: WeaponId) => {
    setSelectedWeapon(id);
    setPreviewLevel(null);
    onPreviewLevel(null);
    onPreviewWeapon(id);
  };

  const handlePreviewLv = (lv: number | null) => {
    setPreviewLevel(lv);
    onPreviewLevel(lv);
  };

  const activeSkinDef = getEquippedSkinDef(snap.profile, selectedWeapon);
  const selectedWeaponSkins = getSkinsForWeapon(selectedWeapon);
  const activeSkinLv = previewLevel ?? (snap.profile.skinLevels[selectedWeapon] ?? 1);
  const activeSkinSpec =
    activeSkinDef.levels[Math.max(0, Math.min(activeSkinDef.levels.length - 1, activeSkinLv - 1))];

  return (
    <div
      className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-2.5 sm:p-4 select-none"
      style={{
        paddingLeft: 'max(0.75rem, env(safe-area-inset-left))',
        paddingRight: 'max(0.75rem, env(safe-area-inset-right))',
      }}
    >
      {/* Subtle side vignette so text & 3D hero both pop sharply (no backdrop-blur!) */}
      <div
        className="pointer-events-none fixed inset-0 -z-10"
        style={{
          background:
            tab === 'armory'
              ? 'radial-gradient(circle at 60% 48%, rgba(8,14,22,0.06) 0%, rgba(6,10,18,0.62) 72%)'
              : 'linear-gradient(90deg, rgba(8,14,22,0.58) 0%, rgba(8,14,22,0.08) 38%, rgba(8,14,22,0.08) 65%, rgba(8,14,22,0.52) 100%)',
        }}
      />

      {/* Interactive 360° Drag Zone behind Armory gun showcase */}
      {tab === 'armory' && (
        <div
          className="pointer-events-auto fixed inset-0 -z-0 cursor-grab active:cursor-grabbing"
          onPointerDown={(e) => {
            setDragLastX(e.clientX);
          }}
          onPointerMove={(e) => {
            if (dragLastX === null) return;
            onRotateArmory(e.clientX - dragLastX);
            setDragLastX(e.clientX);
          }}
          onPointerUp={() => setDragLastX(null)}
          onPointerLeave={() => setDragLastX(null)}
        />
      )}

      {/* TOP BAR */}
      <div className="relative z-10 flex items-start justify-between gap-2">
        {/* Top-Left Player Profile Plate */}
        <div
          className="pointer-events-auto flex items-center gap-2 sm:gap-3 rounded-lg border border-[#f5c451]/45 px-2 sm:px-3 py-1.5 sm:py-2 shadow-xl min-w-0"
          style={{ backgroundColor: 'rgba(12, 20, 30, 0.88)' }}
        >
          <div
            className="flex h-8 w-8 sm:h-10 sm:w-10 shrink-0 items-center justify-center rounded-md border-2 border-[#f59e0b]"
            style={{ backgroundColor: '#1f2937' }}
          >
            <CharacterIcon id={activeChar.id} className="h-4 w-4 sm:h-5 sm:w-5 text-[#fde047]" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 sm:gap-2">
              <span className="font-display text-xs sm:text-base font-bold tracking-wide text-white whitespace-nowrap">
                CHIẾN BINH
              </span>
              <span className="hidden sm:inline rounded bg-[#f59e0b]/20 px-1.5 py-0.5 text-[10px] font-bold text-[#fde047] whitespace-nowrap">
                {rankTier}
              </span>
            </div>
            <div className="mt-0.5 flex items-center gap-1.5 sm:gap-2.5 text-[10px] sm:text-[11px] text-white/75 font-num whitespace-nowrap">
              <span>{snap.bestStats.totalBooyahs} BOOYAH</span>
              <span className="text-white/30">·</span>
              <span>{snap.bestStats.totalKills} Hạ</span>
              <span className="text-white/30 hidden sm:inline">·</span>
              <span className="hidden sm:inline text-amber-300">{activeChar.name}</span>
            </div>
          </div>
        </div>

        {/* Top-Right Free Gold Currency + Fullscreen + Settings */}
        <div className="pointer-events-auto flex items-center gap-1.5 sm:gap-2 shrink-0">
          <div
            className="flex items-center gap-1.5 sm:gap-2 rounded-lg border border-[#f5c451]/60 px-2 sm:px-3 py-1.5 sm:py-2 shadow-lg whitespace-nowrap"
            style={{ backgroundColor: 'rgba(30, 22, 8, 0.9)' }}
            aria-label={`Vàng hiện có: ${snap.profile.gold}`}
          >
            <span
              className="h-3 w-3 sm:h-3.5 sm:w-3.5 rounded-full bg-[#fde047] ring-2 ring-[#b45309]"
              aria-hidden="true"
            />
            <span className="font-num text-xs sm:text-sm font-bold text-[#fde047]" data-testid="lobby-gold">
              {snap.profile.gold}
            </span>
            <span className="text-[11px] font-semibold text-amber-200/80 hidden sm:inline">Vàng</span>
          </div>

          <button
            type="button"
            onClick={onToggleFullscreen}
            data-testid="fullscreen-btn"
            aria-label={isFullscreen ? 'Thoát toàn màn hình' : 'Toàn màn hình ngang'}
            title={isFullscreen ? 'Thoát toàn màn hình' : 'Toàn màn hình'}
            className="flex cursor-pointer items-center justify-center rounded-lg border border-white/25 px-2 sm:px-2.5 py-1.5 sm:py-2 text-xs font-bold text-white shadow-lg transition-colors hover:border-[#fde047] hover:bg-[#162738]"
            style={{ backgroundColor: 'rgba(12, 20, 30, 0.88)' }}
          >
            {isFullscreen ? <Minimize2 className="h-4 w-4 text-amber-300" /> : <Maximize2 className="h-4 w-4 text-amber-300" />}
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            data-testid="open-settings-btn"
            aria-label="Cài đặt"
            className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-white/25 px-2 sm:px-3 py-1.5 sm:py-2 text-xs font-bold text-white shadow-lg transition-colors hover:border-[#38bdf8] hover:bg-[#162738] whitespace-nowrap"
            style={{ backgroundColor: 'rgba(12, 20, 30, 0.88)' }}
          >
            <Settings className="h-4 w-4 text-sky-300" />
            <span className="hidden sm:inline">Cài đặt</span>
          </button>
        </div>
      </div>

      {/* MIDDLE ROW: Left Nav Rail + Active Drawer + Right Hero/Gun Showcase Tag */}
      <div className="relative z-10 my-auto flex items-center justify-between gap-4 py-2">
        <div className="pointer-events-auto flex items-start gap-2.5">
          {/* Left Vertical Nav Rail */}
          <nav
            aria-label="Menu sảnh chờ"
            className="flex flex-col gap-2 rounded-lg border border-white/15 p-1.5 shadow-xl"
            style={{ backgroundColor: 'rgba(10, 17, 26, 0.88)' }}
          >
            <button
              type="button"
              onClick={() => switchTab('home')}
              className={`flex cursor-pointer items-center gap-2 rounded-md px-3 py-2.5 text-left text-xs font-bold transition-colors whitespace-nowrap ${
                tab === 'home'
                  ? 'bg-[#f59e0b] text-[#0d141b]'
                  : 'text-white/80 hover:bg-white/10 hover:text-white'
              }`}
            >
              <Flame className="h-4 w-4" />
              <span>Sảnh chờ</span>
            </button>
            <button
              type="button"
              onClick={() => switchTab('characters')}
              data-testid="tab-characters"
              className={`flex cursor-pointer items-center gap-2 rounded-md px-3 py-2.5 text-left text-xs font-bold transition-colors whitespace-nowrap ${
                tab === 'characters'
                  ? 'bg-[#f59e0b] text-[#0d141b]'
                  : 'text-white/80 hover:bg-white/10 hover:text-white'
              }`}
            >
              <Users className="h-4 w-4" />
              <span>Nhân vật</span>
            </button>
            <button
              type="button"
              onClick={() => switchTab('armory')}
              data-testid="tab-armory"
              className={`flex cursor-pointer items-center gap-2 rounded-md px-3 py-2.5 text-left text-xs font-bold transition-colors whitespace-nowrap ${
                tab === 'armory'
                  ? 'bg-[#f59e0b] text-[#0d141b]'
                  : 'text-white/80 hover:bg-white/10 hover:text-white'
              }`}
            >
              <Swords className="h-4 w-4" />
              <span>Kho súng</span>
            </button>
          </nav>

          {/* Expandable Character Drawer */}
          {tab === 'characters' && (
            <div
              className="w-[260px] sm:w-[300px] max-h-[62vh] overflow-y-auto rounded-lg border border-white/20 p-3 shadow-2xl"
              style={{ backgroundColor: 'rgba(10, 17, 26, 0.94)' }}
            >
              <div className="mb-2.5 flex items-center justify-between">
                <h2 className="font-display text-base font-bold tracking-wide text-white">
                  Chọn Nhân Vật
                </h2>
                <span className="text-[11px] font-semibold text-amber-300">Kỹ năng riêng</span>
              </div>
              <div className="flex flex-col gap-2">
                {CHARACTERS.map((char) => {
                  const selected = char.id === snap.selectedCharacterId;
                  return (
                    <button
                      key={char.id}
                      type="button"
                      onClick={() => onSelectCharacter(char.id)}
                      className={`cursor-pointer rounded-md border p-2.5 text-left transition-colors ${
                        selected
                          ? 'border-[#f59e0b] bg-[#f59e0b]/15'
                          : 'border-white/15 bg-white/5 hover:border-white/35'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <CharacterIcon id={char.id} className="h-4 w-4 text-[#fde047]" />
                          <span className="font-display text-sm font-bold text-white">
                            {char.name}
                          </span>
                        </div>
                        <span className="text-[10px] font-bold text-sky-300 whitespace-nowrap">
                          {char.skill.cooldown}s
                        </span>
                      </div>
                      <div className="mt-1 text-xs font-semibold text-[#fde047]">
                        {char.skill.name}
                      </div>
                      <p className="mt-0.5 text-[11px] leading-snug text-white/75">
                        {char.skill.shortDesc}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Expandable Free Fire Evo Weapon Lab Drawer */}
          {tab === 'armory' && (
            <div
              className="w-[260px] sm:w-[308px] max-h-[66vh] overflow-y-auto rounded-lg border border-white/20 p-3 shadow-2xl"
              style={{ backgroundColor: 'rgba(10, 17, 26, 0.94)' }}
            >
              <div className="mb-2 flex items-center justify-between">
                <h2 className="font-display text-base font-bold tracking-wide text-white">
                  Kho Súng Tiến Hóa
                </h2>
                <span className="text-[10px] font-bold text-[#fde047]">Kéo để xoay 360°</span>
              </div>

              {/* Preview Level Selector (Lv1 - Lv4) */}
              <div className="mb-2.5 flex items-center justify-between gap-1 rounded-md border border-white/15 bg-black/40 p-1">
                <span className="pl-1.5 text-[10px] font-bold text-white/70 whitespace-nowrap">
                  Xem thử
                </span>
                <div className="flex items-center gap-1">
                  {[1, 2, 3, 4].map((lv) => {
                    const ownedLv = snap.profile.skinLevels[selectedWeapon] ?? 1;
                    const active = activeSkinLv === lv;
                    return (
                      <button
                        key={lv}
                        type="button"
                        data-testid={`preview-lv-${lv}`}
                        onClick={() => handlePreviewLv(lv === ownedLv ? null : lv)}
                        className={`cursor-pointer rounded px-2 py-0.5 text-[10px] font-bold transition-colors whitespace-nowrap ${
                          active
                            ? 'text-[#0d141b]'
                            : 'bg-white/10 text-white/75 hover:bg-white/20'
                        }`}
                        style={active ? { backgroundColor: activeSkinDef.uiAccent } : undefined}
                      >
                        Lv{lv}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Free Skin Variant Selector (especially rich for MP40 SMG & AK47 AR!) */}
              {selectedWeaponSkins.length > 1 && (
                <div className="mb-2.5 rounded-md border border-white/15 bg-black/40 p-2">
                  <div className="mb-1.5 flex items-center justify-between">
                    <span className="text-[10px] font-bold tracking-wide text-white/80">
                      Chọn skin ({selectedWeaponSkins.length} mẫu miễn phí)
                    </span>
                    <span className="text-[10px] font-bold" style={{ color: activeSkinDef.uiAccent }}>
                      {activeSkinDef.shortTitle}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {selectedWeaponSkins.map((sk) => {
                      const isEquipped = activeSkinDef.id === sk.id;
                      return (
                        <button
                          key={sk.id}
                          type="button"
                          data-testid={`equip-skin-${sk.id}`}
                          onClick={() => onEquipSkin(selectedWeapon, sk.id)}
                          className={`flex cursor-pointer items-center gap-1 rounded border px-2 py-1 text-[10px] font-bold transition-colors whitespace-nowrap ${
                            isEquipped
                              ? 'bg-white/15 text-white'
                              : 'border-white/15 bg-white/5 text-white/75 hover:border-white/35 hover:text-white'
                          }`}
                          style={isEquipped ? { borderColor: sk.uiAccent } : undefined}
                        >
                          <span
                            className="h-2.5 w-2.5 rounded-full border border-white/40"
                            style={{ backgroundColor: sk.uiAccent }}
                          />
                          <span>{sk.shortTitle}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="flex flex-col gap-2">
                {WEAPON_IDS.map((wid) => {
                  const def = getEquippedSkinDef(snap.profile, wid);
                  const lv = snap.profile.skinLevels[wid] ?? 1;
                  const spec = def.levels[Math.max(0, Math.min(def.levels.length - 1, lv - 1))];
                  const nextCost = getNextSkinUpgradeCost(wid, lv);
                  const nextSpec = nextCost !== null ? def.levels[Math.min(def.levels.length - 1, lv)] : null;
                  const canAfford = nextCost !== null && snap.profile.gold >= nextCost;
                  const isPreview = selectedWeapon === wid;

                  return (
                    <div
                      key={wid}
                      onClick={() => handleSelectWeapon(wid)}
                      className={`cursor-pointer rounded-md border p-2.5 transition-colors ${
                        isPreview
                          ? 'bg-white/10'
                          : 'border-white/15 bg-white/5 hover:border-white/30'
                      }`}
                      style={isPreview ? { borderColor: def.uiAccent } : undefined}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <span
                            className="h-2.5 w-2.5 rounded-full"
                            style={{ backgroundColor: def.uiAccent }}
                          />
                          <span className="font-display text-sm font-bold text-white">
                            {def.name}
                          </span>
                        </div>
                        <span
                          className="rounded px-1.5 py-0.5 text-[10px] font-bold text-white whitespace-nowrap"
                          style={{ backgroundColor: 'rgba(255,255,255,0.12)' }}
                        >
                          Cấp {lv}/4
                        </span>
                      </div>

                      {/* Evo Level Bar */}
                      <div className="mt-1.5 grid grid-cols-4 gap-1">
                        {[1, 2, 3, 4].map((step) => (
                          <div
                            key={step}
                            className="h-1.5 rounded-sm"
                            style={{
                              backgroundColor:
                                step <= lv ? def.uiAccent : 'rgba(255,255,255,0.14)',
                            }}
                          />
                        ))}
                      </div>

                      <div className="mt-1.5 text-[10px] font-semibold text-amber-200">
                        {spec.perkLabel}
                      </div>

                      {/* Upgrade Action */}
                      <div className="mt-2 flex items-center justify-between gap-2">
                        <span className="text-[10px] text-white/65 truncate">
                          {nextSpec ? `Lên Cấp ${lv + 1}: ${nextSpec.perkTags.slice(0, 2).join(' · ')}` : 'Đã mở full đặc quyền'}
                        </span>
                        {nextCost !== null ? (
                          <button
                            type="button"
                            disabled={!canAfford}
                            onClick={(e) => {
                              e.stopPropagation();
                              onUpgradeSkin(wid);
                            }}
                            data-testid={`upgrade-${wid}`}
                            className={`flex items-center gap-1 rounded px-2.5 py-1 text-[11px] font-bold transition-colors whitespace-nowrap ${
                              canAfford
                                ? 'cursor-pointer bg-[#f59e0b] text-[#0d141b] hover:bg-[#fbbf24]'
                                : 'cursor-not-allowed bg-white/10 text-white/40'
                            }`}
                          >
                            <Sparkles className="h-3 w-3" />
                            <span>Nâng ({nextCost})</span>
                          </button>
                        ) : (
                          <span className="rounded bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-300 whitespace-nowrap">
                            MAX
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Right Side Brand Mark OR Active Evo Gun Spec Card */}
        {tab === 'armory' ? (
          <div
            className="hidden md:flex flex-col items-end self-start mt-1 max-w-[295px] rounded-lg border p-3 text-right shadow-2xl pointer-events-none"
            style={{
              backgroundColor: 'rgba(10, 17, 26, 0.88)',
              borderColor: activeSkinDef.uiAccent,
            }}
          >
            <span
              className="text-[10px] font-bold tracking-[0.2em] uppercase"
              style={{ color: activeSkinDef.uiAccent }}
            >
              Súng Tiến Hóa · Cấp {activeSkinLv}/4
            </span>
            <h2 className="font-display text-2xl font-bold leading-tight text-white">
              {activeSkinDef.name}
            </h2>
            <p className="mt-1 text-[11px] text-amber-200 font-semibold">
              {activeSkinSpec.perkLabel}
            </p>
            <div className="mt-2.5 flex flex-wrap justify-end gap-1.5">
              {activeSkinSpec.perkTags.map((tag) => (
                <span
                  key={tag}
                  className="rounded px-2 py-0.5 text-[10px] font-bold text-white border border-white/20"
                  style={{ backgroundColor: 'rgba(255,255,255,0.08)' }}
                >
                  {tag}
                </span>
              ))}
            </div>
            {previewLevel !== null && (
              <div className="mt-2 text-[10px] text-sky-300 font-semibold">
                Đang xem thử hiệu ứng Cấp {previewLevel}
              </div>
            )}
          </div>
        ) : (
          <div className="hidden md:flex flex-col items-end self-start mt-1 text-right pointer-events-none">
            <div className="text-[11px] font-bold tracking-[0.26em] text-[#fde047] hud-shadow uppercase">
              Đảo Sinh Tồn 3D
            </div>
            <h1 className="font-display text-5xl font-bold leading-none tracking-wider text-white hud-stroke">
              LỬA TỰ DO
            </h1>
            <div className="mt-1.5 text-xs font-semibold text-white/90 hud-shadow">
              {activeChar.name} · {activeChar.skill.name}
            </div>
          </div>
        )}
      </div>

      {/* BOTTOM BAR: Controls Hint (left) + Launch Cluster (right) */}
      <div className="relative z-10 flex flex-col-reverse sm:flex-row sm:items-end justify-between gap-3">
        <p
          className="inline-block w-fit rounded px-2.5 py-1 text-[11px] font-medium text-white/90"
          style={{ backgroundColor: 'rgba(10, 17, 26, 0.72)' }}
        >
          WASD di chuyển · Chuột bắn · Phải ngắm · E kỹ năng · V nhặt/đổi súng · G bom keo · F cứu thương · R nạp đạn
        </p>

        {/* Bottom-Right Mode + Difficulty + Start CTA */}
        <div
          className="pointer-events-auto flex flex-col items-stretch sm:items-end gap-2 rounded-lg border border-white/20 p-3 shadow-2xl"
          style={{ backgroundColor: 'rgba(10, 17, 26, 0.9)' }}
        >
          {/* Mode Selector: Sinh Tồn vs Đối Kháng */}
          <div className="grid grid-cols-2 gap-1.5 w-full sm:w-[270px]">
            <button
              type="button"
              onClick={() => onSetMode('survival')}
              data-testid="mode-survival"
              className={`cursor-pointer rounded-md border px-2.5 py-2 text-center transition-colors ${
                snap.mode === 'survival'
                  ? 'border-[#fde047] bg-[#f59e0b]/25 text-[#fde047]'
                  : 'border-white/15 bg-white/5 text-white/80 hover:border-white/35'
              }`}
            >
              <div className="font-display text-xs font-bold whitespace-nowrap">SINH TỒN</div>
              <div className="text-[10px] text-white/70 whitespace-nowrap">12 người · Vòng bo</div>
            </button>
            <button
              type="button"
              onClick={() => onSetMode('clash')}
              data-testid="mode-clash"
              className={`cursor-pointer rounded-md border px-2.5 py-2 text-center transition-colors ${
                snap.mode === 'clash'
                  ? 'border-[#38bdf8] bg-[#0284c7]/30 text-sky-200'
                  : 'border-white/15 bg-white/5 text-white/80 hover:border-white/35'
              }`}
            >
              <div className="font-display text-xs font-bold whitespace-nowrap">ĐỐI KHÁNG</div>
              <div className="text-[10px] text-white/70 whitespace-nowrap">4v4 · Chạm 3 thắng</div>
            </button>
          </div>

          {/* Difficulty + Primary Start */}
          <div className="flex items-center gap-2 w-full sm:w-[270px]">
            <div className="flex rounded-md border border-white/15 p-0.5 bg-white/5">
              <button
                type="button"
                onClick={() => onSetDifficulty('normal')}
                className={`cursor-pointer rounded px-2 py-1.5 text-[11px] font-bold transition-colors whitespace-nowrap ${
                  snap.difficulty === 'normal'
                    ? 'bg-white/20 text-white'
                    : 'text-white/60 hover:text-white'
                }`}
              >
                Thường
              </button>
              <button
                type="button"
                onClick={() => onSetDifficulty('hard')}
                className={`cursor-pointer rounded px-2 py-1.5 text-[11px] font-bold transition-colors whitespace-nowrap ${
                  snap.difficulty === 'hard'
                    ? 'bg-red-500/80 text-white'
                    : 'text-white/60 hover:text-white'
                }`}
              >
                Cao thủ
              </button>
            </div>

            <button
              type="button"
              data-start="true"
              onClick={onStart}
              className="font-display flex-1 cursor-pointer rounded-md border-2 border-[#fef08a] bg-[#f59e0b] py-2.5 text-lg font-bold tracking-wider text-[#0d141b] shadow-lg transition-colors hover:bg-[#fbbf24] whitespace-nowrap"
            >
              BẮT ĐẦU
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
