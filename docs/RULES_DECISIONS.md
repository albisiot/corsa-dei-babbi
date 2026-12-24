# Decisioni di regolamento

Ruleset: `babbi-1.2` (costante `RULESET_VERSION` in `src/engine/game.ts`). Ogni modifica che
cambia l'esito di una partita a parità di seme deve aumentare questa versione: i salvataggi di una
versione diversa vengono ignorati.

Questo file raccoglie le scelte non determinate dalla specifica
(documento di lavoro iniziale, non incluso nel repository) e quelle che se ne discostano di
proposito.

## 1. Identità e contenuti

- **Nome**: *Corsa dei Babbi* (richiesto dal committente al posto del nome di lavoro "Race Chaos").
- **Tema**: "babbi" nel senso di papà buffi, ognuno con una mania (navigatore, barbecue, divano,
  telecomando…). Tutto il testo è in italiano.
- **Catalogo originale di 28 Babbi, non i 36 archetipi della sezione 4.** La specifica chiede
  identità, nomi, testi e illustrazioni originali e vieta di riprodurre materiale protetto. Invece
  di rivestire uno per uno i 36 personaggi del gioco da tavolo, il catalogo è stato progettato da
  zero con le stesse famiglie di meccaniche (dadi, velocità, controllo, reazioni, punti, turno,
  copia). È quindi una deviazione esplicita dal requisito "P0 = 36 archetipi" e dai test
  T05–T10, T12–T22, T30, T33–T35, che parlano di archetipi specifici: al loro posto ci sono test
  positivi e negativi per ciascuno dei poteri (`src/engine/abilities.test.ts`).
- **Grafica**: i Babbi sono disegnati in SVG dal codice (`src/ui/Sprite.tsx`), niente emoji,
  immagini esterne o asset di terzi. Font: Lilita One e Nunito (Google Fonts, licenza OFL).

### Catalogo

| Babbo | Potere | Tipo | Effetto |
|---|---|---|---|
| Babbo Navigatore | Ricalcolo il percorso | dadi | Fino a 3 volte per gara, dopo il tiro può ritirare il dado. Tiene il nuovo risultato. |
| Babbo Pantofola | Passo costante | velocità | Il dado vale sempre almeno 3 passi: 1 e 2 contano come 3. La faccia del dado non cambia. |
| Babbo Barbecue | Chiosco della grigliata | punti | Quando un altro Babbo si ferma sulla sua casella (escluso il via), +1 punto. Massimo 2 per gara. |
| Babbo Telecomando | Pausa pubblicità | controllo | Una volta per gara, prima di muoversi, fa inciampare un altro Babbo in gara. |
| Babbo Fai-da-te | Lo giro io | dadi | Una volta per gara, dopo il tiro capovolge il dado (7 meno il tiro). |
| Babbo Natale | Slitta trainata | velocità | Se all'inizio del movimento è ultimo (anche a pari merito), +2 passi. |
| Babbo Tassista | Salga, la porto io | reazioni | Quando un altro Babbo si ferma sulla sua casella (escluso il via e chi arriva in taxi), avanzano entrambi di 2. |
| Babbo Brontolone | Ai miei tempi… | controllo | Chi inizia il movimento principale dalla sua casella (escluso il via) ha −2 passi. |
| Babbo Palestrato | Giorno di gambe | velocità | Invece di tirare può muoversi di 4. Due turni di fila: a fine movimento inciampa. |
| Babbo Cuoco | A tavola! | controllo | Una volta per gara, prima di muoversi, teletrasporta sulla sua casella chi è fino a 3 caselle davanti. |
| Babbo Divano | Pisolino | velocità | Invece di tirare resta fermo: al turno dopo il movimento principale vale il doppio +1. |
| Babbo Pescatore | Abbocca! | punti | Quando il dado finale è 1, +1 punto (e si muove comunque di 1). |
| Babbo Golfista | Drive potente | dadi | Con un 6 tira ancora una volta e aggiunge il risultato. |
| Babbo Fotografo | Foto di gruppo | punti | Quando si ferma con almeno altri 2 Babbi, +1 punto. Massimo 2 per gara. |
| Babbo Automobilista | Clacson | controllo | Chi lo sorpassa arretra di 1 alla fine del proprio movimento. |
| Babbo Maratoneta | Fiato lungo | velocità | Dalla seconda curva (casella 15) in poi, +2 passi al movimento principale. |
| Babbo Ragioniere | Pari o dispari | dadi | Prima di tirare dichiara pari o dispari: indovina +2 passi, sbaglia −1. |
| Babbo Burlone | Ride delle disgrazie | reazioni | Quando un Babbo davanti a lui ottiene 1 come dado finale, avanza di 2. Una volta per giro. |
| Babbo Briscola | Carta su carta | dadi | Fino a 2 volte per gara sostituisce il suo tiro con l'ultimo dado finale di un altro Babbo. |
| Babbo Ciclista | In scia | velocità | +2 passi se inizia il movimento principale su una casella con altri Babbi (escluso il via). |
| Babbo Valigione | Bagaglio pesante | velocità | Né altri Babbi né caselle possono farlo arretrare o teletrasportarlo indietro. |
| Babbo Zen | Respira | punti | Non inciampa mai: ogni volta che dovrebbe, guadagna 1 punto. |
| Babbo Capostazione | Fischio di partenza | turno | Una volta per gara, dopo il suo movimento, gioca subito un turno extra. |
| Babbo Copione | Faccio come te | copia | All'inizio di ogni suo turno copia il potere del Babbo in testa (mai un altro Copione). |
| Babbo Smartphone | Aggiornamento in corso | turno | Parte dalla casella 5 ma salta il primo movimento. |
| Babbo Tifoso | Coro da stadio | reazioni | Quando un altro Babbo lo sorpassa avanza di 1. Una volta per giro. |
| Babbo col Cane | Il cane tira | velocità | All'inizio di ogni suo turno, se c'è qualcuno davanti, avanza di 1 (anche se inciampato). |
| Babbo Karaoke | Stonato | controllo | Chi si ferma sulla sua casella (escluso il via) arretra di 1. |

