# Corsa dei Babbi

Gioco di corse a turni per **2–20 giocatori** sullo stesso dispositivo, umani e CPU insieme.
Ogni giocatore recluta una squadra di Babbi (papà con manie molto personali), decide in quale gara
schierare ciascuno e corre su una pista a caselle. Il dado dà il passo, ma vincono i poteri e le
loro combinazioni: c'è chi accompagna in taxi, chi richiama tutti a tavola, chi fa inciampare con
il telecomando e chi guadagna punti senza salire sul podio.

> Progetto amatoriale e non ufficiale. Le meccaniche si ispirano al genere dei giochi di corsa con
> poteri asimmetrici; nomi, personaggi, testi e grafica sono originali. Il sito non è affiliato ad
> alcun editore e non usa materiale ufficiale.

**Gioca subito:** https://albisiot.github.io/corsa-dei-babbi/

## Cosa c'è

- **Campionato** da 1 a 4 gare con draft a serpentina (o squadre a caso), scelta segreta del Babbo
  da schierare con schermata "passa il dispositivo", punteggi cumulativi e vittoria condivisa in
  caso di pareggio.
- **Gara rapida**: una sola gara sulla pista che preferisci, con Babbi a caso, per imparare.
- **66 Babbi originali**, ognuno con un potere funzionante e testato (catalogo consultabile nel gioco).
- **Editor dei Babbi** («Crea i tuoi Babbi» nel menu): aspetto, nome e potere costruito con regole
  a blocchi; i Babbi creati entrano nel catalogo e nel mazzo, e si passano agli amici in JSON.
- **Sandbox** (nel menu): una gara di prova con 2–6 Babbi messi dove vuoi, dadi imposti, turno
  automatico, annulla e registro esportabile, per provare le combinazioni di poteri.
- **2 piste**: *Viale della Domenica* (senza caselle speciali) e *Sagra del Caos* (frecce, stelle,
  caselle che fanno inciampare).
- **CPU** con euristiche che usano solo informazioni pubbliche, velocità regolabile e pausa.
- **Da 2 a 20 giocatori**: oltre i 5 Babbi in gara i posti a premio crescono (fino a 6).
- **Salvataggio automatico** nel browser: dopo un refresh la partita riprende dal punto esatto.
- Interfaccia in italiano, adatta a telefono, tablet e desktop; tema chiaro o scuro secondo il sistema.
  Su telefono la pista intera sta nello schermo insieme alle scelte, anche in orizzontale (pista a
  sinistra, scelte a destra), senza zoom né scorrimento di lato.

## Requisiti

Node.js 22 o superiore (sviluppato e pubblicato con Node 24) e npm.

## Comandi

```powershell
npm install
```

```powershell
npm run dev
```

Poi apri l'indirizzo che compare nel terminale (di solito http://localhost:5173).

| Comando | Cosa fa |
|---|---|
| `npm run dev` | Server di sviluppo con ricarica automatica |
| `npm run build` | Typecheck + build di produzione in `dist/` |
| `npm run build:single` | Build in un unico file HTML autosufficiente in `dist-single/` |
| `npm run preview` | Serve la build di `dist/` in locale |
| `npm test` | Tutti i test (motore, regole, abilità, simulazione) |
| `npm run simulate` | Solo la simulazione di bilanciamento, con tabella per Babbo |
| `npm run lint` | ESLint |
| `npm run typecheck` | TypeScript in modalità strict |

## Pubblicazione su GitHub Pages

Il progetto è già predisposto: `vite.config.ts` usa `base: './'`, quindi funziona anche sotto una
sottocartella (`https://utente.github.io/nome-repo/`), e il workflow
`.github/workflows/deploy.yml` esegue lint, typecheck, test e build, poi pubblica `dist/`.

1. Crea un repository su GitHub e carica il progetto sul ramo `main`.
2. Nel repository: **Settings → Pages → Build and deployment → Source: GitHub Actions**.
3. Ogni push su `main` (o un avvio manuale da **Actions**) pubblica il sito.

Il gioco è una singola pagina senza routing: un refresh non produce 404. Non servono server,
login o chiavi.

## Struttura

```
src/
  engine/        motore di gioco puro, senza React né DOM
    types.ts       modello di dominio (GameState, comandi, decisioni)
    rng.ts         PRNG con seme (mulberry32): partite riproducibili
    rules.ts       parametri che dipendono da giocatori e gare
    babbi.ts       catalogo dei 66 Babbi e registro dei Babbi personalizzati della partita
    abilities.ts   poteri: hook per ogni fase del turno
    custom.ts      poteri personalizzati: blocchi, validazione, descrizioni, interprete
    race.ts        turni, movimenti, coda degli effetti, fine gara
    game.ts        creazione partita, draft, selezione, applyCommand
    bots.ts        CPU
    tracks.ts      piste (dati) e validazione
    simulation.ts  partite CPU contro CPU
    sandbox.ts     gare di prova costruite a mano
    *.test.ts      test Vitest
  persistence/   salvataggio in localStorage (partita, libreria dei Babbi creati, sandbox)
  ui/            componenti React (menu, setup, draft, gara, risultati, catalogo, editor, sandbox)
  styles.css
docs/
  RULES_DECISIONS.md  decisioni di regolamento non coperte dalla specifica
  PROGRESS.md         stato del progetto e test
```

