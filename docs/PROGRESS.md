# Stato del progetto

Ultimo aggiornamento: 22 dicembre 2026 · ruleset `babbi-1.1` · versione 0.1.0

## In sintesi

La partita locale è completa e giocabile da 2 a 20 giocatori, umani e CPU: draft, scelta segreta,
gare con tutti i poteri, punteggi, risultati e ripresa dopo il refresh. C'è l'editor per creare
nuovi Babbi dentro l'app, con import/export JSON, e la sandbox per provare le combinazioni di
poteri. Mancano l'editor di piste, il simulatore nell'interfaccia e il multiplayer remoto (P2).

## Milestone

| Area | Stato | Note |
|---|---|---|
| Progetto Vite + React + TypeScript strict, ESLint, Vitest | fatto | `base: './'` per GitHub Pages |
| Motore puro separato dalla UI, comandi immutabili, PRNG con seme | fatto | `src/engine/` |
| Configurazione 2–20 giocatori, umani/CPU, colori, seme | fatto | estensione oltre i 6 della specifica |
| Draft a serpentina e distribuzione casuale | fatto | variante doppia a 3 inclusa |
| Selezione segreta con passaggio del dispositivo | fatto | schermata solo con almeno 2 umani |
| Gara: fasi del turno, coda effetti, sorpassi, caselle speciali, limiti anti-ciclo | fatto | |
| Poteri | fatto (66 originali: 28 iniziali + 26 ispirati all'espansione + 12 fatti con le regole dell'editor) | deviazione: non i 36 archetipi, vedi `RULES_DECISIONS.md` §1 |
| Punteggi, podio scalabile, pareggi, primo giocatore della gara dopo | fatto | |
| CPU | fatto | solo informazioni pubbliche, velocità regolabile, pausa |
| Salvataggio automatico e ripresa | fatto | `localStorage`, versione di schema e ruleset |
| Interfaccia: menu, setup, draft, gara, cronaca, risultati, catalogo, regole | fatto | responsive fino a 375 px |
| Ottimizzazione per iPhone | fatto | pista compatta (6–8 colonne, pedine accavallate, «+N»), barra su una riga, gara affiancata in orizzontale, pulsanti d'avvio e «Salva» fissi in basso, campi a 16 px, niente zoom da doppio tocco |
| Gara rapida | fatto | |
| Pubblicazione su GitHub Pages | fatto | https://albisiot.github.io/corsa-dei-babbi/ a ogni push su `main` |
| Build a file singolo | fatto | `npm run build:single` |
| Sandbox: 2–6 Babbi, proprietari, pista, caselle, inciampi, ordine, dadi imposti, turno o gara automatici, annulla, export | fatto | `src/engine/sandbox.ts`, `src/ui/Sandbox.tsx`; mai salvata come partita |
| Editor di Babbi con poteri a regole, import/export JSON | fatto | `src/engine/custom.ts`, `src/ui/Editor.tsx` |
| Blocchi in più: seconda condizione, caselle speciali, dado in più, «non arretra», punti tolti/rubati | fatto | `src/engine/custom.ts`, `src/engine/race.ts` |
| Blocchi piccoli: torna alla partenza, «per ogni…», tutti gli ultimi/primi, raddoppio del dado con inciampo, movimento annullato | fatto | `src/engine/custom.ts`, `src/engine/race.ts` |
| Blocchi dai documenti: condizioni su distanze e punti, dado e movimento, effetti collegati, fine gara | fatto | `src/engine/custom.ts`, `src/engine/race.ts` |
| Editor: copia dei poteri, pronostici, duelli, eliminazione | fatto | `src/engine/custom.ts`, `src/engine/race.ts` |
| Editor: trasformazioni, poteri annullati, bluff, scambio di giocatori, ordine dei turni e altri blocchi speciali | fatto | `src/engine/custom.ts`, `src/engine/race.ts`, `src/engine/custom.personaggi.test.ts` |
| Editor di piste | da fare | `registerTrack` e `validateTrack` già pronti |
| Simulatore nell'interfaccia (Web Worker, CSV/JSON) | da fare | oggi esiste come test (`npm run simulate`) |
| Test end-to-end nel browser (Playwright) | da fare | verifiche manuali eseguite, vedi sotto |
| PWA / gioco offline installabile | da fare | |
| Multiplayer su più dispositivi | non previsto | richiede un server di sincronizzazione |

## Test automatici

`npm test`: 376 test in 13 file, tutti verdi.

- `src/engine/rules.test.ts`: punteggi e posti a premio, ordini del draft, mazzo a 20 giocatori,
  validazione della configurazione e delle piste, movimenti, caselle, sorpassi, fine gara, pareggi,
  comandi illegali, immutabilità, campionati CPU completi da 2 a 20 giocatori, variante doppia,
  gara rapida, determinismo, salvataggio e ripresa.
- `src/engine/abilities.test.ts`: ogni Babbo del catalogo ha un handler, e per ciascuno dei 28
  c'è almeno un caso in cui il potere scatta e uno in cui non deve scattare.
