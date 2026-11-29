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
