# Altrove — Visione e roadmap

Stato: decisioni di prodotto approvate; le funzionalità indicate come future non sono ancora implementate.
Questo documento integra il README tecnico, non lo sostituisce. Non contiene dati reali di viaggio.

## Visione

Un assistente, una guida turistica personalizzata e un diario operativo di viaggio.

Lo strumento deve ridurre lo sforzo necessario per viaggiare, non aggiungere attività da gestire. La complessità deve restare dietro le quinte. Preferire sempre la soluzione più semplice e affidabile, valutando anche tempo, fatica, costi e manutenzione.

## Decisioni approvate per il primo viaggio pilota

- Priorità: affidabilità offline su iPhone, usabilità, programma giornaliero, hotel, documenti, traduzione, spese ed emergenze.
- Home operativa: data e destinazione, prossima attività, accessi rapidi ben visibili, hotel e SOS. Il programma di domani appartiene alla sezione Programma, non alla Home.
- Tema grafico approvato: Giada e porcellana. Sfondo `#EDEFE9`, schede `#FEFDF8`, testo `#223A35`, organizzazione `#23685B`, denaro `#617F49`, strumenti `#645D8C`, emergenze `#B03E37`. Adeguare contrasto e modalità scura senza sacrificare leggibilità. Icone lineari uniformi, niente emoji decorative.
- Schede di approfondimento per attività e luoghi: storia, cultura, curiosità, cosa vedere, informazioni pratiche, indirizzi in lingua locale, gastronomia, alternative e collegamenti pertinenti. Il testo essenziale deve essere offline. Le foto sono opzionali e da collaudare.
- Collegamenti contestuali: mappe, siti, app, biglietti e altre azioni pertinenti, solo quando disponibili e verificati. Distinguere azioni offline da quelle che richiedono connessione.
- Google Sheets è la fonte organizzativa; mantenere leggibili le schede per l'utente e nascondere quelle puramente tecniche. Concordare lo schema delle attività prima di integrare l'export. Nessun dato reale nel repository.
- Registrazione delle spese rapida, con dettagli facoltativi, persistenza e backup.

## Decisioni UX successive alle anteprime

### Durante il viaggio
- La Home mostra l'ora locale del viaggio e seleziona automaticamente l'attività prevista adesso o la prossima, in base a data, orari e fasce definite nell'archivio. Aggiornare anche al ritorno in primo piano, senza rete.
- Nessun cursore di simulazione nell'interfaccia di uso normale e nessun pulsante «Fatto» per le attività del programma. L'orario trascorso non dimostra che un'attività sia stata svolta. Conservare il programma completo consultabile con un collegamento esplicito.
- La scheda dell'hotel e il pulsante Tassista devono rimanere immediatamente raggiungibili dalla Home. Nei giorni di trasferimento distinguere hotel di partenza e destinazione, e consentire di scegliere. Compattare gli elementi e evitare barre di scorrimento visibili nella Home normale senza rendere inaccessibili contenuti più lunghi o ingranditi; rispettare safe area e accessibilità.
- Confermati la nuova direzione grafica, il tema Giada e porcellana, gli accessi rapidi e SOS.

### Prima della partenza
La schermata pre-partenza con conto alla rovescia è approvata come pannello operativo «Preparazione», distinto dalla Home viaggio. Prima della partenza entrambe sono disponibili: Home viaggio come schermata iniziale (con anteprima del programma) e collegamento ben visibile a Preparazione, raggiungibile anche da Altro. Quando l'utente entra in Preparazione, mantenerla durante la sessione, anche al ritorno in primo piano; il pulsante Indietro o Oggi torna alla Home viaggio. Un nuovo avvio dopo chiusura completa torna alla Home viaggio. Su iOS verificare i limiti del ciclo di vita della PWA: se il sistema termina l'app in background, può essere trattato come nuovo avvio. All'inizio effettivo del viaggio secondo data/ora e fuso configurati (senza anticipare sulla base del solo cambio di data nella destinazione se la partenza è altrove), mostrare la Home viaggio e nascondere Preparazione dalla navigazione ordinaria, conservando liste e spunte nei dati e nei backup. Se mancano informazioni precise sulla partenza, concordare una regola esplicita prima dell'implementazione. Testare il passaggio anche offline e al ritorno in primo piano.

