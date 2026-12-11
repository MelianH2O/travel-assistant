# Schema dell'archivio di viaggio

Questo documento è il riferimento per lo scambio con il foglio Google: ChatGPT adegua il foglio e l'esportazione, l'app legge il JSON.
I nomi delle colonne delle schede tecniche `APP_*` coincidono con i campi del JSON.

| Versione | Stato | Contenuto |
|---|---|---|
| 1.0 | in uso | giorni, hotel, documenti, contatti, frasi, cambi, collegamenti generici |
| 1.1 | implementata dalla 0.4.0 | attività strutturate e collegamenti contestuali |
| 1.2 | approvata come base; **in parte implementata nella 0.5.0** (ramo `preparazione-0.5.0`) | implementati: partenza, partecipanti, bagagli, cose da fare, scadenze. Non ancora: campi aggiuntivi delle attività (fuso, data_fine, stati distinti), ristoranti, approfondimenti |
| 1.3 | implementata nella 0.9.0 | bagagli in due viste, natura delle scadenze |
| 1.4 | implementata nella 0.10.0 | guide del giorno, immagini |
| 1.5 | implementata nella 0.11.0 | schede gastronomiche: piatti, voucher, budget |
| 1.6 | implementata nella 0.12.0; precisazioni nella 0.13.0 (proposta) | documenti offline a pagine, link interni (frasi, compiti, sezioni), intestazione dei trasporti, blocco prenotazione hotel, guida del giorno, sezioni e marcatori di testo; 0.13.0: immagine nel testo `[M123]`, sezione `avvertenze` |

## Regole comuni

- **Identificativi permanenti.** Ogni riga ha un id testuale (`A001`, `P1`, `B014`…).
  - Non si riusa e non si rinumera: spunte, spese e collegamenti si agganciano all'id.
  - Se una riga viene eliminata dal foglio, il suo id non torna in uso.
- **Date** `AAAA-MM-GG`, **ore** `HH:MM` 24 h, nel fuso indicato (di norma `fuso_orario` del viaggio). **Fusi** IANA, es. `Asia/Shanghai`.
- **Testo semplice**: niente HTML. L'app mostra tutto come testo.
- **Link**: solo `https:`, `shortcuts:`, `tel:`, `mailto:`. Qualsiasi altro protocollo fa rifiutare l'intero file.
- **Campi sconosciuti**: l'app li ignora. Una versione nuova del foglio non rompe un'app più vecchia, che però non mostra le cose nuove.
- **Dati veri solo nell'archivio privato.** Nomi, liste reali, codici e scadenze non entrano mai nel codice pubblico.
- **Dati importati e dati dell'utente sono separati.**
  - Importati: tutto ciò che sta in questo schema. Un nuovo import li sostituisce.
  - Dell'utente: spese, frasi personali, tassi manuali, spunte di bagagli e cose da fare, idee per l'app. Stanno sul telefono, **non vengono toccati da un import**, entrano nel backup e al ripristino si uniscono per id.

## 1.1 — Attività (`APP_ATTIVITA` → `attivita[]`)

| Campo | Tipo | Obbl. | Note |
|---|---|---|---|
| `attivita_id` | testo | sì | univoco e permanente |
| `data` | data | sì | una delle giornate di `APP_GIORNI` |
| `ora_inizio`, `ora_fine` | ora | no | ora locale del viaggio |
| `fascia` | `mattina` `pranzo` `pomeriggio` `sera` `notte` `giornata` | no | usata quando manca l'orario |
| `ordine` | numero | no | forza l'ordine nella giornata |
| `titolo` | testo | sì | breve |
| `descrizione` | testo | no | una riga nella Home |
| `localita` | testo | no | proposta anche come "Località prevista" nelle spese |
| `tipo` | `volo` `treno` `traghetto` `trasferimento` `hotel` `attrazione` `ristorante` `escursione` `evento` `libero` `altro` | no | icona e categoria di spesa suggerita |
| `stato_prenotazione` | `confermato` `pagato` `da confermare` `da prenotare` `facoltativo` `non necessario` | no | |
| `documenti` | id di `APP_DOCUMENTI` separati da virgola | no | |
| `nome_locale`, `indirizzo_locale` | testo | no | per la modalità tassista |
| `stato_indirizzo` | `verificato` `da verificare` `mancante` | no | solo `verificato` toglie l'avviso |
| `approfondimento_id` | testo | no | **1.2**: scheda di approfondimento collegata |

### Come la Home sceglie l'attività (implementato)

Non c'è un pulsante "Fatto". Conta solo l'ora locale del viaggio.

0. **Quale fonte, giorno per giorno**:
   - se la giornata ha almeno un'attività strutturata, usa le attività;
   - altrimenti usa il programma testuale di quel giorno;
   - se manca anche quello, è "Giornata libera".

   Così un archivio può avere attività solo per alcune giornate.
1. **Intervallo di ogni attività**:
   - con `ora_inizio`: dall'inizio a `ora_fine`;
   - senza `ora_fine`: fino all'inizio della prima attività che comincia dopo, in ordine **di tempo**;
   - con `ora_fine` precedente a `ora_inizio`: l'attività attraversa la mezzanotte e per quella giornata vale fino alle 24:00;
   - con la sola `fascia`, intervalli convenzionali:

     | mattina | pranzo | pomeriggio | sera | notte | giornata |
     |---|---|---|---|---|---|
     | 06:00–12:00 | 12:00–14:30 | 14:30–19:00 | 19:00–23:00 | 23:00–24:00 | tutto il giorno |

     Gli estremi sono inclusi all'inizio ed esclusi alla fine: alle 14:30 è già pomeriggio;
   - senza orario né fascia: nessun intervallo. L'app non sa quando si svolge e non finge di saperlo.
2. **Due ordini distinti**:
   - il campo `ordine` decide come le attività appaiono nel Programma (ordine editoriale);
   - la scelta della prossima attività segue sempre l'ordine di tempo.
