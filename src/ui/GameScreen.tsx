import { useEffect, useMemo, useState } from 'react';
import {
  applyCommand,
  botCommand,
  getBabbo,
  getTrack,
  pendingPlayers,
  placePoints,
  placesFor,
  playerTotal,
  racersPerRace,
  standings,
} from '../engine';
import type { Command, GameState, Player } from '../engine';
import { BOT_DELAY } from '../persistence/storage';
import type { BotSpeed, Settings } from '../persistence/storage';
import { Board } from './Board';
import { BabboCard, Die, PauseButton, PlayerTag, Segmented, Token } from './common';
import { BabboFace } from './Sprite';

export type Dispatch = (cmd: Command) => void;

function usePlayer(game: GameState) {
  return useMemo(() => {
    const m = new Map(game.players.map((p) => [p.id, p]));
    return (id: string) => m.get(id) as Player;
  }, [game.players]);
}

export function GameScreen({
  game,
  setGame,
  settings,
  setSettings,
  onExit,
  onRematch,
}: {
  game: GameState;
  setGame: (g: GameState) => void;
  settings: Settings;
  setSettings: (s: Settings) => void;
  onExit: () => void;
  onRematch: () => void;
}) {
  const [paused, setPaused] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const dispatch: Dispatch = (cmd) => {
    const res = applyCommand(game, cmd);
    if (res.ok) {
      setError(null);
      setGame(res.state);
    } else {
      setError(res.error ?? 'Azione non valida');
    }
  };

  // Le CPU usano la stessa API dei giocatori umani.
  useEffect(() => {
    if (paused) return;
    let cmd: Command | null = null;
    for (const pid of pendingPlayers(game)) {
      cmd = botCommand(game, pid);
      if (cmd) break;
    }
    if (!cmd) return;
    const delay = game.phase === 'selection' ? 120 : game.phase === 'draft' ? Math.min(450, BOT_DELAY[settings.botSpeed]) : BOT_DELAY[settings.botSpeed];
    const command = cmd;
    const t = window.setTimeout(() => {
      const res = applyCommand(game, command);
      if (res.ok) setGame(res.state);
    }, delay);
    return () => window.clearTimeout(t);
  }, [game, paused, settings.botSpeed, setGame]);

  const phaseLabel: Record<GameState['phase'], string> = {
    draft: 'Draft',
    selection: `Scelta per la gara ${game.raceIndex + 1}`,
    racing: `Gara ${game.raceIndex + 1} di ${game.config.racesCount}`,
    raceResults: `Fine gara ${game.raceIndex + 1}`,
    gameResults: 'Classifica finale',
  };

  return (
    <div className="game">
      <header className="topbar">
        <button type="button" className="ghost light" onClick={onExit}>
          ← Menu
        </button>
        <strong className="brand hide-narrow">Corsa dei Babbi</strong>
        <span className="phase">{phaseLabel[game.phase]}</span>
        <div className="topbar-tools">
          <Segmented
            id="speed-live"
            label="Velocità CPU"
            value={settings.botSpeed}
            onChange={(v: BotSpeed) => setSettings({ ...settings, botSpeed: v })}
            options={[
              { value: 'lento', label: 'Lenta' },
              { value: 'normale', label: 'Normale' },
              { value: 'veloce', label: 'Veloce' },
              { value: 'istantaneo', label: 'Subito' },
            ]}
          />
          <PauseButton paused={paused} onToggle={() => setPaused((p) => !p)} />
        </div>
      </header>
      {error ? (
        <p className="toast" role="alert">
          {error}
        </p>
      ) : null}
      {game.phase === 'draft' ? <Draft game={game} dispatch={dispatch} /> : null}
      {game.phase === 'selection' ? <Selection game={game} dispatch={dispatch} secret={settings.secretSelection} /> : null}
      {game.phase === 'racing' ? <Race game={game} dispatch={dispatch} paused={paused} /> : null}
      {game.phase === 'raceResults' ? <RaceResults game={game} dispatch={dispatch} /> : null}
      {game.phase === 'gameResults' ? <GameResults game={game} onExit={onExit} onRematch={onRematch} /> : null}
    </div>
  );
}

// ---------------- Draft ----------------