- Bagagli: selettore del partecipante, elenco personale spuntabile e possibilità di gestire gli elementi comuni; mostrare il progresso per persona. I nominativi e gli elementi reali provengono dall'archivio privato, non dal codice pubblico. Usare identificativi stabili per partecipante e voce.
- Cose da fare: checklist distinta dal programma durante il viaggio, con attività comuni o assegnate a una persona (installare/configurare app, preparare documenti, check-in ecc.), stato, eventuale scadenza e collegamento diretto verificato. Non inventare scadenze; distinguere ciò che è ancora da definire.
- Le spunte dei bagagli e delle cose da fare devono funzionare offline, essere conservate separatamente dall'archivio importato e incluse nei backup. Non promettere sincronizzazione automatica tra dispositivi; eventuale condivisione va progettata esplicitamente.
- Scadenze importanti: prevedere integrazione con il calendario nativo e relativi avvisi, preferibilmente tramite una soluzione semplice e verificabile su iPhone (es. Comando Rapido o esportazione di eventi). Impostare date, fusi, link e anticipi reali; evitare duplicati e chiedere conferma quando si aggiungono o modificano eventi. La PWA non deve essere l'unico meccanismo per avvisi a schermo chiuso. L'integrazione e il recapito degli avvisi sono da implementare e collaudare; non considerarli già disponibili.

## Funzione approvata: Idee per migliorare l'app

Da implementare prima del viaggio pilota, dopo il consolidamento tecnico. Scopo: raccogliere osservazioni reali mentre si usa lo strumento, senza dover ricordarle al ritorno.

Requisiti:
- Accesso dalla sezione Altro, con etichetta «Idee per migliorare l'app».
- Un semplice campo di testo; inserimento rapido, senza classificazioni obbligatorie.
- Data e ora automatiche nel fuso del viaggio; associazione al viaggio, alla giornata e alla destinazione prevista (non GPS).
- Identificativo stabile per ogni annotazione; possibilità di consultare, modificare ed eliminare.
- Funzionamento integralmente offline, anche dopo chiusura e riapertura.
- Conservazione separata dall'archivio itinerario importabile, così un aggiornamento non cancella le idee.
- Inclusione nei backup, ripristino compatibile con backup precedenti e protezione dai duplicati.
- Esportazione indipendente di tutte le osservazioni in un formato leggibile, per la revisione dopo il viaggio.

Criteri minimi di accettazione: annotazione creata senza rete, conservata dopo riapertura, modificabile, esportabile e ripristinabile; aggiornamento dell'app e dell'itinerario senza perdita delle annotazioni. Verificare su iPhone reale. Nessuna trasmissione automatica di osservazioni o informazioni personali.

## Roadmap

### Prima del viaggio pilota
Consolidare la sicurezza e la persistenza; collaudare su dispositivo reale; migliorare Home e registrazione delle spese; integrare le schede di approfondimento e l'archivio reale esclusivamente in ambiente privato; predisporre la funzione Idee, il pannello pre-partenza con bagagli personali e cose da fare, e verificare l'integrazione calendario per le scadenze. Non introdurre servizi esterni o complessità non indispensabili.

### Durante il viaggio pilota
Utilizzare l'app nella vita reale. Annotare cosa funziona, cosa manca, quali passaggi sono scomodi e quali funzioni non vengono usate. Non trasformare il viaggio in un collaudo permanente: le annotazioni sono facoltative.

### Dopo il viaggio pilota
Rivedere l'usabilità sulla base delle osservazioni, non delle ipotesi. Decidere cosa aggiungere, semplificare o rimuovere. Solo allora sviluppare la gestione multi-viaggio: biblioteca dei viaggi, archivi indipendenti, spese, note, documenti e backup per viaggio o biblioteca. Conservare il viaggio pilota e rendere possibile anche il recupero retrospettivo di viaggi già conclusi, con itinerari, fotografie ed esperienze. L'ordine dei viaggi da recuperare resta nella pianificazione privata.

## Vincoli architetturali

La gestione multi-viaggio e il recupero storico sono volutamente rinviati. Non implementarli adesso. Conservare però identificativi permanenti, compatibilità degli archivi e dei backup e separazione fra dati organizzativi e dati prodotti durante il viaggio, per poter evolvere senza perdere informazioni.

L'app rimane indipendente da assistenti AI durante l'utilizzo normale. Niente credenziali, prenotazioni, archivi reali, fotografie personali o backup nel repository pubblico, neppure nella cronologia Git. Eseguire il controllo anti-pubblicazione prima dei commit e del deployment. Conservare copie indipendenti dei dati.

## Metodo di lavoro

Questo documento registra decisioni e priorità, non certifica che una funzione sia già realizzata. Consultarlo insieme al README, ai rapporti tecnici e ai test prima di sviluppare nuove funzioni. Separare consolidamento tecnico e modifiche UX, conservare i test di regressione e concordare gli aggiornamenti dello schema dati. Non modificare il codice in parallelo senza coordinamento.