3. **Sovrapposizioni**: se più attività sono in corso, vince quella iniziata più di recente. Una `giornata` cede sempre il posto a un'attività più precisa.
4. **Etichetta mostrata**:
   - "In programma adesso" durante l'intervallo, con "A seguire" se c'è un'attività dopo;
   - "Prossima attività" prima dell'inizio;
   - finito l'intervallo, propone la successiva. Non considera svolta l'attività finita, che resta nel Programma.
5. **Casi particolari**:
   - l'ultima attività con orario ma senza fine: "Ultimo impegno previsto · dalle 19:30", senza dire che è in corso;
   - finite quelle con orario, ma ne restano senza orario: "Ancora previsto oggi, senza orario", con l'elenco;
   - nient'altro: "Nessun altro impegno previsto";
   - nessuna attività del giorno ha orari o fasce: "Previsto oggi", con l'elenco in ordine indicativo.
6. **Aggiornamento**: la Home si ricalcola al cambio di minuto e al ritorno in primo piano, anche offline.

Tutti i casi sono coperti da `tests/modello.mjs`.

### Documenti e biglietti

Un documento (`APP_DOCUMENTI`) diventa un **pulsante** solo se ha un collegamento funzionante, cioè un collegamento con `riferimento_tipo = documento` e `riferimento_id` uguale all'id del documento.
Senza collegamento resta un'indicazione testuale, "Documento: … (non apribile da qui)", che non sembra un pulsante.
I collegamenti di tipo `biglietto`, `voucher` e `checkin` di un'attività sono messi in evidenza e appaiono per primi.

## 1.1 — Collegamenti (`APP_COLLEGAMENTI` → `collegamenti[]`)

| Campo | Tipo | Obbl. | Note |
|---|---|---|---|
| `collegamento_id` | testo | no | generato se manca |
| `riferimento_tipo` | `attivita` `hotel` `documento` `giorno`; **1.2**: `approfondimento` `ristorante` `preparazione` `scadenza` `bagaglio` | no | vuoto = collegamento generico (sezione App) |
| `riferimento_id` | testo | se c'è il tipo | |
| `etichetta` | testo | sì | testo del pulsante: "Mappa", "Biglietto", "Menu"… |
| `tipo` | `mappa` `sito` `biglietto` `voucher` `checkin` `telefono` `comando` `app` `menu` `prenotazione` `altro` | no | icona |
| `url` | link ammesso | sì | |
| `richiede_rete` | `sì` / `no` | no | se vuoto: `no` per `tel:` e `shortcuts:`, `sì` per il resto. L'app mostra "online" |
| `descrizione` | testo | no | |

Un pulsante compare solo se il suo collegamento esiste nell'archivio e supera la validazione.

### Link verso app native su iPhone

| Destinazione | Link consigliato | Stato |
|---|---|---|
| Apple Mappe | `https://maps.apple.com/?q=…` | link universale di Apple, da collaudare dall'app installata |
| Biglietti e check-in | `https://` ufficiale dell'operatore | apre l'app dell'operatore se è installata e supporta i link universali, altrimenti il sito |
| PDF in File (biglietti, voucher) | `shortcuts://run-shortcut?name=Apri%20documento%20viaggio&input=text&text=DOC2` | la PWA non legge File, il Comando Rapido sì. Il foglio contiene solo l'id |
| App senza link universale (Amap, Didi, Alipay…) | Comando Rapido con l'azione "Apri app" | schemi tipo `iosamap://` esclusi: non sono documentati in modo stabile |
| Telefono | `tel:` | funziona offline |

## 1.2 — Approvata come base (parti implementate nella 0.5.0 indicate sotto)

### Partenza e passaggio alla modalità viaggio

Campi nuovi a livello di viaggio:

| Campo | Tipo | Esempio |
|---|---|---|
| `partenza_data_ora` | data e ora locale | `2026-12-22T10:30` |
| `partenza_fuso` | fuso IANA del luogo di partenza | `Europe/Rome` |
| `partenza_luogo` | testo | città o aeroporto di partenza |

**Regola** (implementata nella 0.5.0, `tripStart` in `docs/js/model.js`):
1. La modalità viaggio inizia all'istante `partenza_data_ora` nel fuso `partenza_fuso`, convertito in un istante assoluto. Per esempio le 10:30 di Venezia sono le 17:30 a Shanghai.
   Non conta il cambio di data a destinazione: alle 00:00 del 22 a Shanghai, in Italia è ancora il 21 e si è in Preparazione.
2. Se quei campi mancano ma la prima attività di tipo `volo`, `treno` o `traghetto` ha `ora_inizio`, vale quella. Finché il `fuso` per attività non è implementato, l'ora si legge nel fuso del viaggio.
3. Se manca tutto, vale la mezzanotte del primo giorno nel fuso del viaggio, e Preparazione lo segnala come "orario di partenza non indicato".
4. Da quell'istante Preparazione esce dalla navigazione ordinaria; i suoi dati restano nel telefono e nei backup.
5. Il passaggio viene ricalcolato anche offline, al ritorno in primo piano.

Nella 0.5.0, con una data simulata (Impostazioni), "adesso" è la data simulata con l'ora reale nel fuso del viaggio.

### Attività: campi aggiuntivi per fusi, mezzanotte e stati

| Campo | Tipo | Note |
|---|---|---|
| `fuso` | fuso IANA | fuso di `data` e `ora_inizio`. Se vuoto vale `fuso_orario` del viaggio |
| `data_fine` | data | per attività e trasporti che finiscono un altro giorno (treni notturni, voli lunghi) |
| `fuso_fine` | fuso IANA | fuso di `data_fine` e `ora_fine`, per gli arrivi in un altro fuso. Se vuoto vale `fuso` |
| `luogo_partenza`, `luogo_arrivo` | testo | solo per i trasporti, es. aeroporto o stazione |
| `stato_prenotazione` | `confermata` `da confermare` `da prenotare` `facoltativa` `non necessaria` | sostituisce lo stato unico della 1.1 (vedi sotto) |
| `stato_pagamento` | `pagato` `da pagare` `pagamento sul posto` `non previsto` | |
| `stato_biglietto` | `emesso` `da emettere` `da ritirare` `non previsto` | per voli, treni, traghetti, ingressi |

