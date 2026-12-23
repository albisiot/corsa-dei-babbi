import type { ReactNode } from 'react';
import { getBabbo } from '../engine';
import type { BabboDef, Player, RaceRacer } from '../engine';
import { BabboFace } from './Sprite';

export function BabboCard({
  babboId,
  def,
  selected,
  onClick,
  badge,
  compact,
  disabled,
}: {
  babboId: string;
  /** Babbo da mostrare direttamente (libreria o anteprima), invece di cercarlo per id. */
  def?: BabboDef;
  selected?: boolean;
  onClick?: () => void;
  badge?: ReactNode;
  compact?: boolean;
  disabled?: boolean;
}) {
  const b = def ?? getBabbo(babboId);
  const mine = 'custom' in b;
  const body = (
    <>
      <div className="card-face">
        <BabboFace look={b.look} name={b.name} size={compact ? 52 : 68} />
        <span className={`cat cat-${b.category}`}>{b.category}</span>
        {mine ? <span className="mine-tag">creato da te</span> : null}
      </div>
      <div className="card-text">
        <strong className="card-name">{b.name}</strong>
        <span className="card-power">{b.power}</span>
        {!compact ? <span className="card-desc">{b.text}</span> : null}
      </div>
      {badge ? <span className="card-badge">{badge}</span> : null}
    </>
  );
  if (onClick) {
    return (
      <button
        type="button"
        className={`card${selected ? ' selected' : ''}${compact ? ' compact' : ''}`}
        onClick={onClick}
        aria-pressed={selected}
        disabled={disabled}
        title={compact ? `${b.name}: ${b.text}` : undefined}
      >
        {body}
      </button>
    );
  }
  return (
    <div className={`card${compact ? ' compact' : ''}`} title={compact ? `${b.name}: ${b.text}` : undefined}>
      {body}
    </div>
  );
}

const PIPS: Record<number, [number, number][]> = {
  1: [[50, 50]],
  2: [[28, 28], [72, 72]],
  3: [[28, 28], [50, 50], [72, 72]],
  4: [[28, 28], [72, 28], [28, 72], [72, 72]],
  5: [[28, 28], [72, 28], [50, 50], [28, 72], [72, 72]],
  6: [[28, 26], [72, 26], [28, 50], [72, 50], [28, 74], [72, 74]],
};

export function Die({ face, size = 56, rollKey }: { face: number | null; size?: number; rollKey?: string | number }) {
  return (
    <svg key={rollKey} viewBox="0 0 100 100" width={size} height={size} className="die" role="img" aria-label={face ? `Dado: ${face}` : 'Nessun tiro'}>
      <rect x="4" y="4" width="92" height="92" rx="20" className="die-body" />
      {face
        ? (PIPS[face]?.map(([x, y], i) => <circle key={i} cx={x} cy={y} r="9" className="die-pip" />) ?? (
            // Somma di più dadi: oltre il 6 si scrive il numero.
            <text x="50" y="66" textAnchor="middle" fontSize="46" fontWeight="800" className="die-pip">
              {face}
            </text>
          ))
        : <path d="M34 50h32" className="die-dash" />}
    </svg>
  );
}

/** Pausa delle CPU: su telefono resta solo l'icona, per tenere la barra su una riga. */
export function PauseButton({ paused, onToggle }: { paused: boolean; onToggle: () => void }) {
  const label = paused ? 'Riprendi CPU' : 'Pausa CPU';
  return (
    <button type="button" className="ghost light pause" onClick={onToggle} aria-pressed={paused} aria-label={label} title={label}>
      <span aria-hidden="true">{paused ? '▶' : '❚❚'}</span>
      <span className="hide-narrow" aria-hidden="true">
        {' '}
        {label}
      </span>
    </button>
  );
}

export function PlayerTag({ player, cpuMark = true }: { player: Player; cpuMark?: boolean }) {
  return (
    <span className="ptag">
      <span className="dot" style={{ background: player.color }} aria-hidden="true">
        {player.seat}
      </span>
      <span className="pname">{player.name}</span>
      {cpuMark && player.controller === 'bot' ? <span className="cpu">CPU</span> : null}
    </span>
  );
}

export function Token({
  racer,
  player,
  size,
  active,
  moved,
  z,
}: {
  racer: RaceRacer;
  player: Player;
  size: number;
  active?: boolean;
  moved?: boolean;
  /** Ordine di sovrapposizione quando le pedine si accavallano. */
  z?: number;
}) {
  const b = getBabbo(racer.babboId);
  const status = racer.tripped ? ', inciampato' : '';
  return (
    <span
      className={`token${active ? ' active' : ''}${moved ? ' moved' : ''}${racer.tripped ? ' tripped' : ''}`}
      style={{ ['--pc' as string]: player.color, width: size, height: size, zIndex: z }}
      title={`${b.name} di ${player.name}${status}`}
    >
      <BabboFace babboId={racer.babboId} size={size - 6} title={`${b.name} di ${player.name}${status}`} />
      <b className="seat" style={{ background: player.color }}>
        {player.seat}
      </b>
    </span>
  );
}

export function Segmented<T extends string | number>({
  value,
  options,
  onChange,
  label,
  id,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
  label: string;
  id: string;
}) {
  return (
    <div className="seg" role="radiogroup" aria-label={label} id={id}>
      {options.map((o) => (
        <button
          key={String(o.value)}
          type="button"
          role="radio"
          aria-checked={o.value === value}
          className={o.value === value ? 'on' : ''}
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