## Revisione UX Altrove — decisioni definitive del 29/11/2026

Stato: **15 decisioni di prodotto approvate, implementazione e collaudo da verificare**. Questa revisione precede la fase E. Non costituisce attestazione di fattibilità o di completamento.

Principio: ogni schermata deve essere comprensibile senza istruzioni e utilizzabile, per quanto possibile, con una sola mano.

| ID | Decisione approvata | Criterio di accettazione per l'implementazione |
|---|---|---|
| UX01 | Nome dell'app: **Altrove**. Sottotitolo: «Il tuo compagno di viaggio.» | Identità coerente nelle superfici visibili; aggiornamento senza perdita dei dati locali. Verificare separatamente il nome dell'icona già installata. |
| UX02 | Icona: mappa pieghevole, percorso tratteggiato e segnaposto, in verde giada. | Icona riconoscibile anche piccola; prova su installazione esistente e nuova. Nessuna reinstallazione imposta senza backup verificato. |
| UX03 | Correggere la sfocatura superiore e l'impossibilità di scorrere verso il basso osservate su iPhone 17. | Su PWA installata, contenuti superiori leggibili e raggiungibili; safe area, scorrimento, testo ingrandito e rotazione senza contenuti bloccati. Diagnosticare la causa prima di scegliere la soluzione. |
| UX04 | SOS allineato alla data. | Accesso evidente e raggiungibile nell'intestazione, senza sovrapposizioni, anche con testo ingrandito. |
| UX05 | Oggi al centro della navigazione. | Posizione centrale e ritorno alla Home viaggio inequivocabile; conservare le regole di Preparazione. |
| UX06 | Swipe orizzontale tra sezioni. | Navigazione coerente con i pulsanti; nessun conflitto con scorrimento verticale, campi, gesti di sistema o perdita di moduli non salvati. I pulsanti restano un'alternativa completa. |
| UX07 | Rendere i pulsanti più riconoscibili. | Azioni distinguibili dalle schede informative, stato attivo e focus evidenti, contrasto verificato in chiaro/scuro; non affidarsi al solo colore. |
| UX08 | Scorciatoie con colore uniforme in Preparazione e Viaggio. | Un solo trattamento per la stessa famiglia di comandi, distinto dalle schede informative. Il valore esatto del colore non è recuperabile nelle anteprime disponibili: non inventarlo come approvato. |
| UX09 | Controllo IP al posto di App. | Accesso diretto riconoscibile; conservare il percorso generico agli strumenti in Altro. Richiede rete e servizio/comando configurato: indicarlo, senza promesse offline o deduzioni sulla sicurezza della connessione. |
| UX10 | Apertura generica delle mappe in Altro. | Voce trovabile e funzionante su iPhone; nessuna destinazione o posizione personale inviata automaticamente. Conservare i collegamenti contestuali utili già approvati. |
| UX11 | Eliminare i comandi rapidi superflui. | Rimuovere ridondanze dall'interfaccia senza rompere traduzione, controllo IP, backup o collegamenti utili. L'elenco puntuale non è nel testo recuperato: inventariarlo e concordare solo le rimozioni ambigue prima di implementarle. |
| UX12 | Rimuovere il pulsante «Non necessario». | Comando assente dall'interfaccia; stati storici e backup precedenti ancora leggibili, senza cancellazioni o conversioni silenziose. Non introdurre un pulsante Fatto nel programma. |
| UX13 | Attività completate raggruppate e richiudibili. | Nelle checklist, completate separate, gruppo espandibile e voce ripristinabile; persistenza offline. Non dedurre il completamento dal trascorrere dell'orario del programma. |
| UX14 | Aggiornamento automatico dei cambi con conservazione offline. | Ultimo tasso valido disponibile senza rete, fonte e data visibili, errore di rete non distruttivo; distinguere tasso demo/manuale/online. Nessun ricalcolo silenzioso delle spese già salvate. |
| UX15 | Soldi: tre pulsanti distinti **Converti – Spese – Riepilogo**, compatti e senza icone; bordo visibile anche sui non selezionati; attivo verde oliva; altezza minima 44 punti. | Tre destinazioni riconoscibili e utilizzabili senza spiegazioni; nessun taglio con testo ingrandito; ordine ed etichette coerenti, stato attivo accessibile. |

I criteri operativi della tabella rendono verificabili le decisioni; non sono risultati di test già eseguiti. Le anteprime interattive complete non sono disponibili nel recupero della conversazione: non attribuire loro dimensioni, colori o comportamenti non documentati.

