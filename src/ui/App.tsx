import { useCallback, useEffect, useRef, useState } from 'react';
import { BABBI, createGame, syncGameBabbi } from '../engine';
import type { CustomBabboDef, GameConfig, GameState, PlayerConfig } from '../engine';
import { makeLibraryFile, saveLibrary } from '../persistence/library';
import { DEFAULT_SETTINGS, makeSave, randomSeed, saveLocal } from '../persistence/storage';
import type { SaveFile, Settings } from '../persistence/storage';
import { Catalog, Rules } from './Catalog';
import { Editor } from './Editor';
import { GameScreen } from './GameScreen';
import { Sandbox } from './Sandbox';
import { Setup } from './Setup';
import { BabboFace } from './Sprite';

type Screen = 'home' | 'setup' | 'quick' | 'game' | 'catalog' | 'rules' | 'editor' | 'sandbox';

const HERO_LANES: { id: string; x: number }[] = [
  { id: 'natale', x: 78 },
  { id: 'ciclista', x: 66 },
  { id: 'golfista', x: 52 },
  { id: 'tassista', x: 58 },
  { id: 'palestrato', x: 40 },
  { id: 'divano', x: 12 },
];

declare global {
  interface Window {
    claude?: {
      hot?: {
        snapshot?: (fn: () => unknown) => void;
        ready?: (fn: (data: unknown) => void) => void;
        data?: unknown;
      };
    };
  }
}

export function App({ initial, initialLibrary }: { initial: SaveFile | null; initialLibrary: CustomBabboDef[] }) {
  const [game, setGameState] = useState<GameState | null>(() => {
    // La partita salvata porta con sé i suoi Babbi personalizzati: vanno registrati prima del primo disegno.
    if (initial?.game) syncGameBabbi(initial.game);
    return initial?.game ?? null;
  });
  const [library, setLibrary] = useState<CustomBabboDef[]>(initialLibrary);
  const [settings, setSettingsState] = useState<Settings>(initial?.settings ?? DEFAULT_SETTINGS);
  const [screen, setScreen] = useState<Screen>(initial?.game && initial.game.phase !== 'gameResults' ? 'game' : 'home');
  const [lastPlayers, setLastPlayers] = useState<PlayerConfig[] | null>(initial?.game?.config.players ?? null);
  const saveRef = useRef<SaveFile>(makeSave(game, settings));
  const libraryRef = useRef(library);

  useEffect(() => {
    const save = makeSave(game, settings);
    saveRef.current = save;
    saveLocal(save);
  }, [game, settings]);

  useEffect(() => {
    libraryRef.current = library;
    saveLibrary(library);
  }, [library]);

  useEffect(() => {
    window.claude?.hot?.snapshot?.(() => ({ save: saveRef.current, library: makeLibraryFile(libraryRef.current) }));
  }, []);

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [screen, game?.phase, game?.raceIndex]);

  const setGame = useCallback((g: GameState) => setGameState(g), []);

  const start = (config: GameConfig, s: Settings) => {
    setSettingsState(s);
    setLastPlayers(config.players);
    setGameState(createGame(config));
    setScreen('game');
  };

  const rematch = () => {
    if (!game) return;
    start({ ...game.config, seed: randomSeed() }, settings);
  };

  if (screen === 'setup' || screen === 'quick') {
    return (
      <Setup
        quick={screen === 'quick'}
        settings={settings}
        lastPlayers={lastPlayers}
        library={library}
        onStart={start}
        onBack={() => setScreen('home')}
      />
    );
  }
  if (screen === 'catalog') return <Catalog library={library} onBack={() => setScreen('home')} />;
  if (screen === 'editor') return <Editor library={library} onChange={setLibrary} onBack={() => setScreen('home')} />;
  if (screen === 'rules') return <Rules onBack={() => setScreen('home')} />;
  if (screen === 'sandbox') {
    return (
      <Sandbox
        library={library}
        settings={settings}
        setSettings={setSettingsState}
        onBack={() => {
          // La sandbox registra i suoi Babbi personalizzati: si torna a quelli della partita salvata.
          if (game) syncGameBabbi(game);
          setScreen('home');
        }}
      />
    );
  }
  if (screen === 'game' && game) {
    return (
      <GameScreen
        game={game}
        setGame={setGame}
        settings={settings}
        setSettings={setSettingsState}
        onExit={() => setScreen('home')}
        onRematch={rematch}
      />
    );
  }

  const canContinue = game !== null && game.phase !== 'gameResults';
  return (
    <main className="home">
      <header className="hero band">
        <div className="hero-text">
          <h1>Corsa dei Babbi</h1>
          <p className="lead">
            La gara a turni più sgangherata del quartiere. Da 2 a 20 giocatori, {BABBI.length} babbi con un potere a testa, dadi, pozzanghere e
            scorciatoie.
          </p>
          <div className="row-actions">
            {canContinue ? (
              <button type="button" className="primary big" onClick={() => setScreen('game')}>
                Continua la partita
              </button>
            ) : null}
            <button type="button" className={canContinue ? 'big' : 'primary big'} onClick={() => setScreen('setup')}>
              Nuova partita
            </button>
            <button type="button" className="big" onClick={() => setScreen('quick')}>
              Gara rapida
            </button>
          </div>
          <nav className="row-actions small">
            <button type="button" className="link" onClick={() => setScreen('catalog')}>
              Tutti i Babbi
            </button>
            <button type="button" className="link" onClick={() => setScreen('editor')}>
              {library.length > 0 ? `I miei Babbi (${library.length})` : 'Crea i tuoi Babbi'}
            </button>
            <button type="button" className="link" onClick={() => setScreen('sandbox')}>
              Sandbox
            </button>
            <button type="button" className="link" onClick={() => setScreen('rules')}>
              Come si gioca
            </button>
          </nav>
        </div>
        <div className="hero-track" aria-hidden="true">
          {HERO_LANES.map((l, i) => (
            <div key={l.id} className="lane" style={{ ['--x' as string]: `${l.x}%`, ['--d' as string]: `${i * 0.35}s` }}>
              <span className="lane-num">{i + 1}</span>
              <span className="runner">
                <BabboFace babboId={l.id} size={58} />
              </span>
            </div>
          ))}
          <div className="finish-line" />
        </div>
      </header>
      <section className="band how">
        <div className="wrap">
          <ol className="steps">
            <li>
              <b>Recluta</b>
              <span>Draft a serpentina o squadre a caso: ogni Babbo ha un potere diverso.</span>
            </li>
            <li>
              <b>Schiera</b>
              <span>Prima di ogni gara scegli in segreto chi mandare in pista.</span>
            </li>
            <li>
              <b>Corri</b>
              <span>Dadi, sorpassi, inciampi e reazioni a catena. Dopo 4 gare vince chi ha più punti.</span>
            </li>
          </ol>
          <div className="face-strip">
            {BABBI.map((b) => (
              <span key={b.id} title={`${b.name}: ${b.power}`}>
                <BabboFace babboId={b.id} size={44} />
              </span>
            ))}
          </div>
          <p className="fineprint">Gioco originale. Le partite si salvano solo in questo browser.</p>
        </div>
      </section>
    </main>
  );
}