Esempio: un volo Venezia–Guangzhou ha `data 2026-12-22`, `ora_inizio 10:30` e `fuso Europe/Rome`, poi `data_fine 2026-12-23`, `ora_fine 06:15` e `fuso_fine Asia/Shanghai`.

Come lo userà l'app:
- per decidere che cosa è "adesso", converte inizio e fine nel fuso del viaggio;
- nella scheda mostra gli orari locali di partenza e di arrivo, ognuno con il suo luogo.

**Compatibilità**: il vecchio `stato_prenotazione` unico continua a essere letto. Ecco come vengono mappati i valori:
- `pagato` diventa prenotazione `confermata` più pagamento `pagato`;
- `confermato` diventa `confermata`;
- gli altri valori restano gli stessi.

### Ristoranti suggeriti (`APP_RISTORANTI` → `ristoranti[]`)

| Campo | Tipo | Note |
|---|---|---|
| `ristorante_id` | testo, obbligatorio | |
| `approfondimento_id` | testo | scheda a cui appartiene. Vuoto = suggerimento generale della zona |
| `zona` | testo | |
| `nome`, `nome_locale` | testo | |
| `descrizione` | testo | |
| `specialita` | testo | elenco, una per riga |
| `indirizzo_locale`, `stato_indirizzo` | | per il Tassista |
| `fascia_prezzo` | `€` `€€` `€€€` | facoltativo |
| `fonte`, `verificato_il` | testo, data | |

Mappa, menu, sito e prenotazione arrivano da `APP_COLLEGAMENTI`, con `riferimento_tipo = ristorante`.
Il campo testuale `ristoranti` degli approfondimenti resta solo come note libere.

### Partecipanti (`APP_PARTECIPANTI` → `partecipanti[]`)

| Campo | Tipo | Obbl. | Note |
|---|---|---|---|
| `partecipante_id` | testo | sì | es. `P1`. La categoria "Comune" è riservata con id `COMUNE` |
| `nome` | testo | sì | come lo vuoi vedere nel selettore |
| `ordine` | numero | no | |

### Bagagli (`APP_BAGAGLI` → `bagagli[]`)

| Campo | Tipo | Obbl. | Note |
|---|---|---|---|
| `voce_id` | testo | sì | permanente: la spunta si aggancia qui |
| `partecipante_id` | id o `COMUNE` | sì | |
| `categoria` | testo | no | es. Documenti, Abbigliamento, Elettronica |
| `voce` | testo | sì | |
| `quantita` | numero | no | |
| `note` | testo | no | |
| `ordine` | numero | no | |

**Spunte (dati dell'utente)**:
- forma (chiave `preparazione_utente` nel telefono e nel backup): `{ id_viaggio: { bagagli: { voce_id: { v: true|false, il: ISO } }, compiti: { compito_id: { v: "da fare"|"fatto"|"non necessario", il: ISO } } } }`;
- l'avanzamento per persona è calcolato dall'app;
- una voce tolta dal foglio non mostra più la sua spunta, che resta nel backup.

### Cose da fare (`APP_PREPARAZIONE` → `preparazione[]`)

| Campo | Tipo | Obbl. | Note |
|---|---|---|---|
| `compito_id` | testo | sì | |
| `titolo` | testo | sì | |
| `descrizione` | testo | no | |
| `partecipante_id` | id o `COMUNE` | no | |
| `categoria` | testo | no | App, Pagamenti, Documenti, Connessione… |
| `scadenza_id` | testo | no | collega una voce di `APP_SCADENZE` |
| `stato_iniziale` | `da fare` `fatto` `non necessario` | no | stato di partenza dal foglio |
| `ordine` | numero | no | |

Un compito senza `partecipante_id` è mostrato come "Comune".

Il link diretto arriva da `APP_COLLEGAMENTI`, con `riferimento_tipo = preparazione`.
Lo stato nell'app è un dato dell'utente, come le spunte dei bagagli: vince su `stato_iniziale`.

### Scadenze (`APP_SCADENZE` → `scadenze[]`)

| Campo | Tipo | Obbl. | Note |
|---|---|---|---|
| `scadenza_id` | testo | sì | permanente: serve anche a evitare eventi doppi nel calendario |
| `titolo` | testo | sì | es. "Apertura check-in volo di andata" |
| `data`, `ora` | data, ora | sì / no | |
| `fuso` | fuso IANA | sì | quello in cui la scadenza è espressa dalla fonte |
| `tipo` | `check-in` `biglietti` `cancellazione` `pagamento` `documenti` `altro` | no | |
| `fonte` | testo | sì | da dove viene la data. Niente fonte, niente scadenza |
| `stato_verifica` | `verificata` `da verificare` | sì | le non verificate sono segnalate in modo evidente |
| `avvisi_minuti` | numeri separati da virgola | no | anticipi degli avvisi, es. `1440, 120`. Letti e validati, ma nella 0.5.0 non producono avvisi |

Nella 0.5.0 il `fuso` vuoto prende il fuso del viaggio. Il collegamento di una scadenza arriva da `APP_COLLEGAMENTI` con `riferimento_tipo = scadenza`.
L'app non invia notifiche e non scrive nel Calendario: l'integrazione con il Calendario è rinviata alla fase E.

### Approfondimenti (`APP_APPROFONDIMENTI` → `approfondimenti[]`)

Una scheda per luogo, collegata da `attivita.approfondimento_id` (più attività possono condividerla).

| Campo | Tipo | Note |
|---|---|---|
| `approfondimento_id` | testo, obbligatorio | |
| `titolo` | testo, obbligatorio | |
| `perche` | testo | perché vale la pena |
| `storia` | testo | storia e contesto culturale |
| `curiosita` | testo | |
| `cosa_osservare` | testo | anche come elenco, una voce per riga |
| `da_non_perdere` | testo | elenco |
| `info_pratiche` | testo | |
| `orari_prezzi` | testo | solo se verificati |
| `orari_prezzi_verificati_il` | data | senza data compaiono come "da verificare" |
| `come_arrivare` | testo | |
| `nome_locale`, `indirizzo_locale`, `stato_indirizzo` | | come per le attività: Tassista |
| `specialita` | testo | elenco |
| `ristoranti` | testo | elenco, per ora testuale |
| `alternative` | testo | maltempo, stanchezza, cambi di programma |
| `fonti` | testo | |

Mappe, siti ufficiali, biglietti e menu arrivano da `APP_COLLEGAMENTI`, con `riferimento_tipo = approfondimento`.
Il testo è sempre offline.
Le **foto** restano fuori dalla 1.2: prima va deciso come tenerle offline senza pesare sullo spazio del telefono.

## 1.3 — Bagagli in due viste e natura delle scadenze (implementata nella 0.9.0)

Tutto ciò che esiste nella 1.2 resta identico: stesse chiavi, stessi identificativi, stesse spunte. Si aggiungono due elenchi facoltativi e un campo facoltativo.

### Contenitori (`APP_CONTENITORI` → `contenitori[]`)

| Campo | Obbl. | Regole |
|---|---|---|
| `contenitore_id` | sì | Permanente, unico, mai riusato. |
| `nome` | sì | Come compare nell'app. |
| `tipo` | sì | `valigia`, `trolley`, `zaino`, `borsa`, `indossato`, `altro`. |
| `partecipante_id` | no | Chi porta il contenitore; vuoto = `COMUNE`. Non decide di chi sono gli oggetti. |
| `trasporto` | no | `stiva`, `cabina`, `indossato` o vuoto. |
| `riservato_acquisti` | no | Booleano. Un contenitore riservato può non avere righe. |
| `note`, `ordine` | no | |

### Ripartizione (`APP_BAGAGLI_RIPARTIZIONE` → `bagagli_ripartizione[]`)

Una riga per ogni coppia voce + contenitore: `riga_id` (permanente, **mai uguale a un `voce_id`**), `voce_id`, `contenitore_id`, `quantita` (intero ≥ 1), `note`.

- Una sola riga per coppia. La somma delle quantità di una voce non supera la quantità della voce (una voce senza quantità vale 1).
- Se la somma è minore, la differenza è "da assegnare": non è un errore.
- Spostare una voce = cambiare `contenitore_id` sulla stessa riga. Dividere = ridurre la quantità e aggiungere una riga con un `riga_id` nuovo.

L'app rifiuta l'archivio se: una riga cita una voce o un contenitore inesistente, un `riga_id` è duplicato o coincide con un `voce_id`, la stessa coppia compare due volte, una quantità non è un intero ≥ 1, un `tipo` o `trasporto` non è ammesso. Se la somma supera la quantità della voce l'app avvisa senza rifiutare (l'esportazione, più severa, si ferma).