### 1b. Secondo gruppo: 26 Babbi (ruleset 1.1)

Prendono spunto dalle meccaniche dell'espansione Second Wind, con nomi, testi e numeri originali.
Dieci spunti sono rimasti fuori perché chiedono regole che il gioco non ha: eliminazione di un
Babbo, scelte segrete fra due giocatori, reazioni facoltative fuori turno, scambio di
proprietario, Babbi supplementari nelle gare dopo, copia o annullamento dei poteri altrui.

| Babbo | Potere | Tipo | Effetto |
|---|---|---|---|
| Babbo Retromarcia | Marcia sbagliata | velocità | Se è ultimo da solo il suo dado vale il triplo; se è in testa da solo innesca la retromarcia e si muove all'indietro. |
| Babbo Parcheggio | Quel posto è mio | controllo | Una volta per gara, prima di muoversi, può scambiarsi di posto con un Babbo fino a 6 caselle davanti a lui. |
| Babbo Passeggiata | Senza fretta | punti | Ha −1 passo al movimento principale, ma se la gara finisce e lui non ha superato la seconda curva guadagna 4 punti. |
| Babbo Motorino | Me lo presti? | velocità | Parte in sella a un motorino: +2 passi al movimento principale. Chi si ferma sulla casella di chi guida (escluso il via) glielo porta via, bonus compreso. |
| Babbo Tallonatore | Fiato sul collo | turno | Se finisce il suo turno esattamente 1 casella dietro a un altro Babbo, gioca un turno extra. Il turno extra non ne dà un altro. |
| Babbo Affittacamere | Tassa di soggiorno | punti | Chi si ferma sulla sua casella (escluso il via) gli deve 1 punto. Se il giocatore non ne ha, il Babbo appena arrivato inciampa. |
| Babbo Deltaplano | Troppo in alto | velocità | Ha +3 passi al movimento principale, ma se il suo dado finale è 6 precipita: resta fermo e inciampa. |
| Babbo Invidioso | L'erba del vicino | controllo | Fino a 2 volte per gara, prima di muoversi, può far inciampare il Babbo in testa, se è davanti a lui. |
| Babbo Condominio | Assemblea straordinaria | controllo | Una volta per gara, prima di muoversi (non dal via), convoca sulla sua casella tutti i Babbi entro 5 caselle, davanti e dietro: arrivano e inciampano. |
| Babbo Vigile | Senso vietato | controllo | Quando un altro Babbo ha 3 come dado finale, si muove all'indietro. |
| Babbo Tombola | Ogni numero un premio | dadi | Oltre a muoversi, in base al dado finale: 1: niente. 2: guadagna 1 punto. 3: chi è più avanti tra gli altri inciampa. 4: turno extra. 5: chi è più avanti tra gli altri arretra di 2. 6: inciampa lui dopo il movimento. I Babbi al via non subiscono nulla. |
| Babbo Fungaiolo | Il posto segreto | velocità | Se nessun altro Babbo è sulla sua casella o a 1 casella di distanza, può muoversi di 5 passi senza tirare. |
| Babbo Bussolotto | Tre dadi al bar | dadi | Tira tre dadi: se almeno due sono uguali si muove del doppio di quel numero, altrimenti usa il più basso. |
| Babbo Cognato | Anch'io, anch'io! | reazioni | Quando un altro Babbo ha tirato, tira anche lui: se esce lo stesso numero avanza di 2. Al massimo una volta per giro. |
| Babbo Raccomandato | Conosce qualcuno | velocità | Parte dalla casella 4 invece che dal via. |
| Babbo Rimonta | Adesso li prendo | velocità | +1 passo al movimento principale ogni 2 Babbi davanti a lui, fino a un massimo di +2. |
| Babbo Guastafeste | Così non vale! | reazioni | Quando un altro Babbo tira un 6 per muoversi, lo costringe a ritirare (una volta per tiro) e avanza di 1, al massimo una volta per giro. Non vale per chi tira tre dadi. |
| Babbo Pattinatore | Scivolata artistica | reazioni | Quando un altro Babbo lo sorpassa, inciampa. Ma se è inciampato non salta il turno: si rialza, tira lo stesso e ha +1 passo. |
| Babbo Fenomeno | Guardate, senza mani! | dadi | Dopo il tiro può aggiungere altri dadi, uno alla volta, finché ognuno è più alto del precedente. Se uno è uguale o più basso, resta fermo e inciampa. |
| Babbo Rimorchio | Gancio traino | velocità | Fino a 3 volte per gara, prima di muoversi, può agganciarsi al Babbo più vicino davanti a lui: si sposta sulla casella subito dietro. |
| Babbo Trofeo | Bacheca piena | velocità | +1 passo al movimento principale se il suo giocatore ha almeno 3 punti, +2 se ne ha almeno 6. |
| Babbo Pallone | Il pallone è mio | punti | All'inizio del suo turno, se tutti gli altri Babbi in gara sono almeno 7 caselle davanti a lui, si porta via il pallone: la gara finisce subito e lui guadagna 3 punti. I posti non ancora assegnati restano vuoti. |
| Babbo Allenatore | Forza, campione! | punti | Il Babbo che gioca subito dopo di lui è il suo campione e ha +1 passo al movimento principale. Se il campione arriva primo, l'Allenatore guadagna 3 punti. |
| Babbo Selfie | Sorpasso in diretta | punti | Quando il suo movimento principale sorpassa almeno un Babbo, guadagna 1 punto. Massimo 2 punti per gara. Se taglia il traguardo in quel movimento, niente foto. |
| Babbo Barzelletta | La sapete l'ultima? | controllo | Gli altri Babbi che tirano sulla sua casella o a 1 casella di distanza (escluso il via) ridono troppo: il loro dado vale al massimo 3 passi. |
| Babbo Giardiniere | Irrigazione | controllo | Fino a 2 volte per gara, prima di muoversi, può aprire il tubo: tira un dado e fa inciampare tutti i Babbi davanti a lui fino a quella distanza. |