### Riferimenti visivi

Confermato il tema Giada e porcellana: sfondo `#EDEFE9`, schede `#FEFDF8`, testo `#223A35`, organizzazione `#23685B`, denaro/oliva `#617F49`, strumenti `#645D8C`, emergenze `#B03E37`. Il riferimento dell'icona usa anche `#96B2A4` per le pieghe. Icone lineari coerenti, niente emoji decorative. Non estendere il colore uniforme delle scorciatoie a tutte le categorie semantiche.

### Salvaguardie iOS/PWA, offline-first e privacy

- Verificare su iPhone reale, dall'icona installata; un test Chromium o Safari non certifica la PWA iOS. Il difetto superiore è una segnalazione d'uso, la causa tecnica è ancora da diagnosticare.
- Non cambiare origine, identità della PWA, percorso di avvio, database o chiavi persistenti come effetto collaterale del nuovo nome. Qualunque migrazione necessaria richiede piano, backup esterno e ripristino collaudato. Non promettere che iOS aggiorni automaticamente nome e icona già installati.
- Conservare archivio, spese, frasi personali, tassi manuali, spunte, stati ed eventuali note; dati utente separati dall'import itinerario. Mantenere identificativi stabili, compatibilità backup e regole di unione/eliminazione esistenti.
- Aggiornamento esplicito, senza ricaricare durante moduli non salvati. Gestire cache applicativa e dati locali separatamente; fallimento di download o aggiornamento non deve distruggere l'ultima versione utilizzabile.
- Provare riapertura a freddo in modalità aereo con Wi-Fi spento, ritorno in primo piano, import aggiornato, backup esterno e ripristino su secondo dispositivo senza duplicati. Non promettere sincronizzazione automatica.
- Per IP, mappe e cambi, rendere visibile la dipendenza dalla rete. Selezione del fornitore cambi, affidabilità, CORS, limiti e privacy vanno verificati prima di introdurre il servizio; niente segreti nel client. Nessuna chiamata deve trasmettere archivio, note, prenotazioni, spese o posizione personale. Niente GPS per queste funzioni.
- Nessuna telemetria o trasmissione automatica di dati personali. Un servizio IP vede necessariamente l'IP della richiesta: spiegarlo nel relativo flusso. Non presentare il controllo IP come prova che una VPN sia sicura.
- Repository e demo esclusivamente generici: niente nominativi reali, prenotazioni, documenti, backup, credenziali o fotografie personali, nemmeno nella cronologia. Controllo anti-pubblicazione prima del commit.
- Le scadenze non diventano notifiche affidabili della PWA per effetto di questa revisione. Calendario nativo e avvisi restano da implementare e verificare.

### Sequenza prima della fase E

1. Rileggere HEAD, README, SCHEMA, ROADMAP e regole di coordinamento; confrontare rami e lavori aperti. Un solo responsabile per le modifiche allo stesso file. Se HEAD è cambiato, confrontare le differenze prima di applicare il piano.
2. Preparare backup e casi di prova sintetici; definire i dettagli ancora non recuperati delle anteprime e l'inventario delle rimozioni UX11, senza riaprire le 15 decisioni approvate.
3. Diagnosticare e risolvere il problema superiore iPhone; consolidare safe area e scorrimento. Applicare identità, pulsanti, scorciatoie, SOS e navigazione; introdurre lo swipe dopo aver verificato i conflitti di gesto.
4. Applicare la semplificazione degli strumenti e delle checklist, preservando dati storici e backup.
5. Applicare i tre pulsanti Soldi. Integrare i cambi automatici solo con fornitore e fallback verificati. UX14 resta un requisito della revisione: la fase E non deve considerarla già completata.
6. Eseguire regressioni su import, backup/ripristino, spese, frasi, preparazione, fusi e transizione alla partenza. Collaudare su due iPhone, incluso iPhone 17, in chiaro/scuro, con testo ingrandito e offline. Prova senza istruzioni: convertire una cifra, registrare una spesa, consultare il riepilogo.
7. Registrare per ciascun ID implementato / verificato / bloccato con evidenze. Chiudere i problemi che compromettono dati, navigazione o offline; avviare la fase E solo dopo accettazione della revisione.

### Fase E e attività successive

Dopo la revisione UX: documenti e biglietti offline; calendario/scadenze/promemoria; approfondimenti turistici; ristoranti strutturati; orari dei voli con fusi diversi; collegamenti a mappe e app; Idee per migliorare l'app. I cambi automatici, già elencati fra le funzionalità mancanti, sono ora tracciati in UX14 per evitare doppie implementazioni.

