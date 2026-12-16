import { useEffect, useMemo, useState } from 'react';
import {
  applyCommand,
  autoPlay,
  BABBI,
  botCommand,
  createSandboxRace,
  exportSandbox,
  getBabbo,
  getTrack,
  parseDice,
  pendingPlayers,
  placesFor,
  PLAYER_COLORS,
  SANDBOX_MAX_PLAYERS,
  SANDBOX_MAX_RACERS,
  SANDBOX_MIN_RACERS,
  standings,
  TRACKS,
  validateSandbox,
  withForcedDice,
} from '../engine';
import type { Command, CustomBabboDef, GameState, SandboxPlayer, SandboxRacer, SandboxSetup } from '../engine';
import { loadSandboxSetup, saveSandboxSetup } from '../persistence/sandbox';
import { BOT_DELAY, randomSeed } from '../persistence/storage';
import type { BotSpeed, Settings } from '../persistence/storage';
import { PauseButton, PlayerTag, Segmented } from './common';
import { Race } from './GameScreen';
import { BabboFace } from './Sprite';

/** Quante mosse si possono annullare. */
const UNDO_LIMIT = 100;

export function Sandbox({
  library,
  settings,
  setSettings,
  onBack,
}: {
  library: CustomBabboDef[];
  settings: Settings;
  setSettings: (s: Settings) => void;
  onBack: () => void;
}) {
  const known = useMemo(() => new Set([...BABBI.map((b) => b.id), ...library.map((b) => b.id)]), [library]);
  const [setup, setSetupState] = useState<SandboxSetup>(() => loadSandboxSetup(known));
  const [game, setGame] = useState<GameState | null>(null);
  const [past, setPast] = useState<GameState[]>([]);
  const [paused, setPaused] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  // Su telefono gli strumenti stanno chiusi in una riga, per lasciare spazio alla pista.
  const [toolsOpen, setToolsOpen] = useState(false);

  const setSetup = (next: SandboxSetup) => {
    setSetupState(next);
    saveSandboxSetup(next);
  };

  // Le definizioni dei Babbi creati da te viaggiano con la gara, come nelle partite normali.
  const withCustom = (s: SandboxSetup): SandboxSetup => {
    const used = new Set(s.racers.map((r) => r.babboId));
    return { ...s, customBabbi: library.filter((b) => used.has(b.id)) };
  };

  const start = () => {
    try {
      setGame(createSandboxRace(withCustom(setup)));
      setPast([]);
      setPaused(false);
      setMessage(null);
    } catch (e) {
      setMessage(e instanceof Error ? e.message : 'Impostazioni non valide.');
    }
  };

  const commit = (next: GameState) => {
    if (!game || next === game) return;
    setPast((p) => [...p.slice(-(UNDO_LIMIT - 1)), game]);
    setGame(next);
    setMessage(null);
  };

  // Passando dalla preparazione alla gara (e ritorno) si riparte dall'alto della pagina.
  const inRace = game !== null;
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [inRace]);

  // Le CPU giocano da sole, come nella partita normale.
  useEffect(() => {
    if (!game || paused || game.phase !== 'racing') return;
    let cmd: Command | null = null;
    for (const pid of pendingPlayers(game)) {
      cmd = botCommand(game, pid);
      if (cmd) break;
    }
    if (!cmd) return;
    const command = cmd;
    const t = window.setTimeout(() => {
      const res = applyCommand(game, command);
      if (!res.ok) return;
      setPast((p) => [...p.slice(-(UNDO_LIMIT - 1)), game]);
      setGame(res.state);
    }, BOT_DELAY[settings.botSpeed]);
    return () => window.clearTimeout(t);
  }, [game, paused, settings.botSpeed]);

  if (!game) {
    return (
      <SandboxSetupView
        setup={setup}
        setSetup={setSetup}
        library={library}
        errors={validateSandbox(withCustom(setup))}
        message={message}
        onStart={start}
        onBack={onBack}
      />
    );
  }

  const dispatch = (cmd: Command) => {
    const res = applyCommand(game, cmd);
    if (res.ok) {
      commit(res.state);
    } else {
      setMessage(res.error ?? 'Azione non valida');
    }
  };

  const undo = () => {
    const prev = past[past.length - 1];
    if (!prev) return;
    setPast(past.slice(0, -1));
    setGame(prev);
    // Altrimenti una CPU rigiocherebbe subito la mossa appena annullata.
    setPaused(true);
    setMessage('Mossa annullata. Le CPU sono in pausa: premi ▶ (Riprendi CPU) per continuare.');
  };

  const download = () => {
    const text = exportSandbox(withCustom(setup), game);
    try {
      const blob = new Blob([text], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `sandbox-seme-${setup.seed}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setMessage('Impostazioni, seme e registro della gara scaricati.');
    } catch {
      setMessage('Il download non è disponibile in questo browser.');
    }
  };

  const racing = game.phase === 'racing';
  const queue = game.forcedDice ?? [];

  return (
    <div className="game sandbox">
      <header className="topbar">
        <button type="button" className="ghost light" onClick={() => setGame(null)}>
          ← Impostazioni
        </button>
        <strong className="brand">Sandbox</strong>
        <span className="phase">{racing ? `Turno ${(game.race?.turnsPlayed ?? 0) + 1}` : 'Gara finita'}</span>
        <div className="topbar-tools">
          <Segmented
            id="sb-speed"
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
      {message ? (
        <p className="toast" role="status">
          {message}
        </p>
      ) : null}
      <section className={`sb-tools${toolsOpen ? ' open' : ''}`} aria-label="Strumenti della sandbox">
        <div className="sb-buttons">
          <button type="button" className="sb-toggle" onClick={() => setToolsOpen((o) => !o)} aria-expanded={toolsOpen} aria-controls="sb-more-tools">
            Strumenti {toolsOpen ? '▴' : '▾'}
            {queue.length ? (
              <b className="sb-badge" aria-label={`${queue.length} dadi imposti in coda`}>
                {queue.length}
              </b>
            ) : null}
          </button>
          <button type="button" disabled={!racing} onClick={() => commit(autoPlay(game, 'turn'))} title="La CPU gioca il turno in corso al posto di chiunque">
            Gioca il turno
          </button>
          <button type="button" className="sb-more" disabled={!racing} onClick={() => commit(autoPlay(game, 'race'))} title="Le CPU giocano al posto di tutti fino all'arrivo">
            Fino all'arrivo
          </button>
          <button type="button" disabled={past.length === 0} onClick={undo}>
            ↶ Annulla
          </button>
          <button type="button" className="sb-more" onClick={start} title="Stesse impostazioni, stesso seme, stessi dadi">
            ↻ Ricomincia
          </button>
          <button type="button" className="sb-more" onClick={download}>
            Esporta
          </button>
        </div>
        <div className="sb-dice sb-more" id="sb-more-tools">
          <span className="label">Prossimi dadi</span>
          <span className="sb-queue" aria-live="polite">
            {queue.length ? (
              queue.map((d, i) => (
                <b key={i} className="sb-die">
                  {d}
                </b>
              ))
            ) : (
              <em>a caso</em>
            )}
          </span>
          <span className="sb-add" role="group" aria-label="Imponi il prossimo dado">
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <button key={n} type="button" disabled={!racing} onClick={() => commit(withForcedDice(game, [n]))} aria-label={`Aggiungi un ${n}`}>
                +{n}
              </button>
            ))}
          </span>
          {queue.length ? (
            <button type="button" className="ghost" onClick={() => commit(withForcedDice(game, [], true))}>
              Svuota
            </button>
          ) : null}
        </div>
      </section>
      {racing ? <Race game={game} dispatch={dispatch} paused={paused} /> : <SandboxEnd game={game} />}
    </div>
  );
}

// ---------------- Preparazione ----------------

function babboName(id: string, library: CustomBabboDef[]): string {
  return library.find((b) => b.id === id)?.name ?? (BABBI.some((b) => b.id === id) ? getBabbo(id).name : id);
}

function Face({ id, library, size }: { id: string; library: CustomBabboDef[]; size: number }) {
  const own = library.find((b) => b.id === id);
  if (own) return <BabboFace look={own.look} name={own.name} size={size} />;
  return <BabboFace babboId={id} size={size} />;
}

function SandboxSetupView({
  setup,
  setSetup,
  library,
  errors,
  message,
  onStart,
  onBack,
}: {
  setup: SandboxSetup;
  setSetup: (s: SandboxSetup) => void;
  library: CustomBabboDef[];
  errors: string[];
  message: string | null;
  onStart: () => void;
  onBack: () => void;
}) {
  const [diceText, setDiceText] = useState(setup.dice.join(' '));
  const track = getTrack(setup.trackId);
  const lastCell = track.finishIndex - 1;
  const builtIn = BABBI.slice().sort((a, b) => a.name.localeCompare(b.name, 'it'));
  const mine = library.slice().sort((a, b) => a.name.localeCompare(b.name, 'it'));

  const setRacer = (i: number, patch: Partial<SandboxRacer>) =>
    setSetup({ ...setup, racers: setup.racers.map((r, k) => (k === i ? { ...r, ...patch } : r)) });
  const moveRacer = (i: number, dir: -1 | 1) => {
    const j = i + dir;
    if (j < 0 || j >= setup.racers.length) return;
    const racers = setup.racers.slice();
    [racers[i], racers[j]] = [racers[j], racers[i]];
    setSetup({ ...setup, racers });
  };
  const addRacer = () => {
    const used = new Set(setup.racers.map((r) => r.babboId));
    const next = builtIn.find((b) => !used.has(b.id)) ?? builtIn[0];
    setSetup({ ...setup, racers: [...setup.racers, { babboId: next.id, owner: setup.racers.length % setup.players.length, pos: 0 }] });
  };
  const setPlayer = (i: number, patch: Partial<SandboxPlayer>) =>
    setSetup({ ...setup, players: setup.players.map((p, k) => (k === i ? { ...p, ...patch } : p)) });
  const setPlayerCount = (n: number) => {
    if (n < 1 || n > SANDBOX_MAX_PLAYERS) return;
    const players =
      n < setup.players.length
        ? setup.players.slice(0, n)
        : [...setup.players, ...Array.from({ length: n - setup.players.length }, (_, k) => ({ name: `CPU ${setup.players.length + k + 1}`, controller: 'bot' as const }))];
    setSetup({ ...setup, players, racers: setup.racers.map((r) => (r.owner >= n ? { ...r, owner: n - 1 } : r)) });
  };
  const setTrack = (trackId: string) => {
    const last = getTrack(trackId).finishIndex - 1;
    setSetup({ ...setup, trackId, racers: setup.racers.map((r) => ({ ...r, pos: Math.min(r.pos, last) })) });
  };

  return (
    <main className="band setup sandbox-setup">
      <div className="wrap">
        <div className="setup-head">
          <button type="button" className="ghost" onClick={onBack}>
            ← Menu
          </button>
          <h1>Sandbox</h1>
        </div>
        <p className="hint sb-intro">
          Metti in pista i Babbi che vuoi, dove vuoi, e imponi i dadi per provare le combinazioni di poteri. È una gara di prova: non tocca la
          partita salvata.
        </p>
        <div className="setup-grid">
          <section className="panel">
            <div className="row-between">
              <h2>Babbi in pista</h2>
              <span className="hint">
                {setup.racers.length} su {SANDBOX_MAX_RACERS}
              </span>
            </div>
            <p className="hint">Il primo dell'elenco gioca per primo. Le caselle vanno da 0 (partenza) a {lastCell}.</p>
            <ol className="sb-racers">
              {setup.racers.map((r, i) => (
                <li key={i} className="sb-racer">
                  <span className="sb-order">
                    <button type="button" onClick={() => moveRacer(i, -1)} disabled={i === 0} aria-label={`Sposta in su il Babbo ${i + 1}`}>
                      ▲
                    </button>
                    <b>{i + 1}</b>
                    <button
                      type="button"
                      onClick={() => moveRacer(i, 1)}
                      disabled={i === setup.racers.length - 1}
                      aria-label={`Sposta in giù il Babbo ${i + 1}`}
                    >
                      ▼
                    </button>
                  </span>
                  <Face id={r.babboId} library={library} size={44} />
                  <div className="sb-fields">
                    <label className="sb-field sb-who">
                      <span>Babbo</span>
                      <select value={r.babboId} onChange={(e) => setRacer(i, { babboId: e.target.value })} aria-label={`Babbo ${i + 1}`}>
                        <optgroup label="Babbi del gioco">
                          {builtIn.map((b) => (
                            <option key={b.id} value={b.id}>
                              {b.name}
                            </option>
                          ))}
                        </optgroup>
                        {mine.length ? (
                          <optgroup label="Creati da te">
                            {mine.map((b) => (
                              <option key={b.id} value={b.id}>
                                {b.name}
                              </option>
                            ))}
                          </optgroup>
                        ) : null}
                      </select>
                    </label>
                    <label className="sb-field">
                      <span>Di</span>
                      <select value={r.owner} onChange={(e) => setRacer(i, { owner: Number(e.target.value) })} aria-label={`Giocatore del Babbo ${i + 1}`}>
                        {setup.players.map((p, k) => (
                          <option key={k} value={k}>
                            {p.name || `Giocatore ${k + 1}`}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="sb-field sb-pos">
                      <span>Casella</span>
                      <input
                        type="number"
                        min={0}
                        max={lastCell}
                        value={r.pos}
                        onChange={(e) => {
                          const v = Math.round(Number(e.target.value));
                          setRacer(i, { pos: Number.isFinite(v) ? Math.max(0, Math.min(lastCell, v)) : 0 });
                        }}
                        aria-label={`Casella di partenza del Babbo ${i + 1}`}
                      />
                    </label>
                    <label className="check sb-trip">
                      <input type="checkbox" checked={r.tripped === true} onChange={(e) => setRacer(i, { tripped: e.target.checked })} />
                      Inciampato
                    </label>
                  </div>
                  <button
                    type="button"
                    className="danger-ghost small sb-remove"
                    onClick={() => setSetup({ ...setup, racers: setup.racers.filter((_, k) => k !== i) })}
                    disabled={setup.racers.length <= SANDBOX_MIN_RACERS}
                    aria-label={`Togli ${babboName(r.babboId, library)}`}
                  >
                    ✕
                  </button>
                </li>
              ))}
            </ol>
            {setup.racers.length < SANDBOX_MAX_RACERS ? (
              <button type="button" className="ghost" onClick={addRacer}>
                + Aggiungi un Babbo
              </button>
            ) : null}
          </section>
          <section className="panel">
            <h2>Gara</h2>
            <div className="field">
              <span className="label">Pista</span>
              <Segmented
                id="sb-track"
                label="Pista della sandbox"
                value={setup.trackId}
                onChange={setTrack}
                options={TRACKS.map((t) => ({ value: t.id, label: t.name }))}
              />
            </div>
            <div className="field">
              <div className="row-between">
                <span className="label">Giocatori</span>
                <div className="stepper" aria-label="Numero di giocatori">
                  <button type="button" onClick={() => setPlayerCount(setup.players.length - 1)} disabled={setup.players.length <= 1} aria-label="Togli un giocatore">
                    −
                  </button>
                  <output aria-live="polite">{setup.players.length}</output>
                  <button
                    type="button"
                    onClick={() => setPlayerCount(setup.players.length + 1)}
                    disabled={setup.players.length >= SANDBOX_MAX_PLAYERS}
                    aria-label="Aggiungi un giocatore"
                  >
                    +
                  </button>
                </div>
              </div>
              <ol className="player-list">
                {setup.players.map((p, i) => (
                  <li key={i}>
                    <span className="swatch" style={{ background: p.color ?? PLAYER_COLORS[i % PLAYER_COLORS.length] }} aria-hidden="true">
                      {i + 1}
                    </span>
                    <input value={p.name} maxLength={18} onChange={(e) => setPlayer(i, { name: e.target.value })} aria-label={`Nome del giocatore ${i + 1}`} />
                    <Segmented
                      id={`sb-ctrl-${i}`}
                      label={`Chi controlla ${p.name}`}
                      value={p.controller}
                      onChange={(v) => setPlayer(i, { controller: v })}
                      options={[
                        { value: 'human', label: 'Umano' },
                        { value: 'bot', label: 'CPU' },
                      ]}
                    />
                  </li>
                ))}
              </ol>
              <p className="hint">Per provare un potere a mano, dai il Babbo a un giocatore umano: deciderai tu le sue scelte.</p>
            </div>
            <label className="field" htmlFor="sb-dice">
              <span className="label">Dadi imposti</span>
              <input
                id="sb-dice"
                value={diceText}
                placeholder="es. 6 1 3 — vuoto per tirare a caso"
                onChange={(e) => {
                  setDiceText(e.target.value);
                  setSetup({ ...setup, dice: parseDice(e.target.value) });
                }}
              />
              <span className="hint">
                {setup.dice.length
                  ? `Usati in ordine (${setup.dice.join(', ')}), poi si tira a caso. Valgono per ogni tiro, ritiri compresi.`
                  : 'Si tira a caso. Potrai imporre altri dadi anche durante la gara.'}
              </span>
            </label>
            <label className="check">
              <input type="checkbox" checked={setup.raceStart} onChange={(e) => setSetup({ ...setup, raceStart: e.target.checked })} />
              Applica i poteri d'inizio gara (possono cambiare le caselle scelte)
            </label>
            <div className="field">
              <span className="label">Seme casuale</span>
              <div className="sb-seed">
                <input
                  type="number"
                  value={setup.seed}
                  onChange={(e) => {
                    const v = Math.round(Number(e.target.value));
                    setSetup({ ...setup, seed: Number.isFinite(v) ? Math.max(0, Math.min(2 ** 31 - 1, v)) : 0 });
                  }}
                  aria-label="Seme casuale"
                />
                <button type="button" className="ghost" onClick={() => setSetup({ ...setup, seed: randomSeed() })}>
                  Nuovo seme
                </button>
              </div>
              <span className="hint">Con lo stesso seme e gli stessi dadi la gara si ripete uguale.</span>
            </div>
            <p className="hint">Posti a premio: {placesFor(setup.racers.length)}.</p>
            {errors.length || message ? (
              <ul className="errors" role="alert">
                {[...errors, ...(message ? [message] : [])].map((e) => (
                  <li key={e}>{e}</li>
                ))}
              </ul>
            ) : null}
          </section>
        </div>
        <div className="sticky-action go-bar">
          <button type="button" className="primary big" disabled={errors.length > 0} onClick={onStart}>
            Prova la gara
          </button>
          {errors.length ? <p className="go-hint">{errors[0]}</p> : null}
        </div>
      </div>
    </main>
  );
}

// ---------------- Fine gara ----------------

function SandboxEnd({ game }: { game: GameState }) {
  const h = game.history[game.history.length - 1];
  const player = (id: string) => game.players.find((p) => p.id === id);
  return (
    <main className="band results sb-end">
      <div className="wrap">
        <h1>Gara finita</h1>
        {h && h.podium.length ? (
          <ol className="podium">
            {h.podium.map((p) => {
              const pl = player(p.playerId);
              return (
                <li key={p.racerId} className={`place-${p.place}`}>
                  <span className="medal">{p.place}°</span>
                  <BabboFace babboId={p.babboId} size={64} />
                  <b>{getBabbo(p.babboId).name}</b>
                  {pl ? <PlayerTag player={pl} /> : null}
                  <span className="pts">+{p.points} pt</span>
                </li>
              );
            })}
          </ol>
        ) : (
          <p className="hint">{h?.endReason}</p>
        )}
        <section className="panel">
          <h2>Punti</h2>
          <ol className="points">
            {standings(game).map((row) => {
              const pl = player(row.playerId);
              return pl ? (
                <li key={row.playerId}>
                  <PlayerTag player={pl} />
                  <b>{row.total}</b>
                </li>
              ) : null;
            })}
          </ol>
        </section>
        <section className="panel chronicle">
          <h2>Registro completo</h2>
          <ol className="log full">
            {game.log
              .slice()
              .reverse()
              .map((l) => (
                <li key={l.id} className={`log-${l.kind}`}>
                  {l.text}
                </li>
              ))}
          </ol>
        </section>
      </div>
    </main>
  );
}
