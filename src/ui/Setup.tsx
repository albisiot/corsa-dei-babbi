import { useState } from 'react';
import {
  BABBI,
  DEFAULT_NAMES,
  MAX_PLAYERS,
  MIN_PLAYERS,
  PLAYER_COLORS,
  defaultTrackSequence,
  handSize,
  placePoints,
  placesFor,
  racersPerRace,
  seedFromString,
  validateConfig,
} from '../engine';
import type { CustomBabboDef, Distribution, GameConfig, PlayerConfig } from '../engine';
import { randomSeed } from '../persistence/storage';
import type { BotSpeed, Settings } from '../persistence/storage';
import { Segmented } from './common';
import { BabboFace } from './Sprite';

function nextFreeColor(players: PlayerConfig[]): string {
  const used = new Set(players.map((p) => p.color));
  return PLAYER_COLORS.find((c) => !used.has(c)) ?? PLAYER_COLORS[players.length % PLAYER_COLORS.length];
}

function defaultPlayers(n: number): PlayerConfig[] {
  return Array.from({ length: n }, (_, i) => ({
    name: i === 0 ? 'Giocatore 1' : DEFAULT_NAMES[i % DEFAULT_NAMES.length],
    color: PLAYER_COLORS[i],
    controller: i === 0 ? 'human' : 'bot',
  }));
}