Contenuti del foglio e archivi reali restano in ambiente privato. La compatibilità schema 1.2 è parziale nella 0.5.x: verificare i campi realmente supportati prima di adeguare l'export. Non introdurre altre funzionalità prima del pilota; lasciare spazio al collaudo di una giornata completa sui due dispositivi. Le sigle D+, F e G erano etichette organizzative della conversazione, non fasi ufficiali approvate.

## Decisioni del 29/11/2026 dopo la revisione della 0.6.0

- La revisione grafica della 0.6.0 è approvata, compreso l'ordine Programma – Hotel – Oggi – Soldi – Altro.
- Convertitore, prima della pubblicazione: ultimo tasso valido conservato per singola valuta con data e fonte; tassi online nel backup, con ripristino utilizzabile senza rete e senza sovrascrivere dati più recenti; precedenza del tasso manuale esplicita. Stato e test in [RAPPORTO-UX-ALTROVE.md](RAPPORTO-UX-ALTROVE.md).
- Il ripristino da backup resta un'unione in cui vince la modifica più recente. Non è prevista una modalità "sostituisci".
- Dopo la pubblicazione controllata: collaudo della 0.6.0 su iPhone reale. La fase E parte solo dopo l'accettazione.
- Le due esigenze qui sotto sono interventi successivi. Non entrano nella 0.6.0.

## Guide del giorno

Stato: **pubblicata nella 0.10.0 (2 dicembre 2026)**. Schema 1.4 in `SCHEMA.md`.

**Baseline e congelamento (2 dicembre 2026).** La 0.10.0 è la baseline di sviluppo. Da questa data si correggono solo i difetti emersi nel collaudo sui telefoni: prima si riproduce il difetto con la versione dell'app e l'archivio esatti, poi correzione mirata, suite completa, verifica su iPhone. Nessuna modifica a contratto dati, sincronizzazione e regole di unione. L'esportazione dal foglio resta in 1.3 finché i tre telefoni non hanno la 0.10.0 collaudata.

- Programma a card in tre varianti dal tipo di attività, guida interna, immagini in un pacchetto separato.
- Fuori dal perimetro: mappa interattiva, entità `luoghi`, nuovi stati di prenotazione, immagini su servizi pubblici.
- Documenti: resta il sistema attuale (schede e collegamenti); l'apertura dei PDF dipende dai file salvati sul telefono.

## Convertitore: costo effettivo stimato (0.10.1)

Stato: **pubblicata nella 0.10.1 (3 dicembre 2026)** con l'ok di Giulia. Eccezione al congelamento chiesta da Giulia il 3 dicembre 2026, limitata al convertitore.

- Sotto il convertitore, "Costo effettivo stimato": prima riga l'addebito totale stimato (richiesta di Giulia), poi il dettaglio: controvalore, commissione WeChat Pay, commissione della carta.
- Regole date da Giulia: carta American Express 2,5% (oppure "Altra carta" con percentuale a scelta); WeChat Pay 0% fino a 200 CNY inclusi per transazione, 3% sull'intero importo oltre; esenzione promozionale attivabile; la commissione della carta si calcola sul totale, compresa quella di WeChat. La regola WeChat si applica solo agli importi in CNY.
- Caso reale del 2/12/2026, usato come test: 90 CNY al cambio 7,2697 = 12,38 + 0,31 = 12,69 EUR.
- Il cambio usato è quello già in uso nell'app (manuale, online o archivio, stesse precedenze), con origine, fonte, data e ora. Senza rete resta l'ultimo salvato.
- È una stima: l'importo contabilizzato è quello dell'estratto conto. Le spese registrate non vengono ricalcolate e non cambiano formato.
- Le scelte sulle commissioni restano sul telefono (impostazioni locali): non entrano nell'archivio, nella sincronizzazione o nel backup. Nessuna modifica a contratto dati, schema (resta 1.3 in esportazione) e sincronizzazione.

### Commissioni nelle spese (0.10.2)

Stato: **pubblicata nella 0.10.2 (3 dicembre 2026)**, opzione scelta da Giulia.
- Spesa nuova in valuta estera: l'importo in euro salvato è il totale con le commissioni stimate, secondo il metodo scelto (WeChat Pay = regola WeChat + carta; Carta e Alipay = solo carta; Contanti = nessuna). Profilo carta ed esenzione WeChat sono quelli del convertitore.
- Nessun campo nuovo: il dettaglio sta in `fonte_cambio` ("commissioni stimate: ..."), campo già sincronizzato. Formato delle spese e sincronizzazione invariati.
- Le spese registrate prima (senza quel dettaglio) non vengono mai ricalcolate, neanche se modificate.

