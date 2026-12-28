import React, { useState } from 'react';
import { getPokemonArtworkUrl, RACERS, type RacerId } from '@magic-athlete-pokemon/shared';

interface RacerCardProps {
  racerId: RacerId;
  compact?: boolean;
  selected?: boolean;
  disabled?: boolean;
  badgeText?: string;
  onClick?: () => void;
  onInspect?: () => void;
}

const TYPE_COLORS: Record<string, string> = {
  Electric: '#F59E0B',
  Psychic: '#EC4899',
  Fire: '#EF4444',
  Water: '#3B82F6',
  Grass: '#22C55E',
  Ice: '#38BDF8',
  Fighting: '#DC2626',
  Poison: '#9333EA',
  Ground: '#D97706',
  Bug: '#84CC16',
  Rock: '#B45309',
  Ghost: '#6D28D9',
  Dragon: '#4F46E5',
  Dark: '#334155',
  Steel: '#64748B',
  Fairy: '#F472B6',
  Normal: '#94A3B8',
};

export const RacerCard: React.FC<RacerCardProps> = ({
  racerId,
  compact = false,
  selected = false,
  disabled = false,
  badgeText,
  onClick,
  onInspect,
}) => {
  const racer = RACERS[racerId];
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <div
      role={onClick ? 'button' : undefined}
      tabIndex={onClick && !disabled ? 0 : undefined}
      onClick={() => {
        if (!disabled) onClick?.();
      }}
      onKeyDown={(e) => {
        if (!disabled && onClick && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault();
          onClick();
        }
      }}
      style={{ backgroundColor: racer.accent }}
      className={[
        'relative flex flex-col rounded-2xl border-[3px] border-slate-950 p-2 text-left transition-all select-none',
        selected
          ? 'ring-4 ring-yellow-300 -translate-y-1 shadow-[6px_6px_0px_#0f172a]'
          : 'shadow-[4px_4px_0px_#0f172a]',
        onClick && !disabled ? 'cursor-pointer hover:-translate-y-1 hover:shadow-[6px_6px_0px_#0f172a]' : '',
        disabled ? 'opacity-50 cursor-not-allowed' : '',
        compact ? 'w-full' : 'w-full max-w-[260px]',
      ].join(' ')}
    >
      {/* Top Name Banner */}
      <div className="flex items-center justify-between gap-1 px-1 pb-1">
        <span
          className={`font-display font-black tracking-tight text-slate-950 leading-tight truncate ${
            compact ? 'text-xs' : 'text-base'
          }`}
        >
          {racer.name}
        </span>
        {badgeText ? (
          <span className="shrink-0 rounded-full bg-slate-950 px-2 py-0.5 text-[10px] font-bold text-yellow-300">
            {badgeText}
          </span>
        ) : onInspect ? (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onInspect();
            }}
            className="shrink-0 rounded-md bg-slate-950/85 px-1.5 py-0.5 text-[10px] font-bold text-white hover:bg-slate-950"
            title="Zoom card"
          >
            🔍
          </button>
        ) : null}
      </div>

      {/* Rounded Artwork Window */}
      <div
        className={`relative flex items-center justify-center rounded-xl border-[2.5px] border-slate-950 bg-[#FFFDF7] overflow-hidden ${
          compact ? 'h-24' : 'h-40'
        }`}
      >
        {!imgFailed ? (
          <img
            src={getPokemonArtworkUrl(racer.dexNumber)}
            alt={racer.name}
            loading="lazy"
            onError={() => setImgFailed(true)}
            className={`object-contain drop-shadow-md ${compact ? 'h-20 w-20' : 'h-36 w-36'}`}
          />
        ) : (
          <span className={compact ? 'text-4xl' : 'text-6xl'}>{racer.badge}</span>
        )}

        {/* Elemental Type Pills */}
        <div className="absolute bottom-1 left-1.5 flex gap-1">
          {racer.pokemonTypes.map((t) => (
            <span
              key={t}
              style={{ backgroundColor: TYPE_COLORS[t] ?? '#475569' }}
              className="rounded-full border border-slate-950 px-1.5 py-0.2 text-[9px] font-extrabold uppercase text-white shadow-sm"
            >
              {t}
            </span>
          ))}
        </div>
      </div>

      {/* Ability Title Box */}
      <div className="mt-1.5 rounded-lg border-2 border-slate-950 bg-white px-2 py-1 text-center">
        <div
          className={`font-display font-black uppercase tracking-wide text-slate-950 ${
            compact ? 'text-[10px]' : 'text-xs'
          }`}
        >
          {racer.powerTitle}
        </div>
      </div>

      {/* Rules Text Box */}
      <div className="mt-1 flex-1 rounded-lg border-2 border-slate-950 bg-white/95 px-2 py-1.5">
        <p
          className={`font-semibold text-slate-900 leading-snug ${
            compact ? 'text-[10px] line-clamp-3' : 'text-xs'
          }`}
        >
          {racer.powerText}
        </p>
        {!compact && racer.bio && (
          <p className="mt-1.5 border-t border-slate-200 pt-1 text-[10px] italic text-slate-500">
            “{racer.bio}”
          </p>
        )}
      </div>
    </div>
  );
};
