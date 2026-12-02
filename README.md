# Altrove — 0.10.0

Applicazione web installabile (PWA) per iPhone, offline-first, senza dipendenze esterne.
Questa versione contiene **solo dati dimostrativi**: hotel, indirizzi, telefoni, contatti e tassi sono inventati.

## Cosa c'è nella cartella

```
docs/   (pubblicata da GitHub Pages)
  index.html, styles.css, manifest.webmanifest, sw.js
  js/app.js      interfaccia e flussi
  js/model.js    validazione archivio, date nel fuso del viaggio, cambi, riepiloghi, CSV
  js/db.js       persistenza locale (IndexedDB)
  js/icons.js    icone lineari disegnate in codice
  icons/         icone della schermata Home
  demo/
    viaggio-demo.json           archivio dimostrativo (13 giorni dal 26/11 all'8/12/2026)
    viaggio-demo-v2.json        stesso viaggio, "aggiornato": per il test di import senza perdita spese
    test-json-rotto.json        JSON sintatticamente non valido
    test-struttura-errata.json  JSON valido ma con hotel inesistente e data duplicata
```

Nessuna libreria, nessun CDN, nessun font remoto, nessun account, nessuna chiamata a servizi AI.
L'unica cosa che viaggia in rete è il codice dell'app al primo caricamento (e i controlli di aggiornamento quando c'è rete).

## Architettura in una riga

Google Sheets (fonte di verità) → `viaggio.json` (formato portabile) → importato **a mano** nella PWA → tutto resta sul telefono.
Le spese vivono solo sul telefono finché non le esporti (backup JSON o CSV con le colonne della scheda SPESE).

Il codice pubblicato online è generico e contiene solo la demo. **I dati personali non vengono mai pubblicati**: entrano nel telefono solo tramite il file che importi tu.

## Che cosa è stato verificato e come

Collaudo automatico in Chromium con profilo iPhone 13 (non Safari: il test su iPhone resta indispensabile). 22 controlli su 22 superati:
primo avvio online e messa in cache; riapertura a freddo offline; programma del giorno nel fuso Asia/Shanghai; giorno di trasferimento con check-out e check-in;
modalità tassista; conversione offline; spesa offline e sua conservazione dopo chiusura; importo non valido rifiutato; import di un archivio aggiornato senza perdita delle spese;
JSON rotto e JSON con errori strutturali rifiutati lasciando intatto l'archivio; ritorno all'archivio precedente; esportazione backup e CSV;
ripristino del backup su un "telefono nuovo"; secondo ripristino senza duplicati; nessun errore JavaScript.

## Limiti iOS: verificato, probabile, da collaudare

| Tema | Stato | Dettaglio |
|---|---|---|
| Funzionamento offline dopo installazione | Documentato da Apple/WebKit, da collaudare | Service worker e cache funzionano nelle app aggiunte alla schermata Home. |
| Dati del browser ≠ dati dell'icona | Molto probabile | Su iOS l'app installata ha uno spazio separato da Safari. Il collaudo va fatto **dall'icona**, non da Safari. |
| Rimuovere l'icona cancella i dati | Molto probabile | Prima di rimuoverla o reinstallarla: esporta un backup. |
| Cancellazione dopo 7 giorni di non uso (ITP) | WebKit dichiara che le app sulla schermata Home ne sono escluse | Resta il rischio di sgombero in caso di spazio esaurito. L'app chiede l'archiviazione persistente e ne mostra l'esito. |
| PWA e Comandi Rapidi non condividono file | Certo (sandbox) | La PWA non può leggere da sola la cartella dei dati nell'app File. Lo scambio avviene con il selettore file (import) e il foglio di condivisione (export). |
| Aprire un Comando Rapido dalla PWA (`shortcuts://run-shortcut?name=…`) | Da collaudare | Funziona da Safari; dalla PWA installata è plausibile ma non garantito. Non c'è ritorno automatico alla PWA. |
| Aprire la PWA da un Comando Rapido | Probabilmente no | "Apri URL" apre Safari, non l'icona installata (con dati separati). |
| Condivisione/salvataggio file (backup) | Supportato da iOS 15 | Usa il foglio di condivisione: "Salva in File", AirDrop, Messaggi. |
| Pronuncia cinese offline | Da collaudare | Dipende dalla voce cinese scaricata in Impostazioni › Accessibilità › Contenuto letto. |
| Schermo sempre acceso in modalità tassista | Da collaudare | Wake Lock nelle app installate: affidabile solo su iOS recenti. |

## Rischio più concreto per il viaggio: la Cina

Google (Fogli, Drive, Apps Script) e spesso GitHub sono bloccati o lenti in Cina continentale senza VPN o eSIM con instradamento estero.
Conseguenze di progetto: l'app non deve mai aver bisogno della rete dopo l'installazione (è così), l'ultimo export dal foglio va fatto **prima della partenza**,
e gli aggiornamenti durante il viaggio sono "quando capita" (Macao, VPN, eSIM).

## Due telefoni

Ogni iPhone ha il suo archivio e le sue spese. Le spese hanno un identificativo unico e il nome del telefono:
Il secondo telefono esporta un backup e lo manda con AirDrop; sul primo si fa "Ripristina da backup" e le spese si **uniscono** senza duplicati. Funziona già in questo MVP.

## Collaudo su iPhone (dopo la pubblicazione)

1. Apri l'indirizzo in **Safari** → Condividi → **Aggiungi alla schermata Home**.
2. Apri l'app **dall'icona** → "Carica dati dimostrativi". Aspetta 5 secondi e chiudi l'app dal multitasking.
3. Modalità aereo **e** Wi-Fi spento. Riapri dall'icona: deve comparire "Oggi".
4. Programma: scorri i giorni; il 30/11 è un giorno di trasferimento.
5. Hotel → "Mostra al tassista": nome e indirizzo cinese a schermo intero.
6. Soldi → Converti: 80 CNY devono dare 10,00 EUR (tasso demo 8, etichettato DIMOSTRATIVO).
7. Nuova spesa: 35,50 CNY → Salva. Chiudi l'app dal multitasking, riaprila: la spesa c'è.
8. Archivio e backup → Importa → `viaggio-demo-v2.json` (salvalo prima in File). Il programma mostra "[VERSIONE 2]", la spesa resta.
9. Importa `test-json-rotto.json` e `test-struttura-errata.json`: devono essere rifiutati, nulla cambia.
10. Esporta backup → Salva in File. Elimina la spesa, poi "Ripristina da backup": la spesa NON torna (l'eliminazione è più recente: comportamento voluto). Per verificare il ripristino completo: un secondo telefono installa l'app, carica la demo, ripristina il tuo backup.
11. Altro → Comandi Rapidi e app → "Controllo IP": si deve aprire Comandi Rapidi ed eseguire il comando.
12. Altro → Frasario → una frase → Pronuncia.
13. Archivio e backup → in fondo "Spazio locale": annota se "Persistente" è sì o no.

Annota per ogni punto: OK / KO / comportamento diverso.

## Piano

- **Fase 1 (questa):** MVP con demo, collaudo su iPhone.
- **Fase 2:** Apps Script che genera `viaggio.json` dal foglio (con le validazioni già presenti nell'app), percorso Drive → File → Importa; aggiornamento tassi online con fonte e data; documenti PDF importati nella PWA e consultabili offline (da verificare su iOS) oppure aperti via Comandi Rapidi; foto ricevute.
- **Fase 3:** sincronizzazione spese verso la scheda SPESE (upsert per `id_spesa`, eliminazioni comprese) oppure, più semplice, CSV da incollare; schema 1.1 con nomi di campo neutri (`nome_locale` invece di `nome_cinese`) per i viaggi futuri.

## Traduttore (0.2.0)

La traduzione la fa il Comando Rapido, con l'azione Apple "Traduci testo": nessuna chiave API, nessun servizio a pagamento, e **funziona anche offline** (verificato su iPhone il 28/11/2026) purché l'app Apple Traduci sia installata e Italiano e Cinese siano scaricati. L'incolla richiede sempre il tocco su "Incolla" nel menu di iOS: è un limite di sicurezza di WebKit, non aggirabile.
La PWA non può ricevere direttamente il risultato da Comandi Rapidi (sandbox), quindi lo scambio passa dagli appunti:

1. In Frasario scrivi la frase e tocca **Traduci**: si apre il comando con il testo già passato (`shortcuts://run-shortcut?name=…&input=text&text=…`).
2. Il comando traduce, **copia la traduzione** e te la mostra.
3. Torni all'app, tocchi **Incolla traduzione** (iOS chiede il permesso di incollare): la vedi a tutto schermo, puoi farla pronunciare e **salvarla in "Le mie frasi"**. Le frasi salvate restano sul telefono e finiscono nei backup.

Il nome del comando sta nell'archivio (`"traduttore": {"comando": "Traduci viaggio", "etichetta_origine": "Italiano", "bcp47": "zh-CN"}`), non nel codice.

Comando da creare (anche con la generazione in linguaggio naturale), nome esatto **Traduci viaggio**:
- riceve testo in input; se non arriva nulla, chiede di scrivere il testo;
- Traduci testo: da Italiano a Cinese (mandarino, semplificato);
- Copia negli appunti il risultato;
- Mostra il risultato.

Per tradurre una risposta in cinese verso l'italiano, o per dialogare, l'app Traduci di Apple in modalità Conversazione è più adatta: non ha senso rifarla.

## Fase 2: export dal foglio Google

`apps-script/Codice.gs` è uno script da incollare nel foglio (Estensioni › Apps Script). Aggiunge il menu **Travel Assistant** con due voci:
- **Controlla i dati**: elenca errori bloccanti e campi da completare, non scrive nulla;
- **Esporta l'archivio per l'app**: se non ci sono errori, aggiorna `viaggio.json` nella cartella Drive del foglio (sempre lo stesso file, privato). Se ci sono errori non scrive nulla e resta valido l'ultimo file buono.

Lo script non modifica il foglio. Legge i valori come appaiono (date AAAA-MM-GG, errori `#REF!` compresi) e applica le stesse validazioni dell'app, più controlli di coerenza (hotel che non coprono la notte, buchi nel calendario, contatti senza numero).
La sezione `CONFIG` in cima è l'unica parte specifica di ogni viaggio: in questo repository è volutamente generica.

Sull'iPhone: app **Viaggio › Altro › Archivio e backup › Importa archivio aggiornato › Sfoglia › Google Drive › viaggio.json** (serve l'app Google Drive attiva come posizione in File), oppure scarica prima il file in File.

## 0.10.0, Guide del giorno

- **Programma a card.** Ogni attività è una card in una di tre varianti, scelte dal `tipo`: esperienza (immagine grande e guida), compatta (ristoranti, tempo libero), logistica (voli, treni, hotel: orario e documenti in primo piano). I trasferimenti semplici sono righe compatte fra le card.
- **Blocco pratico sempre visibile:** luogo, indirizzo locale con copia, come arrivare, da sapere, avvertenze.
- **Azioni pertinenti:** Mappa, Biglietti, Documenti, Sito, Tassista, Spesa. Una sola risorsa si apre subito, più risorse aprono un elenco. Le mappe statiche si aprono come immagini ingrandibili.
- **Guida interna** (`#guida/<guida_id>/<attivita_id>`): sezioni nell'ordine dell'archivio, galleria, indirizzo, collegamenti, fonti. Si apre dall'immagine o da "Scopri il luogo e cosa vedere"; Indietro riporta allo stesso giorno e alla stessa posizione.
- **Guida a tendine:** immagine, titolo, nome locale, orario, introduzione, avvertenze, azioni e indirizzo restano sempre visibili; le altre sezioni si aprono una per una, con Apri tutto e Chiudi tutto.
- **Hotel una volta sola nella giornata:** se una card di check-in o check-out si riferisce con certezza a un hotel, porta lei alla scheda e la riga in fondo non si ripete. La regola non legge i titoli (vedi `hotelLinks` in `docs/js/model.js`); nei casi dubbi restano sia la card sia le righe degli hotel.
- **Riepiloghi a tendina** in fondo ai giorni con attività: documenti, spostamenti, note, testo originale. Nei giorni di cambio città l'intestazione mostra origine e destinazione, prese dalle schede degli hotel.
- **Immagini in un pacchetto a parte**, importato da Archivio e backup, che mostra quante sono presenti e quali mancano. Stanno in un database separato: quello con archivio, spese e spunte resta alla versione 1.
- **Schema 1.4**, descritto in `SCHEMA.md`. Gli archivi precedenti continuano a funzionare.
- **Generatore:** `node tools/pacchetto-immagini.mjs --archivio viaggio.json --sorgente <cartella> --uscita <cartella>` ridimensiona, comprime, toglie i metadati e scrive pacchetto e resoconto. Le immagini del viaggio non entrano mai nel repository.
- Sincronizzazione, regole di unione, backup e pacchetto della famiglia non sono stati modificati.
- Verifiche: `tests/guide.cjs` (card, guida, pacchetti validi e non validi) e `tests/aggiornamento.cjs` (dalla 0.9.1 con dati, aggiornamento interrotto, vecchia finestra aperta, ritorno alla 0.9.1). Su Chromium con profilo iPhone: il collaudo sui telefoni resta necessario.

## 0.9.2, Protocolli in testa alle Emergenze

- Un contatto il cui `tipo` comincia con "Protocollo" è un insieme di istruzioni, non un recapito: compare in testa alla schermata Emergenze, in un riquadro evidente, e non fra i contatti ordinari.
- Ordine: prima i protocolli validi ovunque (zona vuota o che non è una tappa del viaggio, per esempio "Tutte le tappe"), poi quelli della tappa di oggi, poi i contatti come prima. I protocolli delle altre tappe sono in fondo, in una tendina chiusa.
- Il testo delle note viene diviso in passi: "1) … 2) …" diventano passi numerati, "TITOLO IN MAIUSCOLO:" diventa un'intestazione, ogni periodo va a capo.
- Se la nota cita l'identificativo di una frase dell'archivio (per esempio "frase F12"), sotto il protocollo compare il pulsante che la apre a schermo intero, come nel Frasario.
- Telefono e link sono facoltativi. Nessun identificativo o testo del viaggio è scritto nel codice: tutto arriva dall'archivio. Un archivio senza protocolli si vede come prima.
- Ogni blocco della schermata è una tendina chiusa all'inizio: protocolli, singoli contatti, hotel, protocolli delle altre tappe. Intestazione tutta toccabile, più tendine aperte insieme, Apri tutto / Chiudi tutto. Lo stato resta finché l'app è aperta.
- Un numero di soccorso (tipo o nome con "emergenz" o "soccors") con stato "Verificato…" resta chiamabile anche a tendina chiusa.
- Più numeri nello stesso campo telefono, separati da virgola o punto e virgola, diventano un pulsante ciascuno; negli hotel il nome sta sopra i pulsanti.
- Test: `tests/sos.cjs`.

## 0.9.1, Intestazione fissa ovunque

L'intestazione compatta (titolo, freccia indietro dove serve, X per la Home) resta visibile scorrendo su tutte le pagine tranne la Home: Hotel e scheda hotel, Soldi, modulo spesa, Altro, Frasario, Comandi Rapidi, Emergenze, Archivio, Impostazioni, Famiglia. Tolti i titoli ripetuti sotto l'intestazione.

## 0.9.0, Bagagli in due viste e promemoria

- **Bagagli**: vista per persona (categorie a tendina con contatore) e vista per bagaglio (valigie, trolley, zaini, "Indossato alla partenza", valigia riservata agli acquisti), con quantità ripartite e proprietario accanto a ogni oggetto. Le spunte sono coerenti fra le due viste, con stato parziale; i pezzi non ancora assegnati a un bagaglio impediscono alla voce di risultare pronta. Schema 1.3 (vedi `SCHEMA.md`); con un archivio 1.2 resta la sola vista per persona.
- **Intestazione fissa** in Preparazione, Bagagli, Cose da fare, Scadenze e Programma: titolo, freccia indietro e X restano visibili scorrendo.
- **Programma**: niente scheda di check-out, solo l'hotel di arrivo o in cui si resta; Documenti del giorno subito dopo il programma, senza quelli degli hotel; sezioni vuote nascoste.
- **Scadenze**: promemoria interni distinti dalle scadenze dei fornitori (`natura`); "data verificata" al posto di "verificata".
- **Cose da fare**: ordinate per scadenza, raggruppate per giorno, scadute e imminenti evidenziate, completate a parte.
- **Promemoria**: ogni scadenza si può aggiungere al Calendario di iOS con un file `.ics` (identificativo stabile: reimportarlo aggiorna l'evento, non lo duplica; orari come istanti UTC; avviso incluso). Per le scadenze senza orario l'app ne propone uno modificabile. Lo stato "inviata al calendario" resta sul telefono e non equivale a "fatto". Da collaudare su iPhone: l'app non può verificare che l'evento sia stato davvero aggiunto.
- Nessuna modifica al motore di unione e sincronizzazione.

## 0.8.0, Sincronizzazione con un tocco

Altro › Famiglia › **Attiva la sincronizzazione** su un telefono, poi **Invita un telefono**: l'invito è un file da passare con AirDrop e da aprire con Ricevi. Da quel momento in Home c'è il tasto **Aggiorna**, che riceve i dati degli altri, li unisce con le stesse regole dello scambio manuale e invia i propri. **Pubblica il viaggio alla famiglia** distribuisce un archivio aggiornato: agli altri compare il tasto "Aggiorna il viaggio".

- Il servizio online è una cassetta postale: riceve solo contenuti cifrati sul telefono (AES-GCM a 256 bit). La chiave sta sui telefoni e nell'invito, mai sul servizio, nei backup o nei pacchetti dello scambio manuale.
- Niente tempo reale e niente lavoro in background: l'app aggiorna quando si tocca Aggiorna. Senza rete funziona come prima e lo scambio con AirDrop resta identico.
- Nessuna libreria esterna: `docs/js/sync.js` usa solo `fetch` e WebCrypto. Indirizzo del progetto e chiave pubblicabile sono nel codice: sono pubblici per natura, i dati sono protetti dalle regole di accesso (schema in `servizio/schema.sql`) e dalla cifratura.
- Con i dati dimostrativi la sincronizzazione non si attiva.
- Test: `tests/sincronizzazione.cjs` usa un servizio simulato. La prova con il servizio vero va fatta sui telefoni.

## 0.7.1, Scadenze visibili in viaggio

Dalla partenza la sezione Preparazione sparisce, come prima, ma le scadenze restano: una voce **Scadenze** in Altro e, se ce n'è una in arrivo, una riga in Home con la prossima. Bagagli e cose da fare restano nascosti in viaggio; le spunte sono conservate.

## 0.7.0, Famiglia: scambio manuale fra i telefoni (Passo 1)

Non è una sincronizzazione automatica e l'app non la presenta come tale: nessun servizio online, nessuna dipendenza nuova.

- **Altro › Famiglia**: chi usa questo telefono (scelto fra i partecipanti dell'archivio, impostazione individuale), ultimo pacchetto ricevuto da ciascun partecipante (direttamente, oppure riferito tramite un altro telefono), modifiche locali non ancora in un pacchetto, **Condividi** e **Ricevi**.
- **Lo stato non promette ricezioni**: dopo Condividi l'app dice "Pacchetto creato e condivisione avviata" e "Nessuna nuova modifica locale". Non può sapere se gli altri hanno ricevuto e unito il file. Chi unisce novità arrivate da un altro telefono viene avvisato che il terzo le avrà solo con un nuovo pacchetto.
- **Pacchetto della famiglia** (`tipo: "famiglia"`, `versione_famiglia: 1`): spese del viaggio comprese le eliminazioni, spunte dei bagagli, stato delle cose da fare; a richiesta l'archivio. Mai impostazioni, frasi personali, tassi manuali.
- **Unione** in una sola transazione, con le regole dei backup: per ogni voce vince la modifica più recente, nessun duplicato, un'eliminazione non ricompare da un pacchetto vecchio. Le date devono avere il fuso esplicito (un file senza fuso viene rifiutato con la spiegazione; i file creati finora dall'app lo hanno sempre), sono confrontate come istanti (salvate in UTC) e a parità di istante vale una regola fissa uguale su tutti i telefoni (per le spese vince l'eliminazione, poi un ordinamento del contenuto): i telefoni arrivano allo stesso stato in qualunque ordine si scambino i pacchetti. Dettaglio in `SCHEMA.md`. Prima di unire l'app mostra che cosa cambia.
- **Date mancanti o non valide**: una spunta o una spesa senza data di modifica valida fa rifiutare il file all'importazione. Se sul telefono ne esistono già (salvate da versioni precedenti), il backup le conserva in una sezione a parte e resta ripristinabile; il pacchetto della famiglia le lascia fuori e lo dice.
- **Chi ha fatto cosa**: ogni spesa porta `registrata_da` e `modificata_da`, ogni spunta `da` (identificativo del partecipante). Campi facoltativi, compatibili con i backup esistenti. L'identità è dichiarata sul telefono, non autenticata: serve a capirsi in famiglia, non è una prova.
- **Orologi**: un pacchetto con modifiche datate più di 10 minuti nel futuro viene rifiutato con la spiegazione, perché falserebbe "vince la più recente".
- **Telefono nuovo**: "Ricevi dalla famiglia" nella schermata iniziale installa viaggio e dati condivisi senza copiare le impostazioni di chi invia.
- **Archivio aggiornato**: se il pacchetto contiene un archivio diverso, l'app lo segnala e lascia scegliere; il precedente resta recuperabile.
- **Difetto corretto**: un archivio già validato (dentro un backup) perdeva l'istante di partenza quando veniva rivalidato al ripristino.

Da verificare su iPhone reale: AirDrop dall'app installata, dove iOS salva il file ricevuto, numero di tocchi per chi riceve.
Test: `bash tests/run.sh`, 354 controlli su 354; `tests/famiglia.cjs` simula due telefoni con profili separati.

## 0.6.1, ritocchi dal collaudo su iPhone della 0.6.0

La 0.6.0 è stata collaudata e accettata su iPhone reale il 29/11/2026 (margini su iPhone 17, swipe, Mappe, servizio dei cambi vero, cambi nel backup).
Due ritocchi chiesti nel collaudo:

- su ogni pagina tranne la Home c'è una **X in alto a destra** che riporta alla Home (area di tocco 44 punti). I collegamenti "indietro" esistenti restano;
- nelle righe dei tassi online resta l'etichetta "online" con la sola data. Il nome del servizio compare una volta, nella riga "Fonte dei tassi online", perché l'attribuzione è una condizione d'uso del servizio.

Test: `bash tests/run.sh`, 294 controlli su 294.

## Revisione UX Altrove 0.6.0

Le 15 decisioni sono in [ROADMAP.md](ROADMAP.md); lo stato per ID, i test eseguiti e le prove ancora da fare su iPhone sono in [RAPPORTO-UX-ALTROVE.md](RAPPORTO-UX-ALTROVE.md).
In breve: nome e icona Altrove (origine, `start_url`, database e formato dei backup invariati), pagina a guscio fisso (scorre solo il contenuto, tra barra di stato e barra in basso), SOS allineato alla data, Oggi al centro, swipe tra sezioni, azioni con bordo, scorciatoie uniformi, IP al posto di App, Mappe in Altro, completate richiudibili, Soldi con tre pulsanti, cambi online con conservazione offline.

**Unico servizio esterno**, accettato dalla proprietaria il 29/11/2026: i cambi arrivano da `https://open.er-api.com/v6/latest/EUR` (ExchangeRate-API, accesso libero, senza chiave né account). È una GET senza parametri, cookie o referrer: non trasmette archivio, spese o posizione. Al massimo una richiesta ogni 12 ore; per ogni valuta resta in IndexedDB (`cambi_online`) l'ultimo tasso valido con data e fonte, e vale offline. Una risposta parziale, non valida o più vecchia non cancella e non sovrascrive un tasso più recente. I tassi online entrano nel backup e il ripristino li unisce valuta per valuta (vince il più recente). Precedenza: manuale, poi online se non più vecchio dell'archivio, poi archivio; il manuale non viene mai sostituito dall'online.

## Preparazione 0.5.0 (fase D)

- **Schema 1.2** in parte: partenza (data, ora, fuso, luogo), partecipanti, bagagli, cose da fare, scadenze. Dettagli e limiti in [SCHEMA.md](SCHEMA.md).
- **Home prima della partenza**: la scheda Preparazione sta tra l'anteprima del programma e le azioni rapide, con Bagagli, Cose da fare, Scadenze e "Apri preparazione". Si raggiunge anche da Altro.
- **Preparazione**: conto alla rovescia (giorni, destinazione, orario e fuso della partenza, volo di andata con prenotazione e documenti); Bagagli per persona e Comune con avanzamento; Cose da fare con persona, scadenza, collegamento e stato (da fare, fatto, non necessario); Scadenze ordinate, ciascuna nel suo fuso, con fonte, stato di verifica e collegamento.
- **Dati dell'utente**: spunte e stati restano nel telefono (chiave `preparazione_utente`), separati dall'archivio importato, entrano nel backup e al ripristino si uniscono voce per voce (vince la modifica più recente). Un nuovo import del foglio non li cancella.
- **Navigazione**:
  - dentro Preparazione la scheda in basso evidenziata resta Oggi; "Oggi" in alto e la scheda Oggi riportano alla Home viaggio;
  - cambiando app o bloccando il telefono si resta dove si era; un ricaricamento nella stessa sessione resta in Preparazione;
  - un avvio completo riparte dalla Home viaggio.
- **Inizio del viaggio**: all'istante reale della partenza (data, ora e fuso, non il cambio di data a destinazione) Preparazione esce dalla Home e da Altro; i dati restano. Il controllo avviene ogni 20 secondi e al ritorno in primo piano, anche offline.
- **Limiti del ciclo di vita delle PWA su iOS**:
  - l'app aperta dall'icona parte sempre da `start_url` (`#oggi`), quindi un avvio completo torna alla Home anche senza il controllo di sessione;
  - se iOS chiude l'app in background per liberare memoria, il ritorno è un avvio completo e si riparte dalla Home: è il comportamento previsto, non un errore;
  - con l'app sospesa non gira codice: il passaggio al viaggio avviene al primo ritorno in primo piano;
  - nessuna notifica: le scadenze vanno portate a mano nel Calendario finché la fase E non decide come farlo.
- Test: `tests/preparazione.cjs` (37 controlli) e 26 controlli nuovi in `tests/modello.mjs`.

## Revisione UX 0.4.0 (Travel Companion)

- **Tema "Giada e porcellana"** con variabili CSS semantiche (organizzazione, denaro, strumenti, emergenze), contrasto verificato in chiaro e scuro.
- **Home viaggio automatica**, senza pulsante "Fatto":
  - mostra l'attività in programma adesso o la prossima, con "A seguire" e "Programma di oggi";
  - si aggiorna da sola al cambio di minuto e al ritorno in primo piano, anche offline;
  - le regole sono in [SCHEMA.md](SCHEMA.md).
- **Header**: data, giorno X di Y, destinazione ("Guangzhou → Macao" nei trasferimenti), ora locale, SOS.
- **Hotel** con Tassista sempre in vista. Nei trasferimenti c'è un Tassista per l'hotel da lasciare e uno per quello di stanotte.
- **Spesa rapida**:
  - il pulsante dice cosa salvi, per esempio "Salva 35,50 CNY", e non copre i campi;
  - l'app ricorda l'ultimo metodo di pagamento;
  - la località è quella prevista dall'itinerario;
  - la spesa si può aprire da un'attività, già compilata.
- Testo dinamico di iOS rispettato. Su un iPhone 13/14 la Home sta in una schermata, ma scorre se serve.
- Schema archivio: [SCHEMA.md](SCHEMA.md). La 1.1 è implementata, la 1.2 è una proposta. Gli archivi 1.0 continuano a funzionare.

## Consolidamento 0.3.0

- **Ripristino su telefono nuovo** direttamente dalla schermata iniziale ("Ripristina da backup" → "Ripristina tutto"). Il ripristino è una sola transazione: o va tutto a buon fine o non cambia nulla.
- **File importati trattati come non fidati**: si tengono solo i campi noti, convertiti in testo; link ammessi solo `https:`, `shortcuts:`, `tel:`, `mailto:`; codici lingua validati; date verificate come date reali; cambi con EUR = 1, nessuna valuta doppia, nessun valore non finito.
- **Tassi manuali legati al viaggio** (`id_viaggio`): un tasso inserito a mano vale solo per quel viaggio e finché l'archivio non porta un tasso con data uguale o più recente. I tassi manuali della 0.2 vengono assegnati al viaggio attivo al momento dell'aggiornamento.
- **Backup confermato**: esportare apre il salvataggio, ma il backup conta solo dopo "Sì, salvato".
- **Spese**: un solo salvataggio anche con tocchi ripetuti (identificativo fissato all'apertura del modulo).
- **Modalità tassista**: avviso rosso se l'indirizzo non è marcato come verificato.
- **CSV**: i testi che inizierebbero con `= + - @` vengono neutralizzati per Excel/Fogli.
- **Aggiornamenti**: l'app si ricarica solo quando tocchi "Aggiorna", e non se stai compilando una spesa non salvata. In Archivio e backup c'è "Pronta offline: sì/no".
- **Controllo prima della pubblicazione**: `node tools/verifica-pubblicazione.mjs` blocca backup, archivi non dimostrativi, CSV/PDF, email, numeri lunghi (codici prenotazione), PIN e termini privati, anche in file rinominati. Il workflow `.github/workflows/pages.yml` pubblica il sito solo se il controllo passa: per attivarlo, in Settings › Pages la Source deve essere **GitHub Actions**. I termini privati (es. cognomi, codici) si mettono nel secret `TERMINI_PRIVATI`, mai nel codice.

Limite: il controllo protegge il **sito pubblicato**; il repository resta pubblico, quindi un file con dati reali committato per errore sarebbe comunque visibile nel repository. Per questo il controllo va eseguito anche prima di ogni commit.
