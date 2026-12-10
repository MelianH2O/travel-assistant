// Scheda gastronomica di prova (schema 1.5): tutto inventato. Si aggiunge alla demo 1.4, che resta com'è.
// Uso: const a = require('./gastro-dati.cjs').conGastronomia(demo);
const AGGIUNTE = {
  "media": [
    {
      "media_id": "M08",
      "tipo": "piatto",
      "file": "piatto-pollo.svg",
      "didascalia": "Pollo alla salsa di soia (illustrazione)",
      "testo_alternativo": "Piatto con fette di pollo laccato",
      "natura": "illustrativa",
      "fonte": "Illustrazione creata per la demo",
      "attribuzione": "Altrove, dominio pubblico"
    },
    {
      "media_id": "M09",
      "tipo": "piatto",
      "file": "piatto-zuppa.svg",
      "didascalia": "Zuppa di luffa e gamberi (illustrazione)",
      "testo_alternativo": "Ciotola di zuppa chiara con verdure e gamberi",
      "natura": "illustrativa",
      "fonte": "Illustrazione creata per la demo",
      "attribuzione": "Altrove, dominio pubblico"
    },
    {
      "media_id": "M10",
      "tipo": "piatto",
      "file": "piatto-verdure.svg",
      "didascalia": "Verdure saltate (illustrazione)",
      "testo_alternativo": "Piatto di verdure a foglia",
      "natura": "illustrativa",
      "fonte": "Illustrazione creata per la demo",
      "attribuzione": "Altrove, dominio pubblico"
    },
    {
      "media_id": "M11",
      "tipo": "piatto",
      "file": "piatto-te.svg",
      "didascalia": "Tè al limone (illustrazione)",
      "testo_alternativo": "Bicchiere di tè con fette di limone",
      "natura": "illustrativa",
      "fonte": "Illustrazione creata per la demo",
      "attribuzione": "Altrove, dominio pubblico"
    },
    {
      "media_id": "M12",
      "tipo": "piatto",
      "file": "piatto-tofu.svg",
      "didascalia": "Tofu della casa (illustrazione)",
      "testo_alternativo": "Ciotola di tofu con erba cipollina",
      "natura": "illustrativa",
      "fonte": "Illustrazione creata per la demo",
      "attribuzione": "Altrove, dominio pubblico"
    },
    {
      "media_id": "M13",
      "tipo": "documento",
      "file": "voucher-demo.svg",
      "didascalia": "Voucher dimostrativo, non valido",
      "testo_alternativo": "Voucher inventato con un codice finto",
      "natura": "",
      "fonte": "Illustrazione creata per la demo",
      "attribuzione": "Altrove, dominio pubblico"
    }
  ],
  "guide": [
    {
      "guida_id": "G04",
      "titolo": "Sala da tè Esempio (DEMO)",
      "immagine": "",
      "nome_locale": "示例茶楼（示例广场店）",
      "indirizzo": "8 Dim Sum Road, Example District",
      "indirizzo_locale": "广州市示例区点心路8号",
      "stato_indirizzo": "verificato",
      "coordinate": "",
      "sistema_coordinate": "",
      "fonti": "Testi, piatti e prezzi inventati per la demo.",
      "verificato_il": "2026-12-10",
      "formato": "gastronomica",
      "posizione": "Example Mall · 3F · Zona est",
      "orario_apertura": "10:00–22:00",
      "voucher_importo": 178,
      "voucher_valuta": "CNY",
      "budget_importo": 216,
      "budget_valuta": "CNY",
      "budget_nota": "per tre",
      "voucher_immagine": "M13",
      "nota_prezzi": "Prezzi inventati per la demo, non garantiti per il giorno della visita."
    }
  ],
  "guide_sezioni": [
    {
      "sezione_id": "GS14",
      "guida_id": "G04",
      "ordine": 1,
      "tipo": "aggiunte",
      "titolo": "",
      "testo": "Terza porzione di riso e servizio tè: ¥9 indicativi. Eventuali altre portate secondo appetito.",
      "media": ""
    },
    {
      "sezione_id": "GS15",
      "guida_id": "G04",
      "ordine": 2,
      "tipo": "come_funziona",
      "titolo": "",
      "testo": "Mostrare il voucher prima di ordinare e chiedere conferma dell'utilizzo in tre. Non convalidarlo prima della conferma.",
      "media": ""
    },
    {
      "sezione_id": "GS16",
      "guida_id": "G04",
      "ordine": 3,
      "tipo": "cosa_osservare",
      "titolo": "Ricerca gastronomica",
      "testo": "Osservare la consistenza della pelle del pollo, la penetrazione della marinatura e l'equilibrio tra dolcezza e sapidità.",
      "media": ""
    },
    {
      "sezione_id": "GS17",
      "guida_id": "G04",
      "ordine": 4,
      "tipo": "altro",
      "titolo": "Salsa della casa",
      "testo": "Salsa di soia chiara\nZenzero grattugiato\nCipollotto\nUn filo di olio caldo",
      "media": ""
    }
  ],
  "piatti": [
    {
      "piatto_id": "D01",
      "guida_id": "G04",
      "ruolo": "ordine",
      "ordine": 1,
      "nome_originale": "示例豉油鸡",
      "pinyin": "shìlì chǐyóu jī",
      "nome_it": "Pollo alla salsa di soia",
      "descrizione": "Mezza porzione",
      "quantita": "",
      "prezzo": 68,
      "valuta": "CNY",
      "prezzo_nota": "riferimento",
      "voucher": "incluso",
      "immagine": "M08",
      "categoria": "",
      "sostituisce": "",
      "note": "",
      "fonte": "Menu inventato per la demo"
    },
    {
      "piatto_id": "D02",
      "guida_id": "G04",
      "ruolo": "ordine",
      "ordine": 2,
      "nome_originale": "鲜虾煮丝瓜",
      "pinyin": "xiānxiā zhǔ sīguā",
      "nome_it": "Gamberi e luffa in brodo",
      "descrizione": "",
      "quantita": "",
      "prezzo": 48,
      "valuta": "CNY",
      "prezzo_nota": "riferimento",
      "voucher": "incluso",
      "immagine": "M09",
      "categoria": "",
      "sostituisce": "",
      "note": "",
      "fonte": "Menu inventato per la demo"
    },
    {
      "piatto_id": "D03",
      "guida_id": "G04",
      "ruolo": "ordine",
      "ordine": 3,
      "nome_originale": "蒜蓉菜心",
      "pinyin": "",
      "nome_it": "Verdure saltate all'aglio",
      "descrizione": "",
      "quantita": "",
      "prezzo": 38,
      "valuta": "CNY",
      "prezzo_nota": "riferimento",
      "voucher": "incluso",
      "immagine": "M10",
      "categoria": "",
      "sostituisce": "",
      "note": "",
      "fonte": "Menu inventato per la demo"
    },
    {
      "piatto_id": "D04",
      "guida_id": "G04",
      "ruolo": "ordine",
      "ordine": 4,
      "nome_originale": "柠檬茶",
      "pinyin": "",
      "nome_it": "Tè al limone",
      "descrizione": "",
      "quantita": "2 porzioni",
      "prezzo": "",
      "valuta": "",
      "prezzo_nota": "",
      "voucher": "incluso",
      "immagine": "M11",
      "categoria": "",
      "sostituisce": "",
      "note": "Chiedere poco zucchero.",
      "fonte": "Menu inventato per la demo"
    },
    {
      "piatto_id": "D05",
      "guida_id": "G04",
      "ruolo": "ordine",
      "ordine": 5,
      "nome_originale": "白饭",
      "pinyin": "",
      "nome_it": "Riso bianco",
      "descrizione": "",
      "quantita": "terza porzione",
      "prezzo": 3,
      "valuta": "CNY",
      "prezzo_nota": "a porzione",
      "voucher": "aggiuntivo",
      "immagine": "",
      "categoria": "",
      "sostituisce": "",
      "note": "",
      "fonte": "Menu inventato per la demo"
    },
    {
      "piatto_id": "D06",
      "guida_id": "G04",
      "ruolo": "alternativa",
      "ordine": 1,
      "nome_originale": "石磨豆腐",
      "pinyin": "",
      "nome_it": "Tofu della casa",
      "descrizione": "",
      "quantita": "",
      "prezzo": 29,
      "valuta": "CNY",
      "prezzo_nota": "",
      "voucher": "facoltativo",
      "immagine": "M12",
      "categoria": "",
      "sostituisce": "D03",
      "note": "Facoltativo per chi preferisce un piatto delicato.",
      "fonte": "Menu inventato per la demo"
    },
    {
      "piatto_id": "D07",
      "guida_id": "G04",
      "ruolo": "catalogo",
      "ordine": 1,
      "nome_originale": "虾饺",
      "pinyin": "",
      "nome_it": "Ravioli di gamberi al vapore",
      "descrizione": "",
      "quantita": "",
      "prezzo": 32,
      "valuta": "CNY",
      "prezzo_nota": "",
      "voucher": "",
      "immagine": "",
      "categoria": "Dim sum",
      "sostituisce": "",
      "note": "",
      "fonte": "Menu inventato per la demo"
    },
    {
      "piatto_id": "D08",
      "guida_id": "G04",
      "ruolo": "catalogo",
      "ordine": 2,
      "nome_originale": "叉烧包",
      "pinyin": "",
      "nome_it": "Panini al vapore con maiale",
      "descrizione": "",
      "quantita": "",
      "prezzo": 26,
      "valuta": "CNY",
      "prezzo_nota": "",
      "voucher": "",
      "immagine": "",
      "categoria": "Dim sum",
      "sostituisce": "",
      "note": "",
      "fonte": "Menu inventato per la demo"
    },
    {
      "piatto_id": "D09",
      "guida_id": "G04",
      "ruolo": "catalogo",
      "ordine": 3,
      "nome_originale": "普洱茶",
      "pinyin": "",
      "nome_it": "Tè pu'er",
      "descrizione": "",
      "quantita": "",
      "prezzo": 12,
      "valuta": "CNY",
      "prezzo_nota": "a persona",
      "voucher": "",
      "immagine": "",
      "categoria": "Bevande",
      "sostituisce": "",
      "note": "",
      "fonte": "Menu inventato per la demo"
    }
  ],
  "collegamenti": [
    {
      "collegamento_id": "L43",
      "riferimento_tipo": "guida",
      "riferimento_id": "G04",
      "etichetta": "Mappa",
      "tipo": "mappa",
      "url": "https://maps.apple.com/?q=Sala%20da%20te%20Esempio",
      "richiede_rete": true,
      "descrizione": ""
    }
  ]
};
function conGastronomia(demo) {
  const a = JSON.parse(JSON.stringify(demo));
  a.versione = '1.5';
  for (const k of ['media', 'guide', 'guide_sezioni', 'collegamenti']) a[k] = [...(a[k] || []), ...JSON.parse(JSON.stringify(AGGIUNTE[k]))];
  a.piatti = JSON.parse(JSON.stringify(AGGIUNTE.piatti));
  const pranzo = a.attivita.find(x => x.attivita_id === 'A05');
  Object.assign(pranzo, { guida_id: 'G04', fascia: 'pranzo', stato_prenotazione: 'pagato' });
  return a;
}
module.exports = { conGastronomia, AGGIUNTE };