Il motore espone `createGame(config)`, `getLegalCommands(state, playerId)` e
`applyCommand(state, command)`: ogni comando restituisce un nuovo stato (quello vecchio non viene
toccato), e con lo stesso seme e gli stessi comandi la partita è identica.

## Creare i propri Babbi

Dal menu, **Crea i tuoi Babbi** apre l'editor:

- **Identità**: nome, nome del potere, tipo e una forza da 1 a 10 che le CPU usano nel draft.
- **Aspetto**: pelle, capelli, maglia, cappello, barba e occhiali, con anteprima dal vivo.
- **Potere**: da 1 a 10 regole. Ogni regola dice *quando* scatta (inizio gara, inizio turno, prima di
  muoversi, al posto del tiro, dopo il tiro, quando si muove, quando qualcuno si ferma sulla sua
  casella, quando sorpassa o viene sorpassato, quando dovrebbe inciampare o arretrare…), *se*
  valgono fino a due condizioni (posizione in gara, dado, casella speciale su cui si trova…),
  *cosa* succede (avanzare o arretrare, inciampare, punti per sé, punti tolti o rubati agli altri
  giocatori, teletrasporti, ritorno alla partenza, scambio di posto, turno extra, passi in più,
  dado minimo, un dado in più, movimento annullato, ritiro, modifica o raddoppio del dado, anche
  pagando con un inciampo) e *a chi* (anche «tutti i Babbi più indietro/avanti» a pari merito),
  con quantità fisse o «per ogni Babbo» sulla casella, davanti o dietro, e un limite facoltativo
  (una volta per giro o N volte per gara). Ci sono anche condizioni su distanze e punti, più dadi
  insieme, dado massimo, passi triplicati o all'indietro, ritiri imposti agli altri, movimento senza
  dado, premi e chiusura di fine gara, arrivo esatto al traguardo e un **secondo effetto** collegato
  al primo («e poi…» oppure «se non può, allora…»). Infine un Babbo può **copiare** il potere di un altro,
  **pronosticare** il proprio dado o il vincitore, **sfidare a duello** ai dadi ed **eliminare** dalla
  gara. L'editor propone solo combinazioni che il motore sa giocare e scrive da solo la
  descrizione in italiano; si può sostituirla con un testo proprio.

I Babbi creati compaiono nel catalogo e, dalla schermata di una nuova partita, si sceglie quali
mettere nel mazzo (anche senza i 66 del gioco, se sono almeno 4). Ogni partita conserva una copia
dei Babbi personalizzati con cui è iniziata: modificarli dopo non cambia le partite in corso.

**Importa o esporta** produce un file JSON (`format: "corsa-dei-babbi/babbi"`) da mandare a un
amico o da tenere come copia; all'importazione i testi troppo lunghi vengono accorciati, le
combinazioni non ammesse corrette e gli identificativi già usati sostituiti.

## Sandbox

Dal menu, **Sandbox** apre una gara di prova:

- **Preparazione**: da 2 a 6 Babbi (anche quelli creati nell'editor), ognuno con il suo giocatore,
  la casella di partenza e l'eventuale inciampo; l'ordine dell'elenco è l'ordine di turno. Si
  sceglie la pista, da 1 a 6 giocatori umani o CPU, una sequenza di dadi imposti (fino a 60, poi si
  tira a caso), il seme e se applicare i poteri d'inizio gara.
- **In gara**: si gioca normalmente, oppure *Gioca il turno* e *Fino all'arrivo* fanno decidere la
  CPU al posto di chiunque. Durante la gara si possono aggiungere altri dadi imposti; *Annulla*
  torna indietro di una mossa (fino a 100) e mette in pausa le CPU; *Ricomincia* riparte con le
  stesse impostazioni, lo stesso seme e gli stessi dadi.
- **Esporta** scarica un JSON (`format: "corsa-dei-babbi/sandbox"`) con impostazioni, seme,
  podio, punti e registro completo degli eventi.

La sandbox non tocca la partita salvata: la gara di prova vive solo in memoria e i dadi imposti
esistono soltanto lì, quindi non si possono usare per barare in una partita normale. Si ricordano
solo le impostazioni della preparazione.

## Salvataggi

La partita in corso e le impostazioni stanno in `localStorage` sotto la chiave
`corsa-dei-babbi.save.v1`; i Babbi creati nell'editor sotto `corsa-dei-babbi.babbi.v1`; le
impostazioni della sandbox sotto `corsa-dei-babbi.sandbox.v1`. Un
salvataggio di versione diversa o danneggiato viene ignorato e si riparte dal menu; un Babbo non
valido viene scartato. Nessun dato lascia il dispositivo.