function Draft({ game, dispatch }: { game: GameState; dispatch: Dispatch }) {
  const d = game.draft;
  const player = usePlayer(game);
  const [selected, setSelected] = useState<string | null>(null);
  if (!d) return null;
  const pickerId = d.order[d.pickIndex];
  const picker = player(pickerId);
  const human = picker.controller === 'human';
  const upcoming = d.order.slice(d.pickIndex, d.pickIndex + 16);
  const chosen = d.market.find((c) => c.id === selected);
  return (
    <main className="band draft">
      <div className="wrap">
        <div className="phase-head">
          <h1>
            Draft · ondata {d.wave + 1} di {d.totalWaves}
          </h1>
          <p>
            Sceglie <PlayerTag player={picker} />
            {human ? ': tocca un Babbo e reclutalo.' : ' …'}
          </p>
          <ol className="pick-order" aria-label="Prossime scelte">
            {upcoming.map((pid, i) => {
              const p = player(pid);
              return (
                <li key={i} className={i === 0 ? 'now' : ''} style={{ ['--pc' as string]: p.color }} title={p.name}>
                  {p.seat}
                </li>
              );
            })}
          </ol>
        </div>
        <div className="cards market">
          {d.market.map((c) => (
            <BabboCard
              key={c.id}
              babboId={c.babboId}
              selected={selected === c.id}
              onClick={human ? () => setSelected(c.id) : undefined}
            />
          ))}
        </div>
        {human ? (
          <div className="sticky-action">
            <button
              type="button"
              className="primary big"
              disabled={!chosen}
              onClick={() => {
                if (!chosen) return;
                dispatch({ type: 'DRAFT_PICK', playerId: pickerId, cardId: chosen.id });
                setSelected(null);
              }}
            >
              {chosen ? `Recluta ${getBabbo(chosen.babboId).name}` : 'Scegli un Babbo'}
            </button>
          </div>
        ) : null}
        <section className="panel rosters">
          <h2>Squadre</h2>
          <ul>
            {game.players.map((p) => (
              <li key={p.id}>
                <PlayerTag player={p} />
                <span className="mini-faces">
                  {p.hand.map((c) => (
                    <BabboFace key={c.id} babboId={c.babboId} size={30} title={getBabbo(c.babboId).name} />
                  ))}
                </span>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </main>
  );
}

// ---------------- Selezione pre-gara ----------------

function Selection({ game, dispatch, secret }: { game: GameState; dispatch: Dispatch; secret: boolean }) {
  const player = usePlayer(game);
  const [revealedFor, setRevealedFor] = useState<string | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const sel = game.selection;
  if (!sel) return null;
  const rpr = racersPerRace(game.players.length, game.config.doubleRacers);
  const pending = pendingPlayers(game);
  const humansPending = pending.filter((id) => player(id).controller === 'human');
  const totalHumans = game.players.filter((p) => p.controller === 'human').length;
  const track = getTrack(game.config.trackIds[game.raceIndex]);
  const prizes = placePoints(game.raceIndex, game.config.racesCount, placesFor(game.players.length * rpr + (game.reruns?.length ?? 0)));
  const current = humansPending[0] ?? null;
  const needPass = secret && totalHumans > 1 && current !== null && revealedFor !== current;

  const info = (
    <div className="race-info">
      <h2>
        Gara {game.raceIndex + 1} di {game.config.racesCount}: {track.name}
      </h2>
      <p>{track.description}</p>
      <p className="prizes">
        {prizes.map((p, i) => (
          <span key={i} className="prize">
            {i + 1}° <b>{p}</b> pt
          </span>
        ))}
      </p>
    </div>
  );

  if (!current) {
    return (
      <main className="band selection">
        <div className="wrap">
          {info}
          <p className="waiting">Le CPU stanno scegliendo i loro Babbi…</p>
        </div>
      </main>
    );
  }
  const me = player(current);
  if (needPass) {
    return (
      <main className="band selection pass">
        <div className="wrap center">
          {info}
          <div className="pass-card" style={{ ['--pc' as string]: me.color }}>
            <p>Passa il dispositivo a</p>
            <h1>{me.name}</h1>
            <p className="hint">Gli altri non guardino: la scelta resta segreta fino alla partenza.</p>
            <button
              type="button"
              className="primary big"
              onClick={() => {
                setRevealedFor(current);
                setPicked([]);
              }}
            >
              Sono {me.name}: mostra la mia squadra
            </button>
          </div>
          <Ready game={game} />
        </div>
      </main>
    );
  }
  const toggle = (id: string) => {
    setPicked((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= rpr) return [...prev.slice(1), id];
      return [...prev, id];
    });
  };
  return (
    <main className="band selection">
      <div className="wrap">
        {info}
        <h2 className="pick-title">
          <PlayerTag player={me} />: scegli {rpr === 1 ? 'il Babbo da schierare' : `i ${rpr} Babbi da schierare (il primo scelto parte prima)`}
        </h2>
        <div className="cards">
          {me.hand.map((c) => {
            const idx = picked.indexOf(c.id);
            return (
              <BabboCard
                key={c.id}
                babboId={c.babboId}
                selected={idx >= 0}
                badge={idx >= 0 && rpr > 1 ? `${idx + 1}°` : undefined}
                onClick={() => toggle(c.id)}
              />
            );
          })}
        </div>
        {me.used.length ? (
          <p className="hint used">
            Già usati: {me.used.map((c) => getBabbo(c.babboId).name).join(', ')}
          </p>
        ) : null}
        <div className="sticky-action">
          <button
            type="button"
            className="primary big"
            disabled={picked.length !== rpr}
            onClick={() => {
              dispatch({ type: 'LOCK_SELECTION', playerId: current, cardIds: picked });
              setPicked([]);
              setRevealedFor(null);
            }}
          >
            {picked.length === rpr ? 'Conferma la scelta' : `Scegli ancora ${rpr - picked.length}`}
          </button>
        </div>
        <Ready game={game} />
      </div>
    </main>
  );
}

function Ready({ game }: { game: GameState }) {
  const sel = game.selection;
  if (!sel) return null;
  return (
    <ul className="ready" aria-label="Chi ha già scelto">
      {game.players.map((p) => (
        <li key={p.id} className={sel.locked[p.id] ? 'ok' : ''}>
          <PlayerTag player={p} /> {sel.locked[p.id] ? 'pronto' : 'sta scegliendo'}
        </li>
      ))}
    </ul>
  );
}

// ---------------- Gara ----------------

export function Race({ game, dispatch, paused }: { game: GameState; dispatch: Dispatch; paused: boolean }) {
  const rc = game.race;
  const player = usePlayer(game);
  const [showLog, setShowLog] = useState(false);
  if (!rc) return null;
  const track = getTrack(rc.trackId);
  const prizes = placePoints(rc.index, game.config.racesCount, rc.places);
  const activeId = rc.turn?.racerId ?? game.decision?.racerId ?? null;
  const active = rc.racers.find((r) => r.id === activeId) ?? null;
  const decision = game.decision;
  const decider = decision ? player(decision.playerId) : null;
  const raceLog = game.log.filter((l) => l.race === rc.index);
  const recent = raceLog.slice(-7);
  const movedId = [...raceLog].reverse().find((l) => l.kind === 'move' && l.racerId)?.racerId ?? null;
  const sorted = rc.racers.slice().sort((a, b) => {
    if (a.place !== null || b.place !== null) return (a.place ?? 99) - (b.place ?? 99);
    if ((a.status === 'out') !== (b.status === 'out')) return a.status === 'out' ? 1 : -1;
    return b.pos - a.pos;
  });
  const upcoming: string[] = [];
  for (let k = 0; k < rc.order.length && upcoming.length < 8; k++) {
    const id = rc.order[(rc.pointer + k) % rc.order.length];
    const r = rc.racers.find((x) => x.id === id);
    if (r && r.status === 'active') upcoming.push(id);
  }
  const lastRoll = rc.lastRoll;
  const lastRoller = lastRoll ? rc.racers.find((r) => r.id === lastRoll.racerId) : null;

  return (
    <main className="race">
      <div className="race-bar">
        <h1>{track.name}</h1>
        <span className="prizes">
          {prizes.map((p, i) => (
            <span key={i} className="prize">
              {i + 1}° <b>{p}</b>
            </span>
          ))}
        </span>
        <span className="round">Giro {rc.round}</span>
      </div>
      <div className="race-main">
        <div className="board-wrap">
          <Board game={game} activeId={activeId} movedId={movedId} />
        </div>
        <aside className="side">
          <section className="panel">
            <h2>In pista</h2>
            <ol className="standing">
              {sorted.map((r) => {
                const p = player(r.ownerId);
                const b = getBabbo(r.babboId);
                return (
                  <li key={r.id} className={`${r.id === activeId ? 'is-active' : ''}${r.status !== 'active' ? ' done' : ''}`}>
                    <Token racer={r} player={p} size={34} />
                    <span className="st-name">
                      <b>{b.name}</b>
                      <small>
                        {p.name}
                        {r.copied ? ` · copia ${getBabbo(r.copied).name}` : ''}
                        {r.copiedMore?.length ? ` · ha anche ${r.copiedMore.map((id) => getBabbo(id).name).join(', ')}` : ''}
                        {r.muted && r.status === 'active' ? ' · senza potere' : ''}
                      </small>
                    </span>
                    <span className="st-pos">
                      {r.place !== null ? <b className="medal">{r.place}°</b> : r.status === 'finished' ? 'arrivato' : r.status === 'out' ? 'eliminato' : r.pos}
                      {r.tripped ? <em className="tag-trip">inciampato</em> : null}
                      {r.mem.scooters && r.status === 'active' ? <em className="tag-nap">in motorino</em> : null}
                      {r.mem.rested ? <em className="tag-nap">riposato</em> : null}
                    </span>
                  </li>
                );
              })}
            </ol>
          </section>
          <section className="panel">
            <h2>Punti</h2>
            <ol className="points">
              {standings(game).map((row) => {
                const p = player(row.playerId);
                const thisRace = game.ledger.filter((e) => e.playerId === p.id && e.race === rc.index).reduce((s, e) => s + e.delta, 0);
                return (
                  <li key={p.id}>
                    <PlayerTag player={p} />
                    <b>{row.total}</b>
                    {thisRace ? <small className="plus">+{thisRace} in gara</small> : null}
                  </li>
                );
              })}
            </ol>
          </section>
        </aside>
      </div>
      <section className="action" aria-live="polite">
        <div className="action-who">
          {active ? (
            <>
              <BabboFace babboId={active.babboId} size={64} />
              <div>
                <b>{getBabbo(active.babboId).name}</b>
                <PlayerTag player={player(active.ownerId)} />
                <small className="power">
                  {getBabbo(active.babboId).power}: {getBabbo(active.babboId).text}
                </small>
              </div>
            </>
          ) : (
            <b>La gara è al via</b>
          )}
        </div>
        <div className="action-die">
          <Die face={lastRoll?.face ?? null} rollKey={game.nextLogId} />
          {lastRoll?.extra ? <Die face={lastRoll.extra} size={40} /> : null}
          <small>
            {lastRoller ? (
              <>
                {getBabbo(lastRoller.babboId).name}: {lastRoll?.note || `${lastRoll?.distance} ${lastRoll?.distance === 1 ? 'passo' : 'passi'}`}
              </>
            ) : (
              'Nessun tiro ancora'
            )}
          </small>
        </div>
        <div className="action-choice">
          {decision && decider ? (
            decider.controller === 'human' ? (
              <>
                <p className="q">{decision.title}</p>
                <div className="options">
                  {decision.options.map((o) => (
                    <button
                      key={o.id}
                      type="button"
                      className={o.id === 'roll' || o.id === 'use' || o.id === 'keep' ? 'primary' : ''}
                      onClick={() => dispatch({ type: 'ANSWER', playerId: decider.id, decisionId: decision.id, optionId: o.id })}
                    >
                      {o.label}
                      {o.detail ? <small>{o.detail}</small> : null}
                    </button>
                  ))}
                </div>
              </>
            ) : (
              <p className="q">{paused ? `In pausa: tocca a ${decider.name} (CPU).` : `${decider.name} (CPU) ci pensa…`}</p>
            )
          ) : null}
          <ol className="next-up" aria-label="Prossimi turni">
            {upcoming.map((id) => {
              const r = rc.racers.find((x) => x.id === id);
              return r ? (
                <li key={id}>
                  <Token racer={r} player={player(r.ownerId)} size={28} />
                </li>
              ) : null;
            })}
          </ol>
        </div>
      </section>
      <section className="chronicle">
        <div className="row-between">
          <h2>Cronaca</h2>
          <button type="button" className="ghost" onClick={() => setShowLog((v) => !v)} aria-expanded={showLog}>
            {showLog ? 'Mostra solo le ultime' : 'Registro completo'}
          </button>
        </div>
        <ol className={`log${showLog ? ' full' : ''}`}>
          {(showLog ? raceLog.slice().reverse() : recent.slice().reverse()).map((l) => (
            <li key={l.id} className={`log-${l.kind}`}>
              {l.text}
            </li>
          ))}
        </ol>
      </section>
    </main>
  );
}

// ---------------- Risultati ----------------

function RaceResults({ game, dispatch }: { game: GameState; dispatch: Dispatch }) {
  const player = usePlayer(game);
  const h = game.history[game.history.length - 1];
  if (!h) return null;
  const last = game.raceIndex + 1 >= game.config.racesCount;
  return (
    <main className="band results">
      <div className="wrap">
        <h1>
          Fine gara {h.index + 1}: {getTrack(h.trackId).name}
        </h1>
        <ol className="podium">
          {h.podium.map((p) => (
            <li key={p.place} className={`place-${p.place}`}>
              <span className="medal">{p.place}°</span>
              <BabboFace babboId={p.babboId} size={72} />
              <b>{getBabbo(p.babboId).name}</b>
              <PlayerTag player={player(p.playerId)} />
              <span className="pts">+{p.points} pt</span>
            </li>
          ))}
        </ol>
        {h.podium.length === 0 ? <p className="hint">{h.endReason}</p> : null}
        <section className="panel">
          <h2>Classifica generale</h2>
          <table className="stack">
            <thead>
              <tr>
                <th>Giocatore</th>
                <th>Piazzamento</th>
                <th>Bonus</th>
                <th>Totale</th>
              </tr>
            </thead>
            <tbody>
              {standings(game).map((row) => {
                const p = player(row.playerId);
                const place = h.podium.filter((x) => x.playerId === p.id).reduce((s, x) => s + x.points, 0);
                return (
                  <tr key={p.id}>
                    <td data-l="Giocatore">
                      <PlayerTag player={p} />
                    </td>
                    <td data-l="Piazzamento">{place ? `+${place}` : '—'}</td>
                    <td data-l="Bonus">{h.bonus[p.id] ? `+${h.bonus[p.id]}` : '—'}</td>
                    <td data-l="Totale">
                      <b>{row.total}</b>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>
        <div className="sticky-action">
          <button type="button" className="primary big" onClick={() => dispatch({ type: 'CONTINUE' })}>
            {last ? 'Classifica finale' : `Avanti: gara ${game.raceIndex + 2}`}
          </button>
        </div>
      </div>
    </main>
  );
}

function GameResults({ game, onExit, onRematch }: { game: GameState; onExit: () => void; onRematch: () => void }) {
  const player = usePlayer(game);
  const rows = standings(game);
  const winners = rows.filter((r) => r.winner).map((r) => player(r.playerId));
  return (
    <main className="band results final">
      <div className="wrap">
        <p className="eyebrow">{winners.length > 1 ? 'Vittoria a pari merito' : 'Vince il campionato'}</p>
        <h1>{winners.map((w) => w.name).join(' e ')}</h1>
        <section className="panel">
          <table className="stack">
            <thead>
              <tr>
                <th>Giocatore</th>
                {game.history.map((h) => (
                  <th key={h.index}>Gara {h.index + 1}</th>
                ))}
                <th>Totale</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const p = player(row.playerId);
                return (
                  <tr key={p.id} className={row.winner ? 'win' : ''}>
                    <td data-l="Giocatore">
                      <PlayerTag player={p} />
                    </td>
                    {game.history.map((h) => (
                      <td key={h.index} data-l={`Gara ${h.index + 1}`}>
                        {game.ledger.filter((e) => e.playerId === p.id && e.race === h.index).reduce((s, e) => s + e.delta, 0)}
                      </td>
                    ))}
                    <td data-l="Totale">
                      <b>{playerTotal(game, p.id)}</b>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>
        <div className="row-actions">
          <button type="button" className="primary big" onClick={onRematch}>
            Rivincita con gli stessi giocatori
          </button>
          <button type="button" className="big" onClick={onExit}>
            Torna al menu
          </button>
        </div>
      </div>
    </main>
  );
}