### Spunte nelle due viste

Le spunte restano tutte in `preparazione_utente[id_viaggio].bagagli`: la chiave è il `voce_id` (vista per persona) oppure il `riga_id` (vista per bagaglio). Backup, pacchetto della famiglia e sincronizzazione non cambiano.

- Stato di una riga: la spunta più recente fra quella della riga e quella della sua voce.
- Stato di una voce: **pronta** se tutte le sue righe sono pronte e non restano pezzi da assegnare (oppure la voce intera è spuntata); **parziale** se è pronta solo una parte; **da fare** altrimenti. I pezzi da assegnare seguono la spunta della voce.
- Una voce già spuntata prima della 1.3 risulta pronta in tutti i contenitori in cui viene ripartita: nessuna conversione.

### Scadenze: `natura`

Campo facoltativo: `ufficiale` (termine fissato da un fornitore) o `interno` (promemoria organizzativo). Un valore diverso viene ignorato con un avviso.
`stato_verifica` riguarda la data e l'ora della scadenza controllate sulla fonte, non lo stato della cosa da fare collegata: l'app scrive "data verificata" / "data da verificare".

## 1.4 — Guide del giorno (implementata nella 0.10.0)

Tutto facoltativo: un archivio 1.4 senza queste parti si comporta come un 1.3.

### Attività: campi nuovi (`APP_ATTIVITA` → `attivita[]`)

| Campo | Contenuto |
|---|---|
| `immagine` | `media_id` della foto della card |
| `guida_id` | guida interna collegata |
| `indicazioni` | come arrivare, testo breve |
| `info_pratiche` | da sapere sul posto |
| `avvertenze` | in evidenza sulla card |
| `indirizzo` | indirizzo in caratteri latini |
| `coordinate`, `sistema_coordinate` | `lat, lon` e `WGS84`, `GCJ02` o `BD09` |

La card del Programma ha tre varianti decise da `tipo`, senza campi dedicati: esperienza (`attrazione`, `escursione`, `evento`), compatta (`ristorante`, `libero`, `altro`), logistica (`volo`, `treno`, `traghetto`, `hotel`, `trasferimento`).
Un `trasferimento` senza indirizzo, documenti, collegamenti, immagine e note diventa una riga compatta fra le attività.
Senza `immagine` la card non riserva spazio; con un'immagine non ancora importata mostra un segnaposto.

Attività di tipo `hotel` e schede degli hotel: l'archivio non le collega con un campo. L'app le associa solo quando i dati non lasciano dubbi, senza leggere i titoli:

- giorno con un solo evento d'albergo (solo arrivo o solo partenza) e una sola attività `hotel`;
- giorno di cambio d'albergo con esattamente due attività `hotel`, entrambe con `ora_inizio` e in orari diversi: la prima è il check-out, la seconda il check-in;
- mai se `nome_locale` o `indirizzo_locale` dell'attività sono diversi da quelli della scheda.
- nel giorno di cambio, solo se fra le due attività c'è un viaggio con orario (`volo`, `treno`, `traghetto`) oppure entrambe portano `nome_locale` o `indirizzo_locale` uguale a quello del proprio hotel: due attività nello stesso albergo non vengono scambiate per check-out e check-in;
- se il giorno ha viaggi con orario, il check-out deve precederli tutti e il check-in seguirli tutti;
- mai se nello stesso giorno più hotel hanno il check-in, o più hotel il check-out.

Sulla card associata compaiono anche i collegamenti della scheda hotel (`riferimento_tipo: hotel`), per esempio il voucher.