Decisioni:

- **Movimento all'indietro** (Retromarcia, Vigile): non sorpassa nessuno e si ferma al via. Due
  inversioni si annullano; più Vigili valgono come uno. Il Vigile guarda la faccia finale del dado,
  non i passi. Il Valigione non può essere mandato indietro dal Vigile: resta fermo.
- **Motorino**: è un oggetto legato a chi lo guida, non al potere: il Copione non lo copia. Passa a
  chi si ferma sulla casella di chi guida, non a chi viene raggiunto.
- **Affittacamere**: non riscuote dai Babbi del suo stesso giocatore, e una sola volta per ospite
  nella stessa catena di effetti.
- **Tombola**: «chi è più avanti tra gli altri» comprende tutti i pari merito ed esclude chi è al via.
- **Bussolotto**: la faccia del dado, per i poteri che la guardano, è il numero scelto. Il
  Guastafeste non lo fa ritirare.
- **Fenomeno**: la faccia del dado è il primo tiro; i dadi aggiunti sono passi in più.
- **Barzelletta**: limita il dado, non i bonus; il raddoppio del Bussolotto si applica dopo.
- **Pallone**: automatico, all'inizio del turno, anche se è inciampato. Conta solo chi è ancora in gara.
- **Allenatore**: il campione è il prossimo Babbo ancora in gara nell'ordine di turno, quindi può
  cambiare se qualcuno arriva. Il premio vale solo per il 1° posto.
- **Passeggiata**: la seconda curva (casella 15) compresa vale come «non superata».
- **Automobilista**: arretra lo stesso Babbo al massimo una volta per catena di effetti. Prima, con
  un Karaoke sulla casella dopo e una scorciatoia, la catena si ripeteva fino al limite tecnico.

### 1c. Terzo gruppo: 12 Babbi con le regole dell'editor (ruleset 1.2)

Riprendono le meccaniche rimaste fuori dal secondo gruppo, più due già presenti in forma più mite
(Rivale accanto a Cognato, Turbo accanto a Trofeo). Non hanno codice proprio: le regole sono in `RULES`
(`src/engine/babbi.ts`) e usano gli stessi blocchi dell'editor, con le decisioni della sezione 3b.

