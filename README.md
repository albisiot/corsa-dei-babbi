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
- **28 Babbi originali**, ognuno con un potere funzionante e testato (catalogo consultabile nel gioco).
- **2 piste**: *Viale della Domenica* (senza caselle speciali) e *Sagra del Caos* (frecce, stelle,
  caselle che fanno inciampare).
- **CPU** con euristiche che usano solo informazioni pubbliche, velocità regolabile e pausa.
- **Da 2 a 20 giocatori**: oltre i 5 Babbi in gara i posti a premio crescono (fino a 6).
- **Salvataggio automatico** nel browser: dopo un refresh la partita riprende dal punto esatto.
- Interfaccia in italiano, adatta a telefono, tablet e desktop; tema chiaro o scuro secondo il sistema.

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
    babbi.ts       catalogo dei 28 Babbi
    abilities.ts   poteri: hook per ogni fase del turno
    race.ts        turni, movimenti, coda degli effetti, fine gara
    game.ts        creazione partita, draft, selezione, applyCommand
    bots.ts        CPU
    tracks.ts      piste (dati) e validazione
    simulation.ts  partite CPU contro CPU
    *.test.ts      test Vitest
  persistence/   salvataggio in localStorage
  ui/            componenti React (menu, setup, draft, gara, risultati, catalogo)
  styles.css
docs/
  RULES_DECISIONS.md  decisioni di regolamento non coperte dalla specifica
  PROGRESS.md         stato del progetto e test
```

Il motore espone `createGame(config)`, `getLegalCommands(state, playerId)` e
`applyCommand(state, command)`: ogni comando restituisce un nuovo stato (quello vecchio non viene
toccato), e con lo stesso seme e gli stessi comandi la partita è identica.

## Salvataggi

La partita in corso e le impostazioni stanno in `localStorage` sotto la chiave
`corsa-dei-babbi.save.v1`. Un salvataggio di versione diversa o danneggiato viene ignorato e si
riparte dal menu. Nessun dato lascia il dispositivo.