Negli altri casi la giornata mostra sia l'attività sia gli hotel.

### Guide (`APP_GUIDE` → `guide[]`)

`guida_id` (obbligatorio, unico), `titolo` (obbligatorio), `immagine`, `nome_locale`, `indirizzo`, `indirizzo_locale`, `stato_indirizzo`, `coordinate`, `sistema_coordinate`, `fonti`, `verificato_il`.

### Sezioni (`APP_GUIDE_SEZIONI` → `guide_sezioni[]`)

`sezione_id` (obbligatorio, unico), `guida_id` (obbligatorio, esistente), `ordine` (numero), `tipo`, `titolo`, `testo`, `media` (elenco di `media_id` separati da virgola).
Tipi: `descrizione`, `perche`, `storia`, `cosa_osservare`, `curiosita`, `cosa_fare`, `consigli`, `orari`, `biglietti`, `come_arrivare`, `mappa`, `galleria`, `altro`.
Le sezioni compaiono nell'ordine di `ordine`; a parità, nell'ordine delle righe.
La prima sezione `descrizione` con testo è l'introduzione sempre visibile della guida; le altre sono tendine chiuse all'apertura.

### Immagini (`APP_MEDIA` → `media[]`)

`media_id` (obbligatorio, unico, permanente), `tipo` (`foto` o `mappa`), `file`, `didascalia`, `testo_alternativo`, `fonte`, `attribuzione`.
L'archivio contiene solo l'elenco. I file arrivano con il **pacchetto immagini**.

### Collegamenti

`riferimento_tipo` ammette anche `guida`. Mappe, biglietti, documenti e siti di un'attività si aprono dalla card: una sola risorsa si apre direttamente, più risorse aprono un elenco.

### Errori e avvisi

Errori (archivio rifiutato, quello presente resta): identificativo mancante, duplicato o non valido in `guide`, `guide_sezioni`, `media`; sezione di una guida inesistente; `ordine` non numerico.
Avvisi: riferimenti a guida, immagine o documento inesistenti; coordinate non valide; tipo sconosciuto; sezione vuota.

## 1.5 — Schede gastronomiche (implementata nella 0.11.0)

Tutto facoltativo: un archivio 1.5 senza queste parti si comporta come un 1.4. Le guide senza `formato` non cambiano.

### Guide: campi nuovi

| Campo | Contenuto |
|---|---|
| `formato` | vuoto = guida normale; `gastronomica` = scheda gastronomica |
| `posizione` | dettaglio pratico breve (piano, zona) |
| `orario_apertura` | orari del locale |
| `voucher_importo`, `voucher_valuta` | importo del voucher e valuta di tre lettere |
| `budget_importo`, `budget_valuta`, `budget_nota` | stima scritta nell'archivio: l'app non somma i prezzi |
| `voucher_immagine` | `media_id` dell'immagine del voucher, apribile senza rete |
| `nota_prezzi` | avvertenza in fondo alla scheda |

Data, pasto, orario e stato della prenotazione arrivano dall'attività che punta alla guida. Nessuno stato nuovo.

### Piatti (`APP_PIATTI` → `piatti[]`)

`piatto_id` (obbligatorio, unico, permanente), `guida_id` (obbligatorio, esistente), `ruolo` (obbligatorio: `ordine`, `alternativa`, `catalogo`), `ordine` (numero), `nome_originale` (obbligatorio), `pinyin`, `nome_it`, `descrizione`, `quantita`, `prezzo` (numero), `valuta`, `prezzo_nota`, `voucher` (`incluso`, `aggiuntivo`, `facoltativo`), `immagine` (`media_id`), `categoria`, `sostituisce` (`piatto_id` della stessa guida), `note`, `fonte`.

- `ordine` = "Il nostro ordine"; `alternativa` = "Alternative", sempre visibili; `catalogo` = "Catalogo completo", in una tendina chiusa, raggruppato per `categoria`. I tre elenchi non si mescolano mai.
- Senza `immagine` la riga funziona lo stesso. Se nessun piatto di un elenco ha un'immagine, l'elenco è solo testo.
- Il prezzo è mostrato nella valuta locale, con l'equivalente in euro in piccolo (cambi dell'app). `pinyin` compare solo nel dettaglio del piatto.

### Sezioni e immagini

