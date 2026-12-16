import { useEffect, useRef, useState } from 'react';
import { cellAt, getBabbo, getTrack } from '../engine';
import type { GameState, TrackCell } from '../engine';
import { Token } from './common';

function CellMark({ cell }: { cell: TrackCell }) {
  if (cell.kind === 'arrow') {
    const up = (cell.value ?? 0) > 0;
    return (
      <span className={`mark ${up ? 'mark-up' : 'mark-down'}`} title={up ? `Scorciatoia: avanzi di ${cell.value}` : `Fila alla cassa: torni indietro di ${-(cell.value ?? 0)}`}>
        <svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true">
          {up ? <path d="M10 3l6 8h-4v6H8v-6H4z" /> : <path d="M10 17l6-8h-4V3H8v6H4z" />}
        </svg>
        <span className="mark-val">{up ? `+${cell.value}` : `${cell.value}`}</span>
      </span>
    );
  }
  if (cell.kind === 'trip') {
    return (
      <span className="mark mark-trip" title="Pozzanghera: chi si ferma qui inciampa">
        <svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true">
          <ellipse cx="10" cy="14" rx="8" ry="3.5" />
          <path d="M10 2c2 3 3.5 5 3.5 6.5a3.5 3.5 0 0 1-7 0C6.5 7 8 5 10 2z" />
        </svg>
        <span className="mark-txt">inciampo</span>
      </span>
    );
  }
  if (cell.kind === 'star') {
    return (
      <span className="mark mark-star" title="Bancarella dei premi: +1 punto a chi si ferma qui">
        <svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true">
          <path d="M10 1.8l2.5 5.3 5.8.7-4.3 4 1.1 5.8L10 14.8l-5.1 2.8L6 11.8l-4.3-4 5.8-.7z" />
        </svg>
        <span className="mark-txt">+1 pt</span>
      </span>
    );
  }
  return null;
}

export function Board({ game, activeId, movedId }: { game: GameState; activeId: string | null; movedId: string | null }) {
  const rc = game.race;
  const ref = useRef<HTMLDivElement>(null);
  const [cols, setCols] = useState(6);
  // Su telefono caselle piccole e pedine accavallate, così la pista intera sta nello schermo.
  const [compact, setCompact] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      const w = el.clientWidth;
      // Telefono in orizzontale: poco spazio in altezza, quindi più colonne e meno righe.
      const short = window.matchMedia('(max-height: 500px)').matches;
      const small = w < 600 || short;
      setCompact(small);
      setCols(small ? Math.max(6, Math.min(8, Math.floor(w / (short ? 44 : 50)))) : Math.max(4, Math.min(8, Math.floor(w / 96))));
    };
    measure();
    const boardObserver = new ResizeObserver(measure);
    boardObserver.observe(el);
    window.addEventListener('resize', measure);
    return () => {
      boardObserver.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, []);
  if (!rc) return null;
  const track = getTrack(rc.trackId);
  const byCell = new Map<number, typeof rc.racers>();
  for (const r of rc.racers) {
    if (r.status !== 'active') continue;
    const list = byCell.get(r.pos) ?? [];
    list.push(r);
    byCell.set(r.pos, list);
  }
  const playerById = new Map(game.players.map((p) => [p.id, p]));
  const othersLabel = (all: typeof rc.racers, shown: typeof rc.racers) =>
    all
      .filter((r) => !shown.includes(r))
      .map((r) => `${getBabbo(r.babboId).name} di ${playerById.get(r.ownerId)?.name ?? ''}`)
      .join(', ');
  const cells = track.cells.map((c) => c.index);
  return (
    <div
      className={`board${compact ? ' compact' : ''}`}
      ref={ref}
      style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
      aria-label={`Pista ${track.name}`}
    >
      {cells.map((i) => {
        const row = Math.floor(i / cols);
        const colInRow = i % cols;
        const col = row % 2 === 0 ? colInRow : cols - 1 - colInRow;
        const cell = cellAt(track, i);
        const here = byCell.get(i) ?? [];
        const size = compact ? (here.length <= 2 ? 26 : 24) : here.length <= 3 ? 34 : here.length <= 8 ? 28 : 24;
        // In versione compatta ci stanno 3 pedine: oltre, le prime due (chi gioca per primo) e «+N».
        const shown = compact && here.length > 3 ? [...here].sort((a, b) => Number(b.id === activeId) - Number(a.id === activeId)).slice(0, 2) : here;
        const hidden = here.length - shown.length;
        const isStart = i === 0;
        const isFinish = i === track.finishIndex;
        const dirRight = row % 2 === 0;
        return (
          <div
            key={i}
            className={`cell kind-${cell.kind}${isStart ? ' start' : ''}${isFinish ? ' finish' : ''}${i === track.secondCornerIndex ? ' corner' : ''}${here.length > 8 ? ' crowded' : ''}`}
            style={{ gridRow: row + 1, gridColumn: col + 1 }}
          >
            <span className="cell-num">
              {isStart ? 'Via' : isFinish ? 'Arrivo' : i}
              {!isStart && !isFinish && i % cols === cols - 1 ? <span className="turn-arrow" aria-hidden="true">↓</span> : null}
              {!isFinish && i % cols !== cols - 1 ? (
                <span className="dir" aria-hidden="true">{dirRight ? '›' : '‹'}</span>
              ) : null}
            </span>
            {i === track.secondCornerIndex ? <span className="mark mark-corner" title="Seconda curva: metà pista">metà</span> : null}
            <CellMark cell={cell} />
            <span className="tokens">
              {shown.map((r, k) => {
                const p = playerById.get(r.ownerId);
                const z = compact ? (r.id === activeId ? 20 : shown.length - k) : undefined;
                return p ? <Token key={r.id} racer={r} player={p} size={size} active={r.id === activeId} moved={r.id === movedId} z={z} /> : null;
              })}
              {hidden > 0 ? (
                <span className="more-tokens" role="img" title={othersLabel(here, shown)} aria-label={`e altri ${hidden}: ${othersLabel(here, shown)}`}>
                  +{hidden}
                </span>
              ) : null}
            </span>
          </div>
        );
      })}
    </div>
  );
}