- `src/engine/abilities.espansione.test.ts`: lo stesso per i 26 Babbi del secondo gruppo, più la catena
  Automobilista–Karaoke–scorciatoia.
- `src/engine/simulation.test.ts`: 90 campionati CPU (3–8 giocatori, 360 gare); fallisce se una
  gara si blocca o se un Babbo vince più del 60% delle gare.
- `src/engine/custom.test.ts`: correzione e descrizione delle regole, validazione, ogni momento
  delle regole personalizzate in gara (modificatori, dado, arrivi, sorpassi, traguardo, inciampo,
  scelte facoltative, bersaglio a scelta, al posto del tiro, turno extra, inizio gara, Copione,
  Valigione, anti-ciclo) e campionati CPU con Babbi personalizzati.
- `src/engine/custom.blocchi.test.ts`: i blocchi ispirati ai documenti, provati ricreando 15 personaggi;
  ogni combinazione offerta dall'editor è valida e descritta; campionati CPU con regole casuali.
- `src/engine/custom.sfide.test.ts`: eliminazione, duelli, pronostici e copia dei poteri, anche in
  campionati CPU che li mescolano con i Babbi del gioco.
- `src/persistence/storage.test.ts`: salvataggi validi accettati, corrotti o di altre versioni
  rifiutati.
- `src/persistence/library.test.ts`: esportazione e reimportazione, identificativi in conflitto,
  file non validi.
- `src/engine/sandbox.test.ts`: caselle, inciampi, ordine e proprietari, dadi imposti prima e
  durante la gara, poteri d'inizio gara sì/no, impostazioni non valide, turno e gara automatici
  riproducibili, dadi imposti vietati fuori dalla sandbox, export, Babbi creati nell'editor.
- `src/persistence/sandbox.test.ts`: impostazioni salvate mancanti, rotte o fuori misura.

### Corrispondenza con i test di accettazione della specifica

| Test | Stato |
|---|---|
| T01, T02, T32 (draft) | coperti |
| T03, T04, T11 (movimento, inciampo, frecce) | coperti; T04 adattato ai poteri originali |
| T23 (gara chiusa con eventi pendenti), T26 (pareggio finale) | coperti |
| T24 (salvataggio durante una scelta), T25 (determinismo) | coperti |
| T27 (dati corrotti) | coperto per i salvataggi e per l'import dei Babbi |
| T28 (build sotto sottocartella) | coperto: il sito gira sotto `/corsa-dei-babbi/` |
| T29 (campionati CPU) | coperto ed esteso a 7, 10, 13, 16 e 20 giocatori |
| T31 (scelte hot-seat) | verificato a mano nel browser; le CPU usano solo dati pubblici |
| T05–T10, T12–T22, T30, T33–T35 | riferiti a archetipi non presenti; sostituiti dai test per Babbo |

## Verifiche manuali nel browser

- Campionato completo di 4 gare con 1 umano e 3 CPU: draft, selezione, gare, risultati, classifica
  finale; ripresa corretta dopo il refresh; nessun errore in console.
- 20 giocatori (3 umani, 17 CPU) su schermo da telefono: schermata di passaggio del dispositivo,
  pista affollata leggibile, gara completata con 6 posti a premio.
- Editor: creazione di un Babbo con due regole, salvataggio, importazione di 4 Babbi, duplica ed
  elimina con conferma, catalogo con filtro «creati da te», gara rapida con soli Babbi creati
  (draft, potere sul dado scelto dal giocatore, ripresa dopo il refresh), layout da telefono;
  nessun errore in console.
- Sandbox: Ciclista alla casella 3 e dadi «6 1» usati in ordine; «+3» aggiunto in gara e usato da
  *Gioca il turno*; *Annulla* con CPU in pausa; *Fino all'arrivo*, *Esporta* (JSON con 58 eventi) e
  *Ricomincia*; Zia Razzo (creata nell'editor) in mano a un umano: scelta «Raddoppia il dado: 6 →
  12» a schermo, poi turno saltato per l'inciampo; layout a 375, 800 e 1000 px; partita salvata
  identica prima e dopo; nessun errore in console.
- iPhone (misure emulate nel browser dell'app, non Safari reale): pista intera visibile insieme al
  pannello delle scelte a 375×667, 375×548 (iPhone SE con le barre di Safari), 390×664, 667×375,
  667×325, 844×340; nessuno sbordo laterale in nessuna schermata; campi di testo a 16 px; pulsanti
  «Inizia il campionato», «Via alla gara!», «Prova la gara» e «Salva» sempre visibili; sandbox con 6
  Babbi sulla Sagra (caselle speciali, «+2» per le pedine in più, strumenti richiudibili); computer
  (1280×800) e tablet (768×1024) invariati; nessun errore in console.

## Prossimi passi suggeriti

1. Partite vere con amici per confermare il bilanciamento (il Golfista sembra il più forte).
2. Nuovi Babbi originali creati con l'editor (o aggiunti al catalogo del gioco).
3. Editor di piste con import/export JSON.
4. Simulatore nell'interfaccia (Web Worker, CSV/JSON).
5. Test Playwright del flusso principale.