| Babbo | Potere | Tipo | Effetto |
|---|---|---|---|
| Babbo Luna Piena | Fame di mezzanotte | controllo | Quando il suo dado è 1 o 2 si trasforma in lupo per il resto della gara: da quel momento chi viene sorpassato da lui è eliminato. |
| Babbo Poker | Faccia da poker | dadi | Invece di tirare può scegliere in segreto da 1 a 6 passi. L'avversario che gioca prima di lui prova a indovinare: se ci riesce, resta fermo. |
| Babbo Arbitro | Rivediamola al VAR | controllo | Quando un Babbo davanti a lui ha tirato, può fargli ritirare il dado. Una volta sola per turno. |
| Babbo Sosia | Al posto suo | copia | Il primo altro Babbo che sta per vincere la gara viene eliminato prima del traguardo, e lui ne prende il potere. |
| Babbo Collezionista | Celo, manca! | copia | Quando il suo dado è 1 o 2 pesca un Babbo fuori gara e ne aggiunge il potere ai suoi, fino a fine gara. |
| Babbo Blackout | È saltata la corrente | controllo | I Babbi davanti a lui restano senza potere e hanno −1 passo al movimento principale. |
| Babbo Rivale | Questione personale | reazioni | Quando un Babbo davanti a lui tira il dado per muoversi, tira anche lui: se esce lo stesso numero, avanza di quel numero. |
| Babbo Bis | Un altro giro! | turno | Dopo la sua prima gara corre anche in tutte quelle successive, come Babbo in più del suo giocatore. |
| Babbo Compare | Dove vai tu, vengo io | velocità | Prima della gara sceglie un altro Babbo. All'inizio di ogni suo turno, se il compare è entro 5 caselle davanti o dietro, lo raggiunge sulla sua casella. |
| Babbo Turbo | Piede pesante | velocità | Ha +1 passo al movimento principale per ogni punto del suo giocatore. Ma se all'inizio del turno ha almeno 4 caselle di vantaggio su tutti, fonde il motore ed è eliminato. |
| Babbo Baratto | Facciamo cambio? | controllo | Alla fine del suo turno può scambiarsi di giocatore con un Babbo sulla sua casella o a 1 casella: le posizioni restano, cambia chi li guida. |
| Babbo Controfigura | Imparo la parte | copia | Prima della gara sceglie un altro Babbo in pista e ne copia il potere per tutta la gara. |

- **Rivale**: reagisce solo a chi è davanti. Contro tutti vinceva il 71% delle gare simulate; così il 23%.
- **Bis**: non è copiabile. Le CPU lo schierano il prima possibile e mai all'ultima gara.
- **Ruleset 1.2**: il mazzo più grande cambia le partite a parità di seme, quindi quelle iniziate con la 1.1
  non si riprendono. I Babbi creati nell'editor restano validi.

## 2. Numero di giocatori: da 2 a 20

La specifica copre 2–6 giocatori; il committente chiede fino a 20. Regole scelte
(`src/engine/rules.ts`):

| Giocatori | Babbi in squadra (4 gare) | Babbi a testa in gara | Babbi in gara |
|---|---:|---:|---:|
| 2 | 8 | 2 | 4 |
| 3 | 4 | 1 | 3 |
| 3, variante doppia | 8 | 2 | 6 |
| 4–20 | 4 | 1 | 4–20 |

- Squadra = gare × Babbi a testa in gara: con meno gare la squadra si riduce in proporzione.
- **Posti a premio** in base ai Babbi in gara: fino a 5 → 2 posti; 6–8 → 3; 9–12 → 4; 13–16 → 5;
  17–20 → 6. Così con molti concorrenti la gara non si chiude dopo due arrivi lasciando quasi
  tutti a mani vuote.
- **Punti per piazzamento**: l'ultimo posto a premio vale come il 2° della tabella 3.7 (1, 2, 2, 3
  nelle quattro gare) e ogni posto sopra vale 2 punti in più. Con 2 posti si ottiene esattamente
  la tabella della specifica (3/1, 4/2, 4/2, 5/3); a 20 giocatori in gara 1: 11/9/7/5/3/1.
  Con 1, 2 o 3 gare si usano le prime righe di (2), (1, 3), (1, 2, 3).
- **Mazzo**: servono giocatori × carte a testa. Quando superano i 66 Babbi (da 17 giocatori in su
  con 4 gare) il mazzo contiene più copie dello stesso Babbo, ognuna con un id di carta proprio.
  Due copie dello stesso Babbo possono trovarsi nella stessa gara: sono Babbi distinti a tutti
  gli effetti.
- **Draft**: ogni ondata mette sul mercato 2 carte per giocatore e ognuno ne sceglie 2 a
  serpentina (A B C … C B A); con 2 giocatori ondate da 8 e 4 scelte a testa (A B B A A B B A).
  Il primo a scegliere ruota di un posto a ogni ondata. Le ondate sono quante servono a riempire
  le squadre.

## 3. Turno e movimento

- **Fasi**: inizio turno (Copione aggiorna la copia, poi il Cane) → eventuale recupero
  dall'inciampo → poteri prima del movimento (Telecomando, Cuoco, Ragioniere) → azione (tiro, 4
  passi del Palestrato, pisolino del Divano) → rilanci (Navigatore) → poteri dopo il tiro
  (Fai-da-te, Briscola) → effetti sul dado finale (Pescatore, Burlone) → calcolo dei passi →
  movimento e reazioni → fine turno (crampi del Palestrato, turno extra del Capostazione).
- **Scelte facoltative solo nel proprio turno**: le scelte le fa il proprietario del Babbo attivo.
  Tutte le reazioni (Tassista, Karaoke, Automobilista, Tifoso, Burlone…) sono obbligatorie e
  automatiche, così non servono finestre di risposta per gli altri giocatori.