Tipi di sezione nuovi: `aggiunte` (dopo l'ordine) e `come_funziona` (in evidenza in "Come funziona e cosa osservare", dove confluiscono tutte le altre sezioni della scheda).
`media`: campo nuovo `natura` (`originale`, `illustrativa`); `tipo` ammette anche `piatto` (1024 px nel pacchetto) e `documento` (2000 px, per i voucher).

### Errori e avvisi

Errori: `piatto_id` mancante, duplicato o non valido; guida inesistente; `ruolo` vuoto o non ammesso; `nome_originale` mancante; `ordine` non numerico.
Avvisi: importi non numerici o senza valuta (ignorati); immagini inesistenti; `sostituisce`, `voucher`, `natura`, `formato` non validi; piatti su una guida non gastronomica; scheda gastronomica senza piatti nell'ordine; piatti in un archivio con versione precedente alla 1.5.

## 1.6 — Revisione usabilità 02 (implementata nella 0.12.0)

Tutto facoltativo: un archivio 1.6 senza queste parti si comporta come un 1.5. Nessuno stato nuovo. Il contratto completo, con gli esempi per il foglio, è nel documento privato "Contratto dati 1.6 e indicazioni per Nico".

### Documenti: pagine offline

| Campo | Contenuto |
|---|---|
| `pagine` | `media_id` separati da virgola, una immagine per pagina, tutti con `tipo = documento` in `media`. Con almeno una pagina il documento è apribile senza rete nel visore (pagine una sotto l'altra, un tocco ingrandisce) |
| `validita` | `titolo` = il file è il titolo valido da mostrare; `copia` = copia di consultazione (il visore lo dice in testa e indica dove sta l'originale); vuoto = non detto |
| `accesso_originale` | dove sta il titolo valido e come arrivarci (una o due righe) |

Un collegamento con `riferimento_tipo = documento` e `tipo = documento` è l'originale online, mostrato come collegamento a parte e segnato "online". Un documento senza pagine e senza collegamento resta solo come indicazione ("copia offline non presente", con `stato_file_locale` se c'è). I documenti di tipo biglietto/voucher/check-in restano sotto "Biglietti", gli altri sotto "Documenti".

### Hotel

`documenti` (id separati da virgola: voucher IT/CN, apribili dalla scheda dell'hotel e dalle card di check-in/check-out), `check_in_ora`, `check_out_ora` (`HH:MM`), `camera`, `colazione`, `extra`, `pagamento`, `prenotazione_numero`, `conferma_numero` (copiabili), `servizi_inclusi`, `richieste` (una voce per riga), `frasi` (`frase_id` per la reception), `cancellazione` (in un dettaglio chiuso). Con almeno uno di questi campi la scheda mostra il blocco "Prenotazione" strutturato; `dettagli_prenotazione` in prosa resta solo quando non c'è nulla di strutturato.

### Attività

| Campo | Contenuto |
|---|---|
| `frasi` | `frase_id` separati da virgola → pulsante "Frasi" con le sole frasi pertinenti (Copia, Mostra) |
| `compiti` | `compito_id` separati da virgola → pulsante "Checklist" (`#checklist/ID`), con la spunta anche a viaggio iniziato; il numero sul pulsante conta i compiti ancora da fare |
| `sezione_id` | sezione della guida dell'attività (o di una in `guide_extra`): il collegamento alla guida apre quella sezione, già aperta |
| `guide_extra` | `guida_id` aggiuntivi, ognuno con il proprio collegamento sulla card |
| `servizio`, `luogo_partenza`, `luogo_arrivo`, `ora_servizio`, `ora_servizio_stato` | riga del servizio sotto il titolo (codice · tratta · "partenza prevista HH:MM"); quando l'orario principale della card è diverso, accanto compare un'etichetta che dice che cos'è (Check-in, Imbarco, Ritrovo, In stazione, In aeroporto, Convocazione…, dedotta dal titolo e poi dal tipo); `ora_servizio_stato` = `verificata` / `da verificare` (badge) |

Nei testi `descrizione`, `info_pratiche`, `indicazioni`, `avvertenze` valgono i marcatori `## `, `- ` e `**` (sotto). La prima riga di `descrizione` resta visibile a card chiusa.

### Giorni e guide

- `giorni.guida_id`: guida in testa alla giornata (card "guida del giorno", es. Menu delle coccole), aperta con ritorno al giorno.
- `guide.etichetta_accesso`: testo del collegamento sulla card (`Scopri il luogo` se vuoto, `Il nostro menu` per le schede gastronomiche).
- `guide_sezioni`: tipi nuovi `accesso` (sempre aperta, sotto il titolo), `procedura` (passi numerati e campi copiabili), `condizioni` (ultima), `impostazioni` (interruttori disegnati), `elenco` (righe compatte); campi `frasi` e `compiti` (mostrati in fondo alla sezione).
- Aperta da una card, la guida non ripete azioni, indirizzo e avvertenza della card; la sezione "Fonti" non è più mostrata (i campi restano nell'archivio).

### Marcatori di testo

`## Titolo` sottotitolo · `- voce` elenco · `1) Passo` passo numerato (solo `procedura`) · `**parola**` grassetto · `> testo | traduzione` campo da copiare con traduzione sotto · `Etichetta = ON/OFF` interruttore e `Etichetta = valore` riga di valore (solo `impostazioni`) · `nome | cinese | codice | posizione | descrizione` riga di elenco, `*` iniziale = prioritaria (solo `elenco`). Il testo resta testo: nessun HTML viene interpretato.

### Precisazioni della 0.13.0 (approvate l'11/12/2026, stesso schema 1.6)

Nessuna colonna nuova. Due aggiunte minime al testo delle sezioni di guida, motivate dal documento madre dell'11/12/2026 ("immagini collocate vicino ai passaggi", avvertenza visibile in guida):

- `[M123]` su una riga da sola, solo in `guide_sezioni.testo`: colloca lì l'immagine `M123` (dentro un passo `1)` resta sotto quel passo, sopra il suo testo). L'immagine deve esistere in `media` **ed essere elencata anche nella colonna `media` della stessa sezione**: è la colonna a garantire tracciabilità e controllo della disponibilità senza rete. Identificativo inesistente: riga tolta con avviso. Identificativo esistente ma non elencato nella colonna: l'app lo associa da sé alla sezione e lo segnala con un avviso, perché il foglio venga corretto. Un media elencato nella colonna e citato nel testo compare una volta sola, nel punto citato; quelli elencati e non citati restano in coda alla sezione.
- Tipo di sezione `avvertenze` (accettato anche `avvertenza`): riquadro giallo sempre visibile sotto l'introduzione della guida, una o due frasi operative. Già usato nel foglio reale (4 sezioni), finora mostrato come sezione generica con avviso.
- Dentro una `procedura`, le righe di testo semplice subito dopo un passo appartengono a quel passo (prima restavano fuori).
- `documenti.validita` decide la priorità: `titolo` va sempre fra i Biglietti (e per primo), `copia` sempre fra i Documenti, anche se il titolo del documento contiene "biglietto" o "voucher".
- `ora_servizio_stato = da verificare` con `ora_servizio` vuota produce comunque la riga "Orario … · da verificare" (es. orario del buffet non ancora noto). L'etichetta dell'orario del servizio dipende dal tipo: Partenza (volo, treno, traghetto, trasferimento), Inizio (escursione, evento), Ingresso/Apertura (attrazione), Orario del buffet/del locale (ristorante), Check-in dalle/Check-out entro (hotel). Con `ora_fine`, la finestra `ora_servizio–ora_fine` e la durata sono del servizio; l'orario della card resta `ora_inizio` (ritrovo, convocazione, check-in).

- Schede essenziali (nulla da prenotare, nessuna guida, documento, indirizzo, collegamento o compito: colazioni, pause, riposo): nessuna azione generica. "Spesa" non compare nelle colazioni né nelle attività di tipo `libero` o `altro`, resta in tutte le altre; "Frasi" solo se la colonna `frasi` dell'attività ne elenca di proprie. Nessun campo nuovo: per togliere "Frasi" da una colazione basta svuotare la colonna.
- Guida gastronomica aperta da una card che ha già Mappa e Tassista: l'indirizzo non viene ripetuto e non c'è il blocco "Dove si trova"; resta, come riga discreta, la sola `posizione` (indicazione specifica di accesso: piano, zona, ingresso).

### Errori e avvisi

Nessun errore nuovo. Avvisi (campo ignorato): pagine che non sono media di tipo `documento`; `validita` o `ora_servizio_stato` non ammessi; ore non `HH:MM`; `guida_id` del giorno, `guide_extra`, `sezione_id`, `frasi`, `compiti`, `documenti` dell'hotel inesistenti; campi 1.6 in un archivio con versione precedente (letti lo stesso dalla 0.12.0, ma le app non aggiornate li scartano senza avvisare: esportare con `versione` `1.6`).

## Pacchetto immagini (0.10.0, `versione_pacchetto: 1`)

File separato dall'archivio, creato da `tools/pacchetto-immagini.mjs`, importato da Archivio e backup.

```json
{ "tipo": "immagini", "app": "travel-assistant", "versione_pacchetto": 1,
  "id_viaggio": "…", "revisione": "AAAAMMGG-HHMMSS", "creato_il": "…", "completo": true,
  "manifesto": [{ "media_id": "M01", "sha256": "…" }],
  "immagini": [{ "media_id": "M01", "sha256": "…", "mime": "image/jpeg", "larghezza": 1280, "altezza": 853, "byte": 142311 }],
  "dati": { "<sha256>": "<base64>" } }
```

- Le immagini stanno in un database del telefono a parte (`travel-assistant-media`), con chiavi che cominciano dal viaggio. Il database principale (`travel-assistant`, versione 1) non cambia.
- Prima di scrivere, l'app verifica viaggio, versione, impronta SHA-256 e contenuto reale di ogni immagine; poi scrive in un'unica transazione. Un pacchetto non valido non modifica nulla.
- Un'immagine già presente è sostituita solo da una revisione più recente. Nessuna rimozione automatica.
- Le immagini non entrano nell'archivio, nei backup, nel pacchetto della famiglia né nella sincronizzazione.
- Nel repository sono ammesse solo le illustrazioni inventate della demo (`tools/demo-immagini/`, `docs/demo/immagini-demo.json`).

## Backup: dati dell'utente e duplicati

| Dato | Chiave | Regola di unione al ripristino |
|---|---|---|
| Spese | `id` (UUID) | vince la modifica più recente (`modificata_il`), secondo la regola di unione qui sotto |
| Frasi personali | `id` | aggiunte solo se mancano |
| Tassi manuali | `id_viaggio` + valuta | vince quello già sul telefono |
| Spunte bagagli e cose da fare (1.2) | `id_viaggio` + id voce | vince la modifica più recente |
| Idee per l'app (1.2) | `id` (UUID) | vince la modifica più recente; le eliminate restano eliminate |

Il backup resta un unico file JSON. I campi nuovi sono facoltativi, quindi i backup 0.2, 0.3 e 0.4 restano ripristinabili.
La sincronizzazione automatica tra telefoni non esiste: i dati passano da un telefono all'altro con il backup o, dalla 0.7.0, con il pacchetto della famiglia.

### Regola di unione (dalla 0.7.0, unica per backup, pacchetto della famiglia, database e anteprima)

La regola è un ordine totale: dati gli stessi dati, ogni telefono arriva allo stesso risultato, in qualunque ordine e quante volte li riceva.

1. **Date come istanti, con fuso esplicito obbligatorio.** `modificata_il` delle spese, `il` delle spunte e `creato_il` del pacchetto devono essere ISO 8601 con fuso esplicito: `AAAA-MM-GGThh:mm[:ss[.mmm]]` seguito da `Z` oppure `±hh:mm`. Un valore senza fuso (`2026-11-20T10:00:00`), solo data o in altro formato fa **rifiutare** il backup o il pacchetto con un messaggio che lo spiega, perché indicherebbe istanti diversi su telefoni con fusi diversi. I valori validi sono salvati in UTC con millisecondi (`2026-11-20T10:00:00.000Z`) e confrontati come numeri, mai come testo. L'app ha sempre scritto queste date con la `Z` finale: i backup e i pacchetti creati finora restano validi. L'interpretazione non usa il fuso del dispositivo (`msIstante` in `docs/js/model.js`).
2. **Vince l'istante più recente.**
3. **A parità di istante, per le spese vince l'eliminazione** sulla modifica.
4. **A parità anche di questo**, vince la voce il cui contenuto normalizzato viene dopo in un ordinamento fisso (chiavi ordinate, campi vuoti esclusi). È una scelta arbitraria ma uguale su tutti i telefoni.
5. **Modifica ed eliminazione.** Un'eliminazione è una modifica con `eliminata: true`: non ricompare da dati più vecchi. Una modifica con istante successivo all'eliminazione fa tornare la spesa.
6. **Eliminazione di una spesa mai vista.** Viene conservata comunque (serve a propagarla), è contata come eliminazione e non come spesa aggiunta, compare nell'anteprima e attiva il promemoria di inoltro.
7. **Data obbligatoria.** Una spesa senza `modificata_il` valida o una spunta senza `il` valido (campo assente, vuoto, non ISO, senza fuso) fa rifiutare l'intero backup o pacchetto, prima di scrivere qualsiasi dato.
8. **Voci già salvate senza data valida.** Possono esistere solo su telefoni che le hanno ricevute da versioni precedenti. Non vengono cancellate e non ricevono un fuso per ipotesi:
   - nel **backup** escono in una sezione a parte, facoltativa, `voci_senza_data_valida: { spese: [...], preparazione_utente: { id_viaggio: { bagagli, compiti } } }`, con la data com'era; il resto del file resta valido. Al ripristino valgono come "più vecchie di tutto": vengono aggiunte se mancano e non sostituiscono mai un dato con data valida. Una voce con data valida dentro questa sezione, o presente anche nelle sezioni normali, fa rifiutare il backup;
   - nel **pacchetto della famiglia** non entrano (la sezione non esiste e viene ignorata); chi condivide vede quante voci sono rimaste fuori;
   - tornano normali appena la voce viene modificata di nuovo sul telefono.

Funzioni: `separaSenzaData`, `msIstante`, `spesaVince`, `voceVince`, `mergeOnlineRates` in `docs/js/model.js`. Test: `tests/modello.mjs` sezioni 10, 11 e 12, `tests/famiglia.cjs`.

## Pacchetto della famiglia (0.7.0, `versione_famiglia: 1`)

File JSON creato da Altro › Famiglia › Condividi e letto da Ricevi. Non è prodotto dal foglio e non contiene impostazioni.

| Campo | Tipo | Note |
|---|---|---|
| `tipo` | `"famiglia"` | obbligatorio |
| `app` | `"travel-assistant"` | obbligatorio |
| `versione_famiglia` | `1` | una versione diversa viene rifiutata |
| `versione_app` | testo | informativo |
| `creato_il` | data e ora ISO | obbligatorio |
| `id_viaggio` | testo | deve coincidere con il viaggio sul telefono |
| `mittente` | `{ device_id, partecipante_id, dispositivo }` | `device_id` obbligatorio. `partecipante_id` è dichiarato, non autenticato: se non è fra i partecipanti dell'archivio viene ignorato con un avviso |
| `visti` | `{ device_id: { partecipante_id, dispositivo, creato_il } }` | ultimi pacchetti che il mittente ha ricevuto da altri telefoni; chi riceve li registra come "riferiti tramite", non come ricevuti direttamente |
| `spese` | elenco | solo del viaggio, eliminate comprese; campi dei backup più `registrata_da` e `modificata_da` (id partecipante, facoltativi) |
| `preparazione_utente` | `{ id_viaggio: { bagagli, compiti } }` | ogni voce `{ v, il, da? }`; `il` obbligatorio e con fuso |
| `archivio` | archivio 1.x | facoltativo; obbligatorio solo per un telefono senza viaggio |

Rifiutato senza toccare i dati: altro viaggio, versione sconosciuta, spesa non valida, modifiche datate oltre 10 minuti nel futuro rispetto al telefono che riceve.

Stato locale `famiglia` (chiave `kv`, non entra nei backup né nei pacchetti): `{ id_viaggio: { dispositivi: { device_id: { partecipante_id, dispositivo, creato_il, ricevuto_il?, tramite? } }, inviato_il, in_attesa, da_inoltrare } }`. `inviato_il` è il momento in cui è stato creato l'ultimo pacchetto, non una conferma di ricezione. `tramite` indica una notizia riferita da un altro telefono: sparisce quando arriva direttamente un pacchetto con istante uguale o successivo.

## Compatibilità

- **App 0.4.0** (pubblicata): accetta solo archivi con `versione` `1.0` o `1.1`.
  Un archivio con `versione 1.2` viene **rifiutato** con un messaggio chiaro e l'archivio già presente resta intatto.
- **App 0.5.0** (pubblicata il 29/11/2026): accetta `1.0`, `1.1` e `1.2` (`SCHEMA_SUPPORTATI` in `docs/js/model.js`).
  Gli archivi 1.0 e 1.1 continuano a funzionare: senza bagagli, cose da fare e scadenze la Preparazione semplicemente non compare.
- Quindi l'Apps Script deve continuare a esportare `1.1` finché la 0.5.0 non è pubblicata **e** aggiornata sui telefoni.
  Il passaggio va fatto in quest'ordine: prima si pubblica l'app, poi si cambia l'export.
- **App 0.9.0**: accetta anche `1.3`. Le versioni fino alla 0.8.0 rifiutano un archivio 1.3: l'esportazione passa a `1.3` solo dopo che tutti i telefoni hanno la 0.9.0. Fino ad allora resta `1.2`, senza `contenitori` e `bagagli_ripartizione`.
- In un archivio 1.2 la 0.5.0 segnala con un avviso, senza rifiutare: `approfondimenti` e `ristoranti` presenti (mostrati in una versione successiva), `fuso` per attività diverso da quello del viaggio (orari mostrati come scritti).
- Campi in più dentro un archivio 1.1 (per esempio `fuso` su un'attività) vengono ignorati senza errori.
- **App 0.10.0**: accetta anche `1.4`. Le versioni fino alla 0.9.2 rifiutano un archivio 1.4 e tengono quello presente: l'esportazione passa a `1.4` solo dopo che tutti i telefoni hanno la 0.10.0. La 0.10.0 legge gli archivi da 1.0 a 1.3 senza differenze rispetto a prima, card del Programma a parte.
- **App 0.11.0**: accetta anche `1.5`. Le versioni fino alla 0.10.2 rifiutano un archivio 1.5 e tengono quello presente: l'esportazione passa a `1.5` solo dopo che tutti i telefoni hanno la 0.11.0. Piatti e campi nuovi vanno esportati solo con `versione` `1.5`: in un archivio 1.4 la 0.10.x li scarterebbe senza avvisare, e ripubblicando il viaggio li toglierebbe agli altri telefoni.
- **App 0.12.0**: accetta anche `1.6`. La 0.11.0 rifiuta un archivio 1.6 con un messaggio chiaro e tiene quello presente, anche quando arriva dalla sincronizzazione: l'esportazione passa a `1.6` solo dopo che tutti i telefoni hanno la 0.12.0. Fino ad allora un export 1.5 resta importabile da entrambe le versioni; i campi 1.6 eventualmente presenti in un archivio 1.5 vengono letti dalla 0.12.0 (con avviso) e scartati dalla 0.11.0, che ripubblicando il viaggio li toglierebbe agli altri telefoni.
- Ritorno alla versione precedente: il database principale non cambia versione, quindi il codice della 0.9.x riapre gli stessi dati. Verificato in `tests/aggiornamento.cjs` anche con un archivio 1.4 già importato.
