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

## Esigenza approvata, da progettare: Bagagli in due viste

Stato: **non progettata, non implementata**.

Requisiti:

- due viste degli stessi dati, **Per persona** e **Per bagaglio**;
- persone, categorie e bagagli richiudibili, con contatori di avanzamento;
- vista personale compatta, con griglia adattiva e senza indicazione della valigia;
- categoria Salute solo in Comune;
- bagagli configurabili nell'archivio: valigie da stiva, trolley, zaini e borse personali;
- assegnazione di oggetti e quantità ai singoli bagagli;
- spunte condivise fra le due viste, identificativi permanenti, compatibilità con i backup.

Decisioni aggiunte il 29/11/2026 (sera):

- numero e tipologia dei bagagli sono configurabili;
- esiste un gruppo in più, **Indossato alla partenza**, per gli indumenti che fanno parte dell'inventario ma non occupano spazio nei bagagli;
- le quantità dello stesso indumento si possono distribuire in bagagli diversi. Questo chiude in senso affermativo la prima metà della questione 2 qui sotto; resta da decidere come si spunta;
- i trasferimenti di oggetti fra bagagli durante il viaggio si indicano nelle **note**, senza entità dedicate nello schema;
- l'inventario reale e la sua organizzazione nel Google Sheet sono in preparazione fuori dal repository. Nel repository restano solo dati dimostrativi.

Conseguenze da tenere presenti nel progetto: "Indossato alla partenza" si comporta come un contenitore senza capienza, quindi nella vista Per bagaglio va mostrato a parte e non conta come bagaglio; una voce distribuita su più bagagli ha più assegnazioni, ciascuna con la sua quantità, e la somma deve tornare con la quantità della voce.

Questioni aperte, da decidere prima di scrivere codice:

1. **Schema.** Serve una nuova entità `bagagli_contenitori` (id, nome, tipo, proprietario o Comune) e un'assegnazione voce → contenitore con quantità. È un'estensione dello schema: va deciso se resta 1.2 con campi facoltativi o diventa 1.3, e quando il foglio la esporta. I telefoni fermi a una versione precedente devono continuare a leggere l'archivio.
2. **Un oggetto in più bagagli.** Esempio: 6 magliette, 4 in stiva e 2 nel trolley. La spunta è una per voce, come oggi, oppure una per ogni assegnazione? La seconda è più precisa ma cambia la forma di `preparazione_utente` e richiede una regola di conversione per le spunte già fatte.
3. **Chi assegna.** Le assegnazioni arrivano solo dal foglio (archivio) o si possono cambiare dal telefono? Nel secondo caso diventano dati utente, da unire e da salvare nel backup, e in futuro da sincronizzare.
4. **Voci non assegnate.** Come compaiono nella vista Per bagaglio.
5. **Salute solo in Comune.** Regola dell'app oppure del foglio? Se è una regola dell'app, cosa succede a una voce Salute assegnata a una persona nell'archivio.
6. **Identificativi permanenti.** Gli id delle voci e dei bagagli devono essere generati dal foglio una volta sola e non cambiare a ogni export, altrimenti le spunte si perdono.
7. **Dati dimostrativi e riferimenti visivi** per le due viste, da approvare come anteprime prima dell'implementazione.

## Esigenza approvata, da studiare: sincronizzazione familiare

Stato: **nessuna implementazione avviata**. Si parte solo dopo un accordo sull'architettura. L'app oggi non sincronizza nulla fra telefoni e non deve dirlo.

Aggiornamento del 29/11/2026 (sera): gli altri due partecipanti vogliono usare Altrove in autonomia, quindi la condivisione diventa **requisito prioritario prima della partenza**. Lo studio di fattibilità è stato consegnato alla proprietaria come documento privato, fuori dal repository. Raccomandazione dello studio, **non ancora approvata**:

1. prima della partenza, "Scambio famiglia" via file (AirDrop, Messaggi, File): un pacchetto ridotto con spese, spunte dei bagagli e stato delle cose da fare, unito con le regole già in uso per i backup. Nessun servizio esterno. È anche l'alternativa manuale richiesta;
2. in seguito, e solo con consenso esplicito su account e costi, trasporto automatico dello stesso pacchetto attraverso un deposito online che riceve soltanto dati cifrati sul telefono;
3. architettura più ampia (spazi per viaggio, inviti, distribuzione dell'archivio) da decidere dopo il viaggio pilota.

Decisioni attese dalla proprietaria: tipo di connessione dei telefoni in Cina; consenso a un secondo servizio esterno; chi può spuntare le voci di chi; ordine di priorità fra sincronizzazione, Bagagli in due viste e fase E. Non verificato: raggiungibilità di qualunque servizio online dalla rete cinese.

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