export function Setup({
  quick,
  settings,
  lastPlayers,
  library,
  onStart,
  onBack,
}: {
  quick: boolean;
  settings: Settings;
  lastPlayers: PlayerConfig[] | null;
  library: CustomBabboDef[];
  onStart: (config: GameConfig, settings: Settings) => void;
  onBack: () => void;
}) {
  const [players, setPlayers] = useState<PlayerConfig[]>(lastPlayers ?? defaultPlayers(4));
  const [racesCount, setRacesCount] = useState(quick ? 1 : 4);
  const [distribution, setDistribution] = useState<Distribution>(quick ? 'random' : 'draft');
  const [doubleRacers, setDoubleRacers] = useState(false);
  const [quickTrack, setQuickTrack] = useState<'domenica' | 'sagra'>('sagra');
  const [secret, setSecret] = useState(settings.secretSelection);
  const [speed, setSpeed] = useState<BotSpeed>(settings.botSpeed);
  const [seedText, setSeedText] = useState('');
  const [useBuiltIn, setUseBuiltIn] = useState(true);
  const [excluded, setExcluded] = useState<string[]>([]);
  const included = library.filter((b) => !excluded.includes(b.id));

  const n = players.length;
  const setCount = (count: number) => {
    const c = Math.max(MIN_PLAYERS, Math.min(MAX_PLAYERS, count));
    setPlayers((prev) => {
      const list = prev.slice(0, c);
      while (list.length < c) {
        list.push({ name: DEFAULT_NAMES[list.length % DEFAULT_NAMES.length], color: nextFreeColor(list), controller: 'bot' });
      }
      return list;
    });
  };
  const update = (i: number, patch: Partial<PlayerConfig>) =>
    setPlayers((prev) => prev.map((p, k) => (k === i ? { ...p, ...patch } : p)));
  const cycleColor = (i: number) => {
    const used = new Set(players.filter((_, k) => k !== i).map((p) => p.color));
    const start = PLAYER_COLORS.indexOf(players[i].color);
    for (let k = 1; k <= PLAYER_COLORS.length; k++) {
      const c = PLAYER_COLORS[(start + k) % PLAYER_COLORS.length];
      if (!used.has(c)) {
        update(i, { color: c });
        return;
      }
    }
  };

  const trackIds = quick ? [quickTrack] : defaultTrackSequence(racesCount);
  const config: GameConfig = {
    players,
    racesCount: quick ? 1 : racesCount,
    distribution,
    doubleRacers: n === 3 && doubleRacers,
    trackIds,
    seed: seedText.trim() ? seedFromString(seedText.trim()) : 0,
  };
  if (included.length > 0) config.customBabbi = included;
  if (!useBuiltIn || included.length > 0) {
    config.pool = [...(useBuiltIn ? BABBI.map((b) => b.id) : []), ...included.map((b) => b.id)];
  }
  const start = () => {
    const seed = seedText.trim() ? config.seed : randomSeed();
    onStart({ ...config, seed }, { botSpeed: speed, secretSelection: secret });
  };
  const errors = validateConfig(config);
  const rpr = racersPerRace(n, config.doubleRacers);
  const hand = handSize(n, config.racesCount, config.doubleRacers);
  const inRace = n * rpr;
  const places = placesFor(inRace);
  const humans = players.filter((p) => p.controller === 'human').length;
  const firstPrizes = placePoints(0, config.racesCount, places);

  return (
    <main className="band setup">
      <div className="wrap">
        <div className="setup-head">
          <button type="button" className="ghost" onClick={onBack}>
            ← Menu
          </button>
          <h1>{quick ? 'Gara rapida' : 'Nuova partita'}</h1>
        </div>
        <div className="setup-grid">
          <section className="panel">
            <div className="row-between">
              <h2>Giocatori</h2>
              <div className="stepper" aria-label="Numero di giocatori">
                <button type="button" onClick={() => setCount(n - 1)} disabled={n <= MIN_PLAYERS} aria-label="Togli un giocatore">
                  −
                </button>
                <output aria-live="polite">{n}</output>
                <button type="button" onClick={() => setCount(n + 1)} disabled={n >= MAX_PLAYERS} aria-label="Aggiungi un giocatore">
                  +
                </button>
              </div>
            </div>
            <p className="hint">Da 2 a 20. Le CPU giocano da sole; gli umani si passano il dispositivo.</p>
            <ol className="player-list">
              {players.map((p, i) => (
                <li key={i}>
                  <button
                    type="button"
                    className="swatch"
                    style={{ background: p.color }}
                    onClick={() => cycleColor(i)}
                    aria-label={`Cambia colore di ${p.name}`}
                    title="Cambia colore"
                  >
                    {i + 1}
                  </button>
                  <input
                    id={`player-name-${i}`}
                    value={p.name}
                    maxLength={18}
                    onChange={(e) => update(i, { name: e.target.value })}
                    aria-label={`Nome del giocatore ${i + 1}`}
                  />
                  <Segmented
                    id={`player-ctrl-${i}`}
                    label={`Chi controlla ${p.name}`}
                    value={p.controller}
                    onChange={(v) => update(i, { controller: v })}
                    options={[
                      { value: 'human', label: 'Umano' },
                      { value: 'bot', label: 'CPU' },
                    ]}
                  />
                </li>
              ))}
            </ol>
          </section>
          <section className="panel">
            <h2>Regole della partita</h2>
            {!quick ? (
              <div className="field">
                <span className="label">Gare</span>
                <Segmented
                  id="races"
                  label="Numero di gare"
                  value={racesCount}
                  onChange={setRacesCount}
                  options={[1, 2, 3, 4].map((v) => ({ value: v, label: String(v) }))}
                />
              </div>
            ) : (
              <div className="field">
                <span className="label">Pista</span>
                <Segmented
                  id="quick-track"
                  label="Pista della gara rapida"
                  value={quickTrack}
                  onChange={setQuickTrack}
                  options={[
                    { value: 'domenica', label: 'Viale della Domenica' },
                    { value: 'sagra', label: 'Sagra del Caos' },
                  ]}
                />
              </div>
            )}
            <div className="field">
              <span className="label">Squadre</span>
              <Segmented
                id="distribution"
                label="Come si formano le squadre"
                value={distribution}
                onChange={setDistribution}
                options={[
                  { value: 'draft', label: 'Draft a serpentina' },
                  { value: 'random', label: 'A caso' },
                ]}
              />
            </div>
            {n === 3 ? (
              <label className="check">
                <input type="checkbox" id="double" checked={doubleRacers} onChange={(e) => setDoubleRacers(e.target.checked)} />
                Variante doppia: 2 Babbi a testa in ogni gara
              </label>
            ) : null}
            <label className="check">
              <input type="checkbox" id="secret" checked={secret} onChange={(e) => setSecret(e.target.checked)} />
              Scelte segrete (schermata di passaggio tra giocatori umani)
            </label>
            <div className="field">
              <span className="label">Velocità CPU</span>
              <Segmented
                id="speed"
                label="Velocità delle CPU"
                value={speed}
                onChange={setSpeed}
                options={[
                  { value: 'lento', label: 'Lenta' },
                  { value: 'normale', label: 'Normale' },
                  { value: 'veloce', label: 'Veloce' },
                  { value: 'istantaneo', label: 'Istantanea' },
                ]}
              />
            </div>
            {library.length > 0 ? (
              <fieldset className="pool">
                <legend className="label">Babbi in gioco</legend>
                <label className="check">
                  <input type="checkbox" id="pool-builtin" checked={useBuiltIn} onChange={(e) => setUseBuiltIn(e.target.checked)} />
                  I {BABBI.length} Babbi del gioco
                </label>
                <div className="pool-chips" role="group" aria-label="I tuoi Babbi">
                  {library.map((b) => {
                    const on = !excluded.includes(b.id);
                    return (
                      <button
                        key={b.id}
                        type="button"
                        className={`pool-chip${on ? ' on' : ''}`}
                        aria-pressed={on}
                        onClick={() => setExcluded((prev) => (on ? [...prev, b.id] : prev.filter((x) => x !== b.id)))}
                        title={`${b.name}: ${b.power}`}
                      >
                        <BabboFace look={b.look} name={b.name} size={30} />
                        <span>{b.name}</span>
                      </button>
                    );
                  })}
                </div>
                <p className="hint">
                  Nel mazzo: {(useBuiltIn ? BABBI.length : 0) + included.length} Babbi
                  {included.length > 0 ? `, di cui ${included.length} creati da te` : ''}.
                </p>
              </fieldset>
            ) : null}
            <details className="advanced">
              <summary>Opzioni avanzate</summary>
              <label className="field" htmlFor="seed">
                <span className="label">Seme casuale (per ripetere una partita)</span>
                <input id="seed" value={seedText} onChange={(e) => setSeedText(e.target.value)} placeholder="lascia vuoto per una partita nuova" />
              </label>
            </details>
            <div className="summary">
              <div>
                <b>{hand}</b>
                <span>{hand === 1 ? 'Babbo a testa' : 'Babbi a testa'}</span>
              </div>
              <div>
                <b>{inRace}</b>
                <span>Babbi in ogni gara</span>
              </div>
              <div>
                <b>{places}</b>
                <span>posti a premio</span>
              </div>
            </div>
            <p className="hint">
              Premi della prima gara: {firstPrizes.map((p, i) => `${i + 1}° ${p} pt`).join(' · ')}.
              {n > 7 ? ' Con tanti giocatori alcuni Babbi compaiono in più copie.' : ''}
              {humans === 0 ? ' Nessun umano: guarderai una partita tra CPU.' : ''}
            </p>
            {errors.length ? (
              <ul className="errors" role="alert">
                {errors.map((e) => (
                  <li key={e}>{e}</li>
                ))}
              </ul>
            ) : null}
          </section>
        </div>
        <div className="sticky-action go-bar">
          <button type="button" className="primary big" disabled={errors.length > 0} onClick={start}>
            {quick ? 'Via alla gara!' : 'Inizia il campionato'}
          </button>
          {errors.length ? <p className="go-hint">{errors[0]}</p> : null}
        </div>
      </div>
    </main>
  );
}