- **Inciampo**: un Babbo inciampato, al suo turno, si rialza e salta l'intero turno: niente
  poteri prima del movimento e niente tiro. Gli effetti di inizio turno (Cane) avvengono comunque,
  perché vengono prima del recupero. Un secondo inciampo mentre è già inciampato non si accumula.
- **Distanza minima 0**: i modificatori non rendono mai negativo il movimento principale.
  Un movimento di 0 non genera né spostamento né arrivo.
- **Sorpasso**: `from < posizione altrui < to`, calcolato sulle posizioni prima dello spostamento.
  Teletrasporti (Cuoco) non sorpassano nessuno ma possono attivare effetti d'arrivo.
- **Ordine di risoluzione**: quando più effetti scattano insieme si applica prima la casella, poi
  il Babbo attivo, poi gli altri nell'ordine di turno a partire dall'attivo. Gli effetti generati
  da un effetto si risolvono subito (in profondità), prima di quelli ancora in coda; ogni effetto
  ricontrolla le sue condizioni al momento dell'applicazione (es. "se è ancora su quella casella").
- **Tassista**: non scatta per chi arriva già in taxi, altrimenti due Tassisti si rilancerebbero
  all'infinito. Inoltre ogni Tassista accompagna lo stesso passeggero al massimo una volta per
  catena di effetti: con più Tassisti e una «fila alla cassa» la catena non può più ripetersi.
- **Valigione**: è immune agli spostamenti indietro causati da altri Babbi o dalle caselle; i suoi
  stessi effetti possono farlo arretrare.
- **Copione**: copia il potere del Babbo più avanti fra gli altri (se è lui in testa, copia chi
  lo segue più da vicino), mai un altro Copione; a pari merito sceglie il primo nell'ordine di
  priorità. I limiti d'uso per gara restano legati al Copione, non al Babbo copiato. Se i Babbi
  più avanti sono tutti Copioni tiene la copia precedente.
- **Smartphone**: la casella 5 iniziale è un posizionamento, non un movimento (niente arrivi né
  sorpassi); il primo movimento saltato funziona come un inciampo.
- **"Una volta per giro"**: il giro aumenta quando il turno torna al primo Babbo dell'ordine.
- **Limiti tecnici**: al massimo 400 effetti per singola azione (poi la catena si interrompe con un
  avviso nel registro) e 4000 turni per gara (poi la gara termina senza assegnare i posti residui).
  Nelle simulazioni nessuna gara ha mai raggiunto questi limiti.

## 3b. Poteri personalizzati (editor)

- **Formato**: ogni Babbo creato ha da 1 a 10 regole `quando / condizione / chi / effetto /
  quantità / facoltativo / limite`. `normalizeRule` corregge ogni combinazione non ammessa e
  `validateCustomBabbo` rifiuta quelle che non lo sono (anche nei file importati).
- **Dove scattano**: le regole automatiche si agganciano agli stessi punti dei poteri del gioco
  (inizio turno, dado, movimento, arrivi, sorpassi, traguardo) e seguono lo stesso ordine di
  risoluzione. Quelle del proprio turno («prima di muoversi», «dopo il tiro», «alla fine del
  turno») vengono chieste al giocatore se sono facoltative o hanno un bersaglio a scelta, dopo i
  poteri del gioco della stessa fase. Le scelte sul dado non vengono proposte se non
  cambierebbero nulla (es. trasformare un 6 in 6).
- **Al posto del tiro**: compare come opzione accanto a «Tira il dado»; il turno finisce dopo
  l'effetto, senza movimento principale.
- **Anti-ciclo**: un potere personalizzato non reagisce agli spostamenti causati da sé stesso, e in
  una stessa catena di effetti ogni regola scatta al massimo una volta per ciascun altro Babbo
  coinvolto.
- **Inizio gara**: «parte dalla casella N» è un posizionamento (come lo Smartphone), non un
  movimento. Gli altri effetti d'inizio gara si risolvono subito dopo la preparazione.
- **Turno extra**: si gioca subito dopo il turno in corso; non si concatena (un turno extra non ne
  genera un altro per lo stesso Babbo) e, se ne è già previsto uno, il Capostazione non lo offre.
- **Scambio di posto**: è atomico e fa scattare gli arrivi di entrambi; non sorpassa nessuno. Il
  Valigione non può essere scambiato all'indietro da altri.
- **«Quando dovrebbe inciampare»**: annulla l'inciampo e applica l'effetto alternativo (anche
  nessuno). Un Babbo già inciampato resta inciampato.
- **«Quando altri o una casella lo farebbero arretrare»**: vale per spostamenti all'indietro,
  teletrasporti più indietro e scambi che lo mandano indietro, causati da altri Babbi o da una fila
  alla cassa; i propri poteri non contano (come per il Valigione, che viene controllato prima).
  L'arretramento è annullato e si applica l'effetto alternativo. Se l'effetto ha come bersaglio
  «chi lo fa arretrare» e la causa è una casella, non succede nient'altro.
- **Seconda condizione**: deve valere insieme alla prima; non è ammessa con «sempre», uguale alla
  prima o non adatta al momento scelto.
