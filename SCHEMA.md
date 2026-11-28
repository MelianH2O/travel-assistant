# Schema dell'archivio di viaggio

Questo documento è il riferimento per lo scambio con il foglio Google: ChatGPT adegua il foglio e l'esportazione, l'app legge il JSON.
I nomi delle colonne delle schede tecniche `APP_*` coincidono con i campi del JSON.

| Versione | Stato | Contenuto |
|---|---|---|
| 1.0 | in uso | giorni, hotel, documenti, contatti, frasi, cambi, collegamenti generici |
| 1.1 | implementata nell'app 0.4.0 (ramo UX) | attività strutturate e collegamenti contestuali |
| 1.2 | **proposta, non implementata** | partenza, partecipanti, bagagli, cose da fare, scadenze, approfondimenti |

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

1. **Intervallo di ogni attività**:
   - con `ora_inizio`: dall'inizio a `ora_fine`; senza `ora_fine`, fino all'inizio dell'attività successiva;
   - con la sola `fascia`, intervalli convenzionali:

     | mattina | pranzo | pomeriggio | sera | notte | giornata |
     |---|---|---|---|---|---|
     | 06:00–12:00 | 12:00–14:30 | 14:30–19:00 | 19:00–23:00 | 23:00–24:00 | tutto il giorno |

   - senza orario né fascia: nessun intervallo. L'app non sa quando si svolge e non finge di saperlo.
2. **Etichetta mostrata**:
   - "In programma adesso" durante l'intervallo, con "A seguire" se c'è un'attività dopo;
   - "Prossima attività" prima dell'inizio;
   - finito l'intervallo, propone la successiva. Non considera svolta l'attività finita, che resta nel Programma.
3. **Casi particolari**:
   - l'ultima attività con orario ma senza fine: "Ultimo impegno previsto · dalle 19:30", senza dire che è in corso;
   - tutto concluso: "Nessun altro impegno previsto";
   - nessuna attività nel giorno: "Giornata libera";
   - nessuna attività del giorno ha orari o fasce: "Previsto oggi", con l'elenco in ordine indicativo;
   - archivio 1.0, senza attività: le prime righe del programma testuale, con l'etichetta "Programma previsto oggi".
4. **Aggiornamento**: la Home si ricalcola al cambio di minuto e al ritorno in primo piano, anche offline.

## 1.1 — Collegamenti (`APP_COLLEGAMENTI` → `collegamenti[]`)

| Campo | Tipo | Obbl. | Note |
|---|---|---|---|
| `collegamento_id` | testo | no | generato se manca |
| `riferimento_tipo` | `attivita` `hotel` `documento` `giorno`; **1.2**: `approfondimento` `preparazione` `scadenza` `bagaglio` | no | vuoto = collegamento generico (sezione App) |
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

## 1.2 — Proposta (da concordare)

### Partenza e passaggio alla modalità viaggio

Campi nuovi a livello di viaggio:

| Campo | Tipo | Esempio |
|---|---|---|
| `partenza_data_ora` | data e ora locale | `2026-12-22T10:30` |
| `partenza_fuso` | fuso IANA del luogo di partenza | `Europe/Rome` |
| `partenza_luogo` | testo | città o aeroporto di partenza |

**Regola**: la modalità viaggio inizia a `partenza_data_ora` nel fuso `partenza_fuso`. Da quel momento Preparazione esce dalla navigazione ordinaria, mentre i suoi dati restano.
Se i due campi mancano, il viaggio inizia alle 00:00 del primo giorno nel fuso del viaggio, come oggi. In questo caso l'app lo dice in Preparazione.
**Da confermare con te prima di implementarla.**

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
- forma: `{ id_viaggio: { voce_id: { fatto: true, il: ISO } } }`;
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
| `avvisi_minuti` | numeri separati da virgola | no | anticipi degli avvisi, es. `1440, 120` |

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

## Backup: dati dell'utente e duplicati

| Dato | Chiave | Regola di unione al ripristino |
|---|---|---|
| Spese | `id` (UUID) | vince la modifica più recente (`modificata_il`); le eliminate restano eliminate |
| Frasi personali | `id` | aggiunte solo se mancano |
| Tassi manuali | `id_viaggio` + valuta | vince quello già sul telefono |
| Spunte bagagli e cose da fare (1.2) | `id_viaggio` + id voce | vince la modifica più recente |
| Idee per l'app (1.2) | `id` (UUID) | vince la modifica più recente; le eliminate restano eliminate |

Il backup resta un unico file JSON. I campi nuovi sono facoltativi, quindi i backup 0.2, 0.3 e 0.4 restano ripristinabili.
La sincronizzazione automatica tra telefoni non esiste: il backup è il modo per passare i dati da un telefono all'altro.

## Compatibilità

- L'app accetta `versione` `1.0`, `1.1` e, quando sarà implementata, `1.2`.
- Un archivio 1.2 caricato in un'app 0.4.0 funziona, ma ignora le sezioni nuove.
- Un archivio 1.0 caricato in un'app nuova funziona: le sezioni assenti semplicemente non compaiono.