## Revisione usabilità 03, dopo il collaudo reale (0.13.0, schema 1.6 invariato)

Stato: **approvata da Giulia l'11/12/2026 con le due precisazioni al contratto 1.6; pubblicata con la PR 5**. Riferimento vincolante: documento madre "ALTROVE — Direzione editoriale e architettura dell'informazione" v1.0 (11/12/2026) e prototipi visivi di Nico (comportamento e gerarchia, non estetica). Nessuna funzione nuova; tema "Giada e porcellana" invariato; sync, unione, backup, database, spese non toccati.

- Card del Programma: la testa e il pulsante principale aprono il contenuto pertinente: il menu per un ristorante, la guida per una visita o un treno (con l'etichetta della guida), la scheda del soggiorno per check-in e check-out; senza guida resta la tendina con le indicazioni, se ci sono; una scheda semplice (colazione) è piatta, senza freccia. Sempre visibili: orario con etichetta, titolo, riga del servizio, descrizione, `indicazioni` (punto d'incontro, uscita, varco), stato, avvertenza. Nel "Da sapere" (chiuso) il resto. Indirizzo e nome cinese non si ripetono quando ci sono Tassista o Mappa; la località non si ripete se è la città del giorno o il luogo del servizio. Al massimo tre azioni per riga.
- Tassista: solo la destinazione finale (nome e indirizzo in lingua locale, grandi; traduzione discreta = luogo d'arrivo, mai la partenza né il percorso), pulsante "Copia destinazione"; per l'hotel resta "Chiama hotel".
- Orari: l'orario della card è l'appuntamento (Ritrovo, Convocazione, Check-in…); la riga del servizio dice Partenza, Inizio, Ingresso, Orario del buffet/del locale con la finestra `ora_servizio–ora_fine` e la durata; "da verificare" compare anche senza orario.
- Documenti: `validita = titolo` sempre fra i Biglietti (per primo, apertura diretta se è uno solo), `validita = copia` sempre fra i Documenti; pillola "titolo valido"/"copia" negli elenchi e in Documenti.
- Guide: in testa alla guida di un trasporto il blocco del servizio (partenza, arrivo, durata, tratta, identificativo); `avvertenze` come riquadro giallo sempre visibile; `come_funziona` aperto sotto l'introduzione; `procedura` aperta all'arrivo, passi come titoli numerati con l'immagine dentro il passo (`[M123]`), frasi da copiare nel passo; fonte e "illustrativa" sull'immagine. Scheda gastronomica aperta dalla card: prima "Il nostro ordine", indirizzo in fondo in "Dove si trova".
- Contratto 1.6: nessuna colonna nuova; due precisazioni minime (`[M123]`, tipo `avvertenze`) descritte in `SCHEMA.md`.

## Revisione usabilità 02 (0.12.0, schema 1.6)

Stato: **sviluppata sul ramo `claude/project-thread-61p44h`, in attesa dell'ok per la pubblicazione**. Piano tecnico e contratto 1.6 approvati da Giulia l'11 dicembre 2026.

- Documenti offline come immagini di pagina (`documenti.pagine`), visore con pagine una sotto l'altra e un tocco per ingrandire; in testa la distinzione fra titolo valido e copia di consultazione, con dove sta l'originale; l'originale online come collegamento a parte. I PDF originali restano nell'archivio privato; la conversione e il pacchetto incrementale li fa Claude.
- Card del Programma come tendine: a card chiusa restano titolo, orario, riga del servizio (codice · tratta · "partenza prevista HH:MM", con "da verificare"; sull'orario principale l'etichetta Check-in, Imbarco, Convocazione, Ritrovo o Trasferimento secondo la natura dell'attività), prima riga della descrizione, stato, avvertenza e le azioni (Biglietti, Documenti, Mappa, Frasi, Checklist, Spesa, Tassista, guide). Indirizzo, indicazioni e informazioni pratiche nel corpo. "Non necessario" non compare; "Da prenotare" resta in evidenza rossa come azione aperta.
- Link interni dal foglio: frasi pertinenti (foglio con Copia e Mostra), compiti (vista Checklist con la spunta, anche a viaggio iniziato), sezione di guida di destinazione (si apre già aperta), guide aggiuntive con etichetta propria, guida del giorno in testa alla giornata (Menu delle coccole).
- Guide: sezioni `accesso` (sempre aperta), `procedura` (passi numerati, campi copiabili con traduzione), `condizioni` (ultima), `impostazioni` (interruttori disegnati, eSIM), `elenco` (righe compatte, stella sulle prioritarie); marcatori di testo (`## `, `- `, `1) `, `**`, `> testo | traduzione`). Aperta da una card la guida non ripete azioni, indirizzo e avvertenza; "Fonti" tolta dalla vista. Nei giorni con attività spariscono Riepilogo spostamenti, Note e Testo originale (restano nei giorni senza attività).
- Hotel: blocco "Prenotazione" strutturato (orari, camera, colazione, extra, pagamento, numeri copiabili, servizi, richieste, cancellazione in un dettaglio), voucher IT/CN apribili senza rete anche dalle card di check-in/check-out, frasi per la reception.
- Schede gastronomiche: intestazione compatta, niente ingrandimento sulle foto dei piatti (miniature piccole), niente "Fonte".
- Controllo anti-pubblicazione esteso ai test e alle immagini dimostrative (tipo, dimensioni, impronta, nessun metadato).
- Non toccati: sincronizzazione, unione, backup, pacchetto della famiglia, database, spese. La 0.11.0 rifiuta un archivio 1.6 e tiene il suo: l'esportazione passa a 1.6 solo dopo che tutti i telefoni hanno la 0.12.0; fino ad allora l'export 1.5 resta valido per entrambe.
- Decisioni di Giulia (11/12): titoli validi distinti dalle copie (QR leggibile ≠ valido); codici eSIM mai nell'archivio condiviso; nessun pulsante DiDi; niente icone nei sottotitoli; planimetrie storiche Firefly non presentate come orientamento attuale; APN eSIM = cmhk.

## Schede gastronomiche (0.11.0, schema 1.5)

Stato: **sviluppata, in attesa di approvazione per la pubblicazione**. Eccezione al congelamento approvata da Giulia il 10 dicembre 2026.

- Una guida con `formato = gastronomica` usa una struttura fissa: informazioni pratiche, Il nostro ordine, Aggiunte, Come funziona e cosa osservare, Alternative, Catalogo completo. Le altre guide non cambiano.
- Decisioni: ordine, alternative e catalogo distinti (alternative visibili, catalogo in tendina); budget scritto a mano, nessun totale calcolato; valuta locale in evidenza ed euro in piccolo; pinyin solo nel dettaglio; voucher come immagine nel pacchetto immagini, con l'app della piattaforma per i codici dinamici; foto dei piatti a 1024 px.
- Non toccati: sincronizzazione, unione, backup, pacchetto della famiglia, database, card del Programma, guide normali.
- Paracadute: se il collaudo fallisce, lo stesso foglio si esporta in 1.4 con i piatti appiattiti in sezioni.
- Ordine delle operazioni: pubblicare, aggiornare i tre iPhone, solo dopo esportare 1.5.

## Bagagli in due viste

Stato: **pubblicata con la 0.9.0 il 30/11/2026**, con lo schema 1.3 descritto in `SCHEMA.md`.

Requisiti:

- due viste degli stessi dati, **Per persona** e **Per bagaglio**;
- persone, categorie e bagagli richiudibili, con contatori di avanzamento;
- vista personale compatta, con griglia adattiva e senza indicazione della valigia;
- categoria Salute solo in Comune;
- bagagli configurabili nell'archivio: valigie da stiva, trolley, zaini e borse personali;
- assegnazione di oggetti e quantità ai singoli bagagli;
- spunte condivise fra le due viste, identificativi permanenti, compatibilità con i backup.

Questioni aperte, da decidere prima di scrivere codice:

1. **Schema.** Serve una nuova entità `bagagli_contenitori` (id, nome, tipo, proprietario o Comune) e un'assegnazione voce → contenitore con quantità. È un'estensione dello schema: va deciso se resta 1.2 con campi facoltativi o diventa 1.3, e quando il foglio la esporta. I telefoni fermi a una versione precedente devono continuare a leggere l'archivio.
2. **Un oggetto in più bagagli.** Esempio: 6 magliette, 4 in stiva e 2 nel trolley. La spunta è una per voce, come oggi, oppure una per ogni assegnazione? La seconda è più precisa ma cambia la forma di `preparazione_utente` e richiede una regola di conversione per le spunte già fatte.
3. **Chi assegna.** Le assegnazioni arrivano solo dal foglio (archivio) o si possono cambiare dal telefono? Nel secondo caso diventano dati utente, da unire e da salvare nel backup, e in futuro da sincronizzare.
4. **Voci non assegnate.** Come compaiono nella vista Per bagaglio.
5. **Salute solo in Comune.** Regola dell'app oppure del foglio? Se è una regola dell'app, cosa succede a una voce Salute assegnata a una persona nell'archivio.
6. **Identificativi permanenti.** Gli id delle voci e dei bagagli devono essere generati dal foglio una volta sola e non cambiare a ogni export, altrimenti le spunte si perdono.
7. **Dati dimostrativi e riferimenti visivi** per le due viste, da approvare come anteprime prima dell'implementazione.

## Esigenza approvata, da studiare: sincronizzazione familiare

Stato al 29/11/2026:

- **Passo 1, scambio manuale (Altro › Famiglia): implementato nella 0.7.0, non ancora pubblicato.** Ramo `famiglia-0.7.0`, in attesa dell'autorizzazione dopo le correzioni dell'audit del 29/11 (parità, date come istanti, stato che non promette ricezioni). Contratto del pacchetto in `SCHEMA.md`, sezione "Pacchetto della famiglia".
- **Passo 2, sincronizzazione automatica: nessuna implementazione avviata.** Esiste solo la definizione tecnica. Nessun servizio attivato, nessun dominio acquistato (decisione più recente: nessun dominio per ora), nessun costo.
- L'app non sincronizza nulla da sola fra i telefoni e non deve dirlo: lo scambio manuale dichiara solo ciò che è avvenuto sul telefono, mai che gli altri siano aggiornati.

Requisiti:

- ogni partecipante prepara i propri bagagli e completa le proprie attività dal proprio dispositivo;
- gli altri vedono l'avanzamento condiviso;
- valutare una sincronizzazione privata e automatica quando la rete è disponibile, mantenendo il funzionamento offline e un'alternativa manuale;
- considerare l'estensione alle spese, senza duplicati;
- le impostazioni del telefono restano individuali.

Prima di implementare va presentato uno **studio di fattibilità** con: alternative, costi, sicurezza, autenticazione, gestione dei conflitti, compatibilità con l'architettura attuale, raggiungibilità dalla Cina.

Punti fermi dell'architettura attuale di cui lo studio deve tenere conto:

- l'app è statica, su GitHub Pages, in un repository pubblico: nessun segreto può stare nel codice client;
- il vincolo "nessuna dipendenza esterna" ha oggi una sola eccezione accettata, il servizio dei cambi. Una sincronizzazione ne richiede un'altra, con un eventuale account o costo, e serve un consenso esplicito;
- i dati sincronizzati sarebbero dati reali (nomi, spese, preparativi): oggi non lasciano mai il telefono se non nei backup esportati a mano;
- spese e spunte hanno già identificativi stabili, data di modifica e unione "vince la più recente": è la base naturale per una sincronizzazione senza duplicati. Le eliminazioni delle spese vanno verificate a parte;
- su iOS una PWA non lavora in background: la sincronizzazione può avvenire solo ad app aperta;
- molti servizi cloud comuni non sono raggiungibili dalla Cina senza VPN: va verificato con prove reali, non per ipotesi;
- l'alternativa manuale esiste già: backup esportato e ripristinato sull'altro telefono.

Questioni aperte:

1. Quali dati: solo Preparazione, oppure anche spese, frasi personali, tassi manuali.
2. Chi partecipa e come si riconosce un dispositivo (codice del viaggio, invito, account).
3. Chi può modificare le voci di un'altra persona e quelle comuni.
4. Dove stanno i dati, chi li può leggere, se sono cifrati prima di lasciare il telefono.
5. Cosa succede a fine viaggio: cancellazione dei dati remoti.
6. Rapporto con il foglio: resta la fonte dell'itinerario; la sincronizzazione riguarderebbe solo i dati utente.
7. Rapporto con Bagagli in due viste: le assegnazioni modificabili dal telefono rientrerebbero nei dati da sincronizzare, quindi i due progetti vanno ordinati.

### 0.13.1, correzione dal collaudo conclusivo (12/12/2026)

- Tassista di un mezzo di linea (volo, treno, traghetto, bus) con il percorso nel nome locale ("A → B"): mostrava il nome della stazione d'arrivo con l'indirizzo della stazione di partenza. Ora vale la stazione di partenza per nome, indirizzo e traduzione. Nessun'altra modifica; schema 1.6, sincronizzazione, backup e spese invariati.

### 0.13.2, ritocco chiesto da Giulia (16/12/2026)

- Nelle guide la X in alto a destra fa la stessa strada della freccia Indietro: torna al Programma, allo stesso giorno e alla stessa posizione, invece che alla Home. Chiesto perché la X è più comoda da raggiungere. Su tutte le altre pagine la X porta ancora alla Home. Nessun'altra modifica; schema 1.6, sincronizzazione, backup e spese invariati.