- **Condizioni sulle caselle**: guardano la casella in cui si trova il Babbo in quel momento. Nelle
  reazioni «si ferma su una casella» guardano la casella d'arrivo prima della freccia, e l'effetto
  si applica anche se la freccia lo ha già spostato.
- **Punti tolti e rubati**: «perde punti» colpisce una volta ciascun giocatore coinvolto (mai il
  proprio, anche se ha più Babbi tra i bersagli). «Ruba punti» dà al proprio giocatore solo i punti
  che l'altro aveva davvero: i totali non scendono mai sotto zero.
- **Torna alla partenza**: è un teletrasporto alla casella 0; il Valigione e «quando lo farebbero
  arretrare» lo bloccano come ogni altro spostamento all'indietro causato da altri.
- **«Per ogni…»**: la quantità si moltiplica per il numero di altri Babbi sulla sua casella (mai
  alla partenza), davanti o dietro di lui, contati quando la regola scatta. Se il conto è zero la
  regola non scatta e non consuma i limiti d'uso. Non vale per il dado minimo, per la casella di
  partenza né per le quantità del dado.
- **Tutti i Babbi più indietro / più avanti**: tutti quelli a pari merito nella posizione estrema,
  compreso chi ha il potere se è tra loro (a differenza di «il Babbo più avanti», che sceglie uno
  degli altri). Non valgono per scambi, teletrasporti verso il bersaglio e furti, che vogliono un
  bersaglio solo.
- **Raddoppiare il dado**: raddoppia il dado del movimento dopo eventuali modifiche (anche se
  ritirato dopo) e prima di dado in più e passi extra; vale una volta per turno.
- **Prezzo dell'inciampo** (solo scelte sul dado): chi usa la scelta inciampa subito, ma l'inciampo
  vale dal movimento successivo e non tronca quello in corso. Le CPU lo contano come circa 3,5
  caselle perse e lo accettano solo se il guadagno è maggiore.
- **Movimento annullato**: un altro Babbo, al momento del movimento col dado, porta i passi a zero.
  Se più poteri lo annullano scatta solo il primo; il riposo del Divano resta da usare. Non si può
  annullare il proprio movimento.
- **Dado in più**: si tira quando il Babbo si muove col dado, dopo eventuali ritiri e modifiche, e
  si somma al tiro come il secondo tiro del Golfista. «Il dado vale almeno N» riguarda solo il primo
  dado; il raddoppio dei passi vale sul totale. Più regole che lo chiedono nello stesso movimento
  tirano un solo dado; quando il tiro è sostituito da un altro movimento non vale.
- **Secondo effetto**: «e poi» si applica dopo il primo, anche se il primo è stato impedito (es. dal
  Valigione); «se non può» vale se manca il bersaglio, se non ha punti da dare, se è già inciampato o
  se lo spostamento non cambierebbe nulla. Si decide quando tocca all'effetto. «Gli stessi Babbi»
  sono quelli colpiti o, con «se non può», solo quelli su cui il primo effetto non è riuscito. I
  compagni di squadra non pagano e non subiscono l'alternativa. Nelle regole che modificano il
  movimento il secondo effetto arriva a movimento finito.
- **Distanze**: «entro N caselle» conta la stessa casella e i due versi; al via nessuno è vicino a
  nessuno.
- **All'indietro**: due inversioni si annullano, e quelle imposte da più avversari valgono come una
  (come per il Vigile). **Dado massimo**: vince sul dado minimo; fra più limiti vale il più basso.
- **Più dadi**: nel «più alto/più basso» il dado scelto è quello che conta per i poteri; nella somma
  conta il primo e gli altri si aggiungono come un secondo tiro.
- **Ritiro imposto**: automatico, solo sul dado del movimento; ogni regola scatta una volta per tiro.
- **Movimento senza dado**: è un movimento principale, quindi valgono passi in più e simili.
- **Arrivo esatto**: annulla ogni avanzamento degli altri che supererebbe il traguardo, anche dovuto a
  poteri; chi ha il potere arriva normalmente.
- **Fine gara**: le regole valgono una volta, dopo i premi del podio, anche per chi è già arrivato, e
  muovono solo punti. «La gara finisce subito» non assegna i posti rimasti.
- **Avvisi**: l'editor segnala le regole senza limite che possono bloccare o troncare la gara, ma non
  le vieta; uno stallo viene chiuso dal limite tecnico di turni.
- **Eliminazione**: il Babbo esce subito dalla gara, senza posto né premi di fine gara; i suoi turni
  saltano. Se in pista ne resta uno solo, prende il primo posto libero e la gara finisce; se non ne
  resta nessuno, i posti rimasti non si assegnano.
- **Duello**: un dado a testa, a pari vince chi sfida. Non sono tiri di movimento, quindi non fanno
  scattare i poteri sul dado. La posta vale per chiunque vinca; il secondo effetto («se vince» / «se
  perde») riguarda solo chi ha il potere. Lo sfidato non può rifiutare.
- **Pronostico sul dado**: si dichiara prima di muoversi e si confronta con la faccia definitiva, dopo
  ritiri e modifiche. Se non si tira non vale. I limiti d'uso contano i pronostici, non i successi.
