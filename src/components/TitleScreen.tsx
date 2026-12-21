import { Crosshair, HeartPulse, Shield, Zap } from 'lucide-react';
import { CHARACTERS, type CharacterId } from '../game/characters';
import type { DifficultyMode, SavedStats } from '../game/types';

interface TitleScreenProps {
  bestStats: SavedStats;
  difficulty: DifficultyMode;
  selectedCharacterId: CharacterId;
  onSelectCharacter: (id: CharacterId) => void;
  onSelectDifficulty: (mode: DifficultyMode) => void;
  onStart: () => void;
}

function CharacterIcon({ id, color }: { id: CharacterId; color: string }) {
  if (id === 'flash') return <Zap size={16} style={{ color }} />;
  if (id === 'medic') return <HeartPulse size={16} style={{ color }} />;
  if (id === 'iron') return <Shield size={16} style={{ color }} />;
  return <Crosshair size={16} style={{ color }} />;
}

export function TitleScreen({
  bestStats,
  difficulty,
  selectedCharacterId,
  onSelectCharacter,
  onSelectDifficulty,
  onStart,
}: TitleScreenProps) {
  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-6 sm:p-10">
      {/* Upper-left lockup anchored in calm sky/ocean negative space */}
      <div className="pointer-events-auto max-w-md pt-2 sm:pt-4">
        {/* Custom SVG emblem lockup matching tropical combat world */}
        <svg
          viewBox="0 0 380 120"
          className="w-[290px] sm:w-[360px] h-auto drop-shadow-[0_6px_18px_rgba(0,0,0,0.55)]"
          role="img"
          aria-label="Lửa Tự Do"
        >
          {/* Tactical shield & crosshair emblem */}
          <polygon
            points="14,18 46,10 78,18 72,64 46,84 20,64"
            fill="#141c24"
            stroke="#f59e0b"
            strokeWidth="3.5"
          />
          <path
            d="M46 25 C55 37 61 44 59 55 C57 65 49 69 46 69 C43 69 35 65 33 55 C31 44 37 37 46 25 Z"
            fill="#f59e0b"
          />
          <path
            d="M46 40 C50 47 52 51 51 57 C50 61 47 63 46 63 C45 63 42 61 41 57 C40 51 42 47 46 40 Z"
            fill="#fef08a"
          />
          {/* Wordmark */}
          <text
            x="92"
            y="56"
            fill="#ffffff"
            stroke="#0e161d"
            strokeWidth="6"
            paintOrder="stroke fill"
            fontFamily="Chakra Petch, sans-serif"
            fontWeight="700"
            fontSize="44"
            letterSpacing="1.5"
          >
            LỬA TỰ DO
          </text>
          <rect x="93" y="68" width="228" height="4" fill="#f59e0b" rx="2" />
          <text
            x="94"
            y="90"
            fill="#fde68a"
            stroke="#0e161d"
            strokeWidth="3.5"
            paintOrder="stroke fill"
            fontFamily="Be Vietnam Pro, sans-serif"
            fontWeight="700"
            fontSize="14"
            letterSpacing="2.2"
          >
            ĐẢO SINH TỒN 3D
          </text>
        </svg>

        {/* Compact difficulty selector */}
        <div className="mt-5 flex items-center gap-2">
          <div
            className="inline-flex rounded-md p-1"
            style={{ backgroundColor: 'rgba(12, 20, 28, 0.82)', border: '1px solid rgba(255,255,255,0.16)' }}
          >
            <button
              type="button"
              onClick={() => onSelectDifficulty('normal')}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                difficulty === 'normal'
                  ? 'bg-[#f59e0b] text-[#0f172a]'
                  : 'text-white/80 hover:text-white'
              }`}
            >
              Chế độ Thường
            </button>
            <button
              type="button"
              onClick={() => onSelectDifficulty('hard')}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                difficulty === 'hard'
                  ? 'bg-[#ef4444] text-white'
                  : 'text-white/80 hover:text-white'
              }`}
            >
              Cao thủ
            </button>
          </div>
        </div>

        {/* Compact character roster selector */}
        <div className="mt-4 grid grid-cols-2 gap-1.5 w-[290px] sm:w-[348px]" role="radiogroup" aria-label="Chọn nhân vật">
          {CHARACTERS.map((char) => {
            const active = char.id === selectedCharacterId;
            return (
              <button
                key={char.id}
                type="button"
                role="radio"
                aria-checked={active}
                data-character={char.id}
                onClick={() => onSelectCharacter(char.id)}
                className="flex flex-col items-start gap-0.5 rounded-md px-2.5 py-2 text-left transition-colors cursor-pointer"
                style={{
                  backgroundColor: active ? 'rgba(22, 33, 44, 0.94)' : 'rgba(12, 20, 28, 0.78)',
                  border: active ? `2px solid ${char.skill.accentHex}` : '1px solid rgba(255,255,255,0.16)',
                }}
              >
                <div className="flex w-full items-center gap-1.5">
                  <CharacterIcon id={char.id} color={char.skill.accentHex} />
                  <span className="font-display text-sm font-bold text-white whitespace-nowrap">{char.name}</span>
                </div>
                <span className="text-[11px] font-semibold" style={{ color: char.skill.accentHex }}>
                  {char.skill.name}
                </span>
                <span className="text-[10px] text-white/80 whitespace-nowrap">
                  {char.skill.shortDesc} · {char.skill.cooldown}s
                </span>
              </button>
            );
          })}
        </div>

        {/* Primary CTA */}
        <div className="mt-4 flex flex-col items-start gap-2.5">
          <button
            type="button"
            data-start="true"
            onClick={onStart}
            className="font-display cursor-pointer rounded-md border-2 border-[#fef08a] bg-[#f59e0b] px-9 py-3.5 text-xl font-bold tracking-wide text-[#0d141b] shadow-[0_8px_24px_rgba(0,0,0,0.45)] transition-transform duration-150 hover:scale-[1.03] active:scale-[0.98] whitespace-nowrap"
          >
            Bắt đầu nhảy dù
          </button>

          {bestStats.matchesPlayed > 0 && (
            <div className="flex items-center gap-3 text-xs font-semibold text-white/95 hud-shadow font-num">
              <span>BOOYAH: {bestStats.totalBooyahs}</span>
              <span aria-hidden="true" className="text-white/50">·</span>
              <span>Hạ: {bestStats.totalKills}</span>
              <span aria-hidden="true" className="text-white/50">·</span>
              <span>Kỷ lục: {bestStats.bestScore}</span>
            </div>
          )}
        </div>
      </div>

      {/* Flat single-line control hint in bottom safe margin with contrast backing */}
      <div className="flex items-center justify-center sm:justify-start">
        <span
          className="rounded px-3 py-1.5 text-xs font-medium text-white/95"
          style={{ backgroundColor: 'rgba(10, 18, 26, 0.78)' }}
        >
          WASD Di chuyển · Shift Chạy · Space Nhảy · Chuột trái Bắn · Chuột phải Ngắm · E Kỹ năng · G Bom keo · F Hồi máu · R Nạp đạn · Esc Tạm dừng
        </span>
      </div>
    </div>
  );
}
