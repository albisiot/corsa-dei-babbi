import { useState } from 'react';
import { BABBI, TRACKS, placePoints, withAutoText } from '../engine';
import type { BabboDef, Category, CustomBabboDef } from '../engine';
import { BabboCard } from './common';

const CATEGORIES: Category[] = ['velocità', 'dadi', 'controllo', 'reazioni', 'punti', 'turno', 'copia'];

export function Catalog({ library, onBack }: { library: CustomBabboDef[]; onBack: () => void }) {
  const [cat, setCat] = useState<Category | 'tutti' | 'miei'>('tutti');
  const [q, setQ] = useState('');
  const all: BabboDef[] = [...BABBI, ...library.map(withAutoText)];
  const list = all.filter(
    (b) =>
      (cat === 'tutti' || (cat === 'miei' ? 'custom' in b : b.category === cat)) &&
      (q.trim() === '' || `${b.name} ${b.power} ${b.text}`.toLowerCase().includes(q.trim().toLowerCase())),
  );
  return (
    <main className="band catalog">
      <div className="wrap">
        <div className="setup-head">
          <button type="button" className="ghost" onClick={onBack}>
            ← Menu
          </button>
          <h1>I {all.length} Babbi</h1>
        </div>
        <div className="filters">
          <input id="catalog-search" type="search" placeholder="Cerca un Babbo o un potere" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Cerca" />
          <div className="chips" role="group" aria-label="Filtra per categoria">
            {(['tutti', ...CATEGORIES, ...(library.length > 0 ? (['miei'] as const) : [])] as const).map((c) => (
              <button key={c} type="button" className={cat === c ? 'on' : ''} aria-pressed={cat === c} onClick={() => setCat(c)}>
                {c === 'miei' ? 'creati da te' : c}
              </button>
            ))}
          </div>
        </div>
        <div className="cards">
          {list.map((b) => (
            <BabboCard key={b.id} babboId={b.id} def={b} />
          ))}
        </div>
        {list.length === 0 ? <p className="hint">Nessun Babbo corrisponde alla ricerca.</p> : null}
      </div>
    </main>
  );
}

export function Rules({ onBack }: { onBack: () => void }) {
  const chaos = TRACKS.find((t) => t.id === 'sagra');
  return (
    <main className="band rules">
      <div className="wrap prose">
        <div className="setup-head">
          <button type="button" className="ghost" onClick={onBack}>
            ← Menu
          </button>
          <h1>Come si gioca</h1>
        </div>
        <ol className="steps">
          <li>
            <b>Recluta</b>
            <span>Con il draft a serpentina (o a caso) ogni giocatore forma una squadra di Babbi, uno per gara (due a testa con 2 giocatori).</span>
          </li>
          <li>
            <b>Schiera</b>
            <span>Prima di ogni gara ognuno sceglie in segreto quale Babbo mandare in pista. Ogni Babbo corre una sola volta.</span>
          </li>
          <li>
            <b>Corri</b>
            <span>A turno si tira il dado e si avanza. I poteri dei Babbi cambiano tutto: rilanci, spinte, inciampi, punti extra.</span>
          </li>
        </ol>
        <h2>Il turno</h2>
        <p>
          Al suo turno un Babbo usa gli eventuali poteri «prima di muoversi», poi tira il dado (o usa un movimento sostitutivo) e avanza.
          Se è <b>inciampato</b> non tira: si rialza e salta il movimento. Più Babbi possono stare sulla stessa casella; si
          <b> sorpassa</b> solo chi sta strettamente in mezzo tra partenza e arrivo del movimento.
        </p>
        <p>
          Quando più effetti scattano insieme si risolvono prima le caselle della pista, poi il potere del Babbo di turno, poi gli altri
          nell'ordine di gioco. Ogni reazione si risolve fino in fondo prima di riprendere la sequenza.
        </p>
        <h2>Le piste</h2>
        <p>
          <b>Viale della Domenica</b>: 30 caselle senza sorprese. <b>Sagra del Caos</b>: scorciatoie (+2, +3), file alla cassa (−2, −3),
          pozzanghere che fanno inciampare e bancarelle che regalano 1 punto
          {chaos ? ` (${chaos.cells.filter((c) => c.kind !== 'normal').length} caselle speciali)` : ''}. Le gare alternano le due piste.
        </p>
        <h2>Punti e podio</h2>
        <p>
          La gara finisce quando tutti i posti a premio sono assegnati. I posti crescono con i Babbi in gara: 2 fino a 5 concorrenti, 3 fino a
          8, 4 fino a 12, 5 fino a 16, 6 oltre. Con 2 posti e 4 gare i premi sono:
        </p>
        <div className="prize-steps">
          {[0, 1, 2, 3].map((r) => (
            <div key={r}>
              <span>Gara {r + 1}</span>
              <b>{placePoints(r, 4, 2).map((p, i) => `${i + 1}° ${p}`).join(' · ')}</b>
            </div>
          ))}
        </div>
        <p>
          Ogni posto in più vale 2 punti meno del precedente. I bonus dei poteri e delle bancarelle si sommano. Dopo l'ultima gara vince chi ha
          più punti; a pari merito si vince insieme.
        </p>
        <h2>Da 2 a 20 giocatori</h2>
        <p>
          Con 2 giocatori ognuno schiera 2 Babbi per gara; con 3 è facoltativa la variante doppia. Da 17 giocatori in su il mazzo contiene più
          copie degli stessi Babbi. Le CPU possono riempire i posti vuoti e giocano con le stesse regole, vedendo solo ciò che è pubblico.
        </p>
      </div>
    </main>
  );
}