- **Pronostico sul vincitore**: si fa prima del primo turno, è pubblico e si può scegliere sé stessi. Si
  verifica quando viene assegnato il 1° posto. Chi prevede sé stesso e vince
  prende con «il primo posto a premio libero» anche il 2° premio; chi è stato eliminato non riscuote.
- **Copia**: il potere copiato si aggiunge alle regole di chi copia; se ne tiene uno solo alla volta,
  fino a una nuova copia o alla fine della gara. Non si copiano le regole d'inizio gara, le regole di
  copia né i poteri che agiscono solo alla partenza (Smartphone, Raccomandato, Motorino). I Babbi
  «pescati fuori gara» vengono dal mazzo della partita, esclusi quelli in pista. Una copia fatta prima
  di muoversi vale già in quel turno, tranne per i poteri del gioco che si scelgono in quella fase.
- **Versione delle regole**: era rimasta `babbi-1.1`, perché con i Babbi esistenti i risultati a parità di
  seme non cambiano (30 campionati confrontati).
- **Copione**: copia anche i poteri personalizzati; i limiti d'uso restano legati a chi li usa.
- **Partite salvate**: la configurazione della partita contiene una copia dei Babbi personalizzati,
  così la partita resta giocabile e riproducibile anche se la libreria cambia.
- **CPU**: valutano ogni regola con una stima in caselle (avanzare un avversario vale negativo,
  un inciampo circa 3,5 caselle, un punto circa 3, un punto rubato circa 6 perché sposta due
  totali) e usano la forza 1–10 indicata nell'editor per il draft. Per togliere o rubare punti
  contano solo quelli che l'avversario ha: non sprecano il turno contro chi non ne ha.

### Blocchi speciali dell'editor

Con questi blocchi ogni Babbo può avere fino a 10 regole. `RULESET_VERSION` era rimasta `babbi-1.1`: a
parità di seme le partite senza questi blocchi danno gli stessi risultati (30 campionati confrontati).
Unica eccezione voluta: il doppio premio a chi pronostica sé stesso e vince.

- **Trasformazione**: non fa nulla da sola; accende le regole con la condizione «se la regola N è già
  scattata», che resta vera per tutta la gara.
- **Potere annullato** (`aura`): si ricontrolla dopo ogni spostamento. Si valuta dal Babbo più indietro:
  un potere annullato non ne annulla altri. I passi e i punti già presi restano.
- **Copia continua** (`always`): cambia subito quando cambia il bersaglio. **Aggiungi un potere**
  accumula senza limite; le regole di partenza e di copia non si copiano mai.
- **Bluff**: il numero segreto lo indovina il primo avversario che precede nell'ordine dei turni. Non
  conta come tiro e non compare in cronaca finché non c'è la risposta. Le CPU non lo guardano.
- **Ritiro offerto o imposto**: una volta per regola e per turno, prima dei poteri di chi ha tirato.
- **Turno successivo**: l'ordine riparte da chi lo prende; chi viene saltato non recupera il turno.
- **Primo arrivo impedito** («sta per tagliare il traguardo»): vale solo per gli altri Babbi, mai per chi
  ha il potere.
- **Quando scatta il potere di un altro**: una volta per potere e per passo del turno; ciò che ne deriva
  non conta, altrimenti due Babbi così si rincorrerebbero.
- **Caselle occupate che non consumano passi**: solo nel movimento del turno.
- **Segue chi parte**: lo segue da solo, fin dove arriva, soltanto in avanti e anche al traguardo.
- **Scambio di giocatori**: si scambiano i proprietari in gara; posizioni e poteri restano ai Babbi.
- **Gare successive**: il Babbo corre in più, una sola iscrizione, senza consumare la carta scelta.
- **Pronostico su sé stesso**: se vince, chi prende «il primo posto libero» riceve anche il secondo premio.

## 3c. Sandbox

- **Gara di prova, non partita**: `createSandboxRace` costruisce direttamente una gara (senza
  draft né selezione) con `config.sandbox = true`. Lo stato vive solo nella schermata della
  sandbox e non passa mai per il salvataggio della partita; si salvano soltanto le impostazioni
  della preparazione.
- **Niente cheating nella modalità standard**: `withForcedDice` rifiuta gli stati che non sono di
  sandbox e l'interfaccia della partita normale non offre dadi imposti. I dadi imposti valgono per
  ogni tiro della gara, ritiri e dadi in più compresi, nell'ordine in cui sono scritti.
- **Ordine di turno**: l'ordine dell'elenco. Il primo giocatore è il proprietario del primo Babbo.
- **Poteri d'inizio gara**: facoltativi. Se attivi, possono spostare o far inciampare i Babbi dopo
  il piazzamento scelto (come in una gara normale).
- **Turno automatico**: *Gioca il turno* e *Fino all'arrivo* usano le euristiche delle CPU anche per
  i Babbi dei giocatori umani. *Annulla* mette in pausa le CPU, altrimenti rigiocherebbero subito la
  mossa annullata.
