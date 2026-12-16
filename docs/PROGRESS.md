# Stato del progetto

Ultimo aggiornamento: 16 dicembre 2026 · ruleset `babbi-1.0` · versione 0.1.0

## In sintesi

La partita locale è completa e giocabile da 2 a 20 giocatori, umani e CPU: draft, scelta segreta,
gare con tutti i poteri, punteggi, risultati e ripresa dopo il refresh. Mancano gli strumenti di
game design della priorità P1 (editor, sandbox, simulatore nell'interfaccia) e il multiplayer
remoto (P2).

## Milestone

| Area | Stato | Note |
|---|---|---|
| Progetto Vite + React + TypeScript strict, ESLint, Vitest | fatto | `base: './'` per GitHub Pages |
| Motore puro separato dalla UI, comandi immutabili, PRNG con seme | fatto | `src/engine/` |
| Configurazione 2–20 giocatori, umani/CPU, colori, seme | fatto | estensione oltre i 6 della specifica |
| Draft a serpentina e distribuzione casuale | fatto | variante doppia a 3 inclusa |
| Selezione segreta con passaggio del dispositivo | fatto | schermata solo con almeno 2 umani |
| Gara: fasi del turno, coda effetti, sorpassi, caselle speciali, limiti anti-ciclo | fatto | |
| Poteri | fatto (28 originali) | deviazione: non i 36 archetipi, vedi `RULES_DECISIONS.md` §1 |
| Punteggi, podio scalabile, pareggi, primo giocatore della gara dopo | fatto | |
| CPU | fatto | solo informazioni pubbliche, velocità regolabile, pausa |
| Salvataggio automatico e ripresa | fatto | `localStorage`, versione di schema e ruleset |
| Interfaccia: menu, setup, draft, gara, cronaca, risultati, catalogo, regole | fatto | responsive fino a 375 px |
| Gara rapida | fatto | |
| Pubblicazione su GitHub Pages | fatto | https://albisiot.github.io/corsa-dei-babbi/ a ogni push su `main` |
| Build a file singolo | fatto | `npm run build:single` |
| Sandbox nell'interfaccia | da fare | il motore supporta già dadi imposti (`forcedDice`) |
| Editor di Babbi e piste, import/export JSON | da fare | `registerTrack` e `validateTrack` già pronti |
| Simulatore nell'interfaccia (Web Worker, CSV/JSON) | da fare | oggi esiste come test (`npm run simulate`) |
| Test end-to-end nel browser (Playwright) | da fare | verifiche manuali eseguite, vedi sotto |
| PWA / gioco offline installabile | da fare | |
| Multiplayer su più dispositivi | non previsto | richiede un server di sincronizzazione |

## Test automatici

`npm test`: 105 test in 4 file, tutti verdi.

- `src/engine/rules.test.ts`: punteggi e posti a premio, ordini del draft, mazzo a 20 giocatori,
  validazione della configurazione e delle piste, movimenti, caselle, sorpassi, fine gara, pareggi,
  comandi illegali, immutabilità, campionati CPU completi da 2 a 20 giocatori, variante doppia,
  gara rapida, determinismo, salvataggio e ripresa.
- `src/engine/abilities.test.ts`: ogni Babbo del catalogo ha un handler, e per ciascuno dei 28
  c'è almeno un caso in cui il potere scatta e uno in cui non deve scattare.
- `src/engine/simulation.test.ts`: 90 campionati CPU (3–8 giocatori, 360 gare); fallisce se una
  gara si blocca o se un Babbo vince più del 60% delle gare.
- `src/persistence/storage.test.ts`: salvataggi validi accettati, corrotti o di altre versioni
  rifiutati.

### Corrispondenza con i test di accettazione della specifica

| Test | Stato |
|---|---|
| T01, T02, T32 (draft) | coperti |
| T03, T04, T11 (movimento, inciampo, frecce) | coperti; T04 adattato ai poteri originali |
| T23 (gara chiusa con eventi pendenti), T26 (pareggio finale) | coperti |
| T24 (salvataggio durante una scelta), T25 (determinismo) | coperti |
| T27 (dati corrotti) | coperto per i salvataggi; l'import JSON non esiste ancora |
| T28 (build sotto sottocartella) | coperto: il sito gira sotto `/corsa-dei-babbi/` |
| T29 (campionati CPU) | coperto ed esteso a 7, 10, 13, 16 e 20 giocatori |
| T31 (scelte hot-seat) | verificato a mano nel browser; le CPU usano solo dati pubblici |
| T05–T10, T12–T22, T30, T33–T35 | riferiti a archetipi non presenti; sostituiti dai test per Babbo |

## Verifiche manuali nel browser

- Campionato completo di 4 gare con 1 umano e 3 CPU: draft, selezione, gare, risultati, classifica
  finale; ripresa corretta dopo il refresh; nessun errore in console.
- 20 giocatori (3 umani, 17 CPU) su schermo da telefono: schermata di passaggio del dispositivo,
  pista affollata leggibile, gara completata con 6 posti a premio.

## Prossimi passi suggeriti

1. Partite vere con amici per confermare il bilanciamento (il Golfista sembra il più forte).
2. Sandbox nell'interfaccia: scegli pista, posizioni e dadi per provare le combinazioni.
3. Editor di piste con import/export JSON.
4. Test Playwright del flusso principale.