- **Seme**: con lo stesso seme, gli stessi dadi imposti e le stesse scelte la gara si ripete uguale.
  I dadi aggiunti durante la gara non entrano nelle impostazioni esportate, ma compaiono nel
  registro come tiri.
- **Limiti**: 2–6 Babbi, 1–6 giocatori, caselle da 0 alla penultima, fino a 60 dadi imposti.

## 4. Gara, punti e partita

- La gara termina appena tutti i posti a premio sono assegnati; gli effetti ancora in coda vengono
  scartati. Chi taglia il traguardo esce dalla gara: i suoi poteri non agiscono più e non conta per
  "davanti/dietro/in testa".
- Se in pista resta un solo Babbo e ci sono ancora posti liberi, prende il primo posto libero e la
  gara finisce. Se non resta nessuno, i posti residui non vengono assegnati.
- I bonus (stelle, poteri a punti) si sommano ai premi. Il totale di un giocatore non scende mai
  sotto zero. Il registro punti conserva il dettaglio per gara.
- **Primo giocatore**: gara 1 con uno spareggio col dado (vince il risultato più alto non
  condiviso; se non ce n'è uno, si ritira). Gare successive: nei formati a 2 Babbi per giocatore
  parte chi ha preso meno punti nella gara appena finita; negli altri casi il proprietario del
  Babbo rimasto più indietro tra quelli che non sono arrivati. Pareggi: spareggio col dado.
- **Ordine dei turni in gara**: a partire dal primo giocatore, in ordine di posto. Nei formati
  doppi l'ordine è prima il primo Babbo di ogni giocatore, poi il secondo di ognuno (A1 B1 A2 B2);
  ogni giocatore decide quale dei suoi due va per primo selezionandolo per primo.
- **Fine partita**: vince chi ha più punti; i pari merito condividono la vittoria.

## 5. Piste

| Pista | Lunghezza | Seconda curva | Caselle speciali |
|---|---:|---:|---|
| Viale della Domenica | 30 | 15 | nessuna |
| Sagra del Caos | 30 | 15 | 4: +2 · 7: stella · 10: inciampo · 13: −2 · 17: +3 · 21: stella · 24: inciampo · 27: −3 |

La sequenza di un campionato alterna le due piste partendo dal Viale. Frecce = spostamento
separato (che può far scattare altre caselle e reazioni); stella = +1 punto a chi si ferma;
inciampo = come un inciampo da potere. Via e traguardo non hanno effetti. `validateTrack`
rifiuta piste con effetti su via o traguardo, frecce senza valore o che portano prima del via, e
coppie di frecce che si rimandano a vicenda; una freccia che supera il traguardo porta al traguardo.

## 6. CPU

- Usano solo informazioni pubbliche: non vedono le scelte segrete non ancora rivelate né il seme.
- Il loro generatore casuale è separato da quello della partita (derivato dai contatori interni
  della partita e dal giocatore), così le decisioni delle CPU non spostano i dadi della gara e
  restano riproducibili.
- Euristiche: valore della casella d'arrivo per rilanci e scelte dopo il tiro; valutazione del
  Babbo con affinità per la pista nel draft e nella selezione; il Telecomando colpisce l'avversario
  più avanti dopo metà pista; il Capostazione usa il turno extra appena può.

## 7. Bilanciamento preliminare

Con i 66 Babbi (ruleset 1.2): 1.440 gare CPU da 3 a 8 giocatori, nessuna interrotta, circa 120 gare a
Babbo. I più forti sono Deltaplano 38%, Cognato 35%, Guastafeste e Rimonta 29%. I 12 nuovi vanno dal 24%
di Luna Piena all'11% di Poker e Baratto; il Bis vince il 6%, ma corre in più. Margine di errore circa 8
punti.

Con i 54 Babbi (ruleset 1.1): 632 gare CPU da 3 a 8 giocatori, nessuna interrotta, circa 65 gare a
Babbo. Tra i nuovi i più forti sono Deltaplano 43%, Fenomeno 42%, Trofeo 40%, Cognato 39% e
Pattinatore 38%. Il margine di errore è di circa 12 punti: servono partite vere per confermare.

I dati seguenti riguardano i soli 28 Babbi iniziali (ruleset 1.0).

Simulazione di `npm run simulate`: 90 campionati CPU da 3 a 8 giocatori (360 gare, nessuna
interrotta). Percentuale di gare vinte per Babbo, da prendere con cautela (circa 70 gare
ciascuno, margine di errore di diversi punti):

- più forti: Golfista 41%, Ragioniere 30%, Maratoneta 28%, Fai-da-te 28%, Navigatore 27%;
- più deboli in vittorie: Barbecue 2%, Burlone 6%, Valigione 7%, Fotografo 9%, Palestrato 10%.

Barbecue, Pescatore, Zen e Fotografo vincono poco ma portano in media 0,8–2 punti bonus per gara:
contano sul punteggio del campionato, non sul traguardo. Il Golfista è il primo candidato a un
ritocco (ad esempio un limite di usi per gara) se le partite vere confermano il dato.
Il test di simulazione fallisce se un Babbo supera il 60% di vittorie o se una gara si blocca.
