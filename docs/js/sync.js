// Sincronizzazione della famiglia (0.8.0). Il servizio online è una cassetta postale: riceve e consegna
// pacchetti GIÀ CIFRATI su questo telefono. La chiave non lascia mai i telefoni: viaggia solo nell'invito.
// Nessuna libreria esterna: solo fetch e WebCrypto. Senza rete l'app funziona come prima.

// Indirizzo del progetto e chiave pubblicabile: sono fatti per stare nel codice pubblico.
// I dati sono protetti dalle regole di accesso del database e dalla cifratura, non da questi due valori.
export const SERVIZIO = {
  url: 'https://yrqxkdzmuapthpzfpvmu.supabase.co',
  chiave: 'sb_publishable_lSylXbClRocfTFL4Pyv31g_gb9oj02A',
};
export const VERSIONE_INVITO = 1;
const ATTESA_MS = 20000;

// ---------- codifiche ----------
const enc = new TextEncoder(), dec = new TextDecoder();
export function b64(bytes) { let s = ''; const u = new Uint8Array(bytes); for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); }
export function unb64(t) { const s = atob(t); const u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; }
const hex = bytes => [...new Uint8Array(bytes)].map(x => x.toString(16).padStart(2, '0')).join('');
function uuid() {
  if (crypto.randomUUID) return crypto.randomUUID();
  const r = crypto.getRandomValues(new Uint8Array(16)); r[6] = (r[6] & 0x0f) | 0x40; r[8] = (r[8] & 0x3f) | 0x80;
  const h = hex(r); return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

// ---------- chiavi e cifratura (AES-GCM a 256 bit) ----------
export function nuovoGruppo() {
  return { gruppo: uuid(), chiave: b64(crypto.getRandomValues(new Uint8Array(32))), ingresso: hex(crypto.getRandomValues(new Uint8Array(32))) };
}
export async function hashIngresso(ingresso) { return hex(await crypto.subtle.digest('SHA-256', enc.encode(ingresso))); }
const importa = chiave => crypto.subtle.importKey('raw', unb64(chiave), 'AES-GCM', false, ['encrypt', 'decrypt']);
// "contesto" lega il testo cifrato al gruppo e al tipo di contenuto: un pacchetto non può essere spacciato per archivio, né spostato in un altro gruppo.
export async function cifra(chiave, contesto, oggetto) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode(contesto) }, await importa(chiave), enc.encode(JSON.stringify(oggetto)));
  return `v1.${b64(iv)}.${b64(ct)}`;
}
export async function decifra(chiave, contesto, testo) {
  const p = String(testo || '').split('.');
  if (p.length !== 3 || p[0] !== 'v1') throw new Error('Formato del contenuto cifrato non riconosciuto.');
  let chiaro;
  try { chiaro = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(p[1]), additionalData: enc.encode(contesto) }, await importa(chiave), unb64(p[2])); }
  catch { throw new Error('Contenuto non decifrabile con la chiave di questo gruppo.'); }
  return JSON.parse(dec.decode(chiaro));
}

// ---------- invito ----------
const RE_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export function creaInvito(stato, idViaggio, nomeViaggio) {
  return { tipo: 'invito-famiglia', app: 'travel-assistant', versione_invito: VERSIONE_INVITO, id_viaggio: idViaggio, viaggio: nomeViaggio || '', gruppo: stato.gruppo, chiave: stato.chiave, ingresso: stato.ingresso };
}
export function validaInvito(raw) {
  const errori = [];
  if (!raw || typeof raw !== 'object' || raw.tipo !== 'invito-famiglia' || raw.app !== 'travel-assistant') return { ok: false, errori: ['Il file non è un invito di Altrove.'] };
  if (raw.versione_invito !== VERSIONE_INVITO) errori.push('Invito creato da una versione diversa dell\'app: aggiorna Altrove su entrambi i telefoni.');
  if (typeof raw.id_viaggio !== 'string' || !/^[A-Za-z0-9._-]{1,80}$/.test(raw.id_viaggio)) errori.push('Invito senza identificativo del viaggio valido.');
  if (typeof raw.gruppo !== 'string' || !RE_UUID.test(raw.gruppo)) errori.push('Invito senza gruppo valido.');
  if (typeof raw.ingresso !== 'string' || !/^[0-9a-f]{64}$/.test(raw.ingresso)) errori.push('Invito senza codice di ingresso valido.');
  let lunga = false; try { lunga = unb64(raw.chiave).length === 32; } catch { /* non è base64 */ }
  if (!lunga) errori.push('Invito senza chiave di cifratura valida.');
  if (errori.length) return { ok: false, errori };
  return { ok: true, invito: { id_viaggio: raw.id_viaggio, viaggio: typeof raw.viaggio === 'string' ? raw.viaggio.slice(0, 120) : '', gruppo: raw.gruppo, chiave: raw.chiave, ingresso: raw.ingresso } };
}

// ---------- trasporto ----------
export class ErroreRete extends Error {}
async function chiama(percorso, { metodo = 'GET', corpo, gettone, intestazioni = {} } = {}) {
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), ATTESA_MS);
  let res;
  try {
    res = await fetch(SERVIZIO.url + percorso, {
      method: metodo, signal: ctl.signal, cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer',
      headers: { apikey: SERVIZIO.chiave, ...(gettone ? { Authorization: 'Bearer ' + gettone } : {}), ...(corpo !== undefined ? { 'Content-Type': 'application/json' } : {}), ...intestazioni },
      body: corpo !== undefined ? JSON.stringify(corpo) : undefined,
    });
  } catch { throw new ErroreRete('Servizio non raggiungibile: controlla la rete (in Cina serve l\'eSIM o la VPN) e riprova.'); }
  finally { clearTimeout(t); }
  const testo = await res.text(); let dati = null;
  try { dati = testo ? JSON.parse(testo) : null; } catch { /* risposta non JSON */ }
  if (!res.ok) { const e = new Error((dati && (dati.message || dati.msg || dati.error_description || dati.error)) || `Errore ${res.status}`); e.status = res.status; throw e; }
  return dati;
}
function spiega(e) {
  const m = String(e && e.message || e);
  if (e instanceof ErroreRete) return m;
  if (/anonymous sign-?ins are disabled/i.test(m)) return 'Il servizio non accetta ancora nuovi telefoni: va attivato l\'accesso anonimo nel pannello.';
  if (/invito non valido/.test(m)) return 'Invito non valido per questo gruppo.';
  if (/gruppo completo/.test(m)) return 'Il gruppo ha già il numero massimo di telefoni.';
  if (/limite gruppi/.test(m)) return 'Non è possibile creare altri gruppi.';
  if (e && e.status === 429) return 'Troppe richieste in poco tempo: riprova fra qualche minuto.';
  if (e && (e.status === 540 || e.status === 503)) return 'Il servizio è sospeso o non disponibile: va riattivato dal pannello.';
  return 'Il servizio ha risposto con un errore: ' + m;
}

// stato: { gruppo, chiave, ingresso, creatore, sessione: { accesso, rinnovo, scade, utente }, membro }
// salva(stato): rende permanente lo stato dopo ogni passo riuscito.
export function servizio(stato, salva) {
  const s = stato;
  async function sessione() {
    const ora = Math.floor(Date.now() / 1000);
    if (s.sessione && s.sessione.accesso && s.sessione.scade - 60 > ora) return s.sessione;
    let r;
    if (s.sessione && s.sessione.rinnovo) {
      try { r = await chiama('/auth/v1/token?grant_type=refresh_token', { metodo: 'POST', corpo: { refresh_token: s.sessione.rinnovo } }); }
      catch (e) { if (e instanceof ErroreRete) throw e; r = null; /* sessione persa: nuova identità, poi rientro con l'invito */ }
    }
    if (!r) { r = await chiama('/auth/v1/signup', { metodo: 'POST', corpo: { data: {}, gotrue_meta_security: {} } }); s.membro = false; }
    if (!r || !r.access_token || !r.user || !r.user.id) throw new Error('risposta di accesso incompleta');
    s.sessione = { accesso: r.access_token, rinnovo: r.refresh_token || '', scade: r.expires_at || ora + (r.expires_in || 3600), utente: r.user.id };
    await salva(s);
    return s.sessione;
  }
  async function conAccesso(percorso, opzioni = {}) {
    let se = await sessione();
    try { return await chiama(percorso, { ...opzioni, gettone: se.accesso }); }
    catch (e) {
      if (e.status !== 401) throw e;
      s.sessione = { ...s.sessione, scade: 0 }; se = await sessione();
      return chiama(percorso, { ...opzioni, gettone: se.accesso });
    }
  }
  async function entra() {
    await sessione();
    if (s.membro) return;
    if (s.creatore && !s.creato) {
      try { await conAccesso('/rest/v1/rpc/crea_gruppo', { metodo: 'POST', corpo: { p_gruppo: s.gruppo, p_ingresso_hash: await hashIngresso(s.ingresso) } }); }
      catch (e) { if (e.status !== 409 && !/duplicate key/i.test(e.message)) throw e; await conAccesso('/rest/v1/rpc/entra_nel_gruppo', { metodo: 'POST', corpo: { p_gruppo: s.gruppo, p_ingresso: s.ingresso } }); }
      s.creato = true;
    } else await conAccesso('/rest/v1/rpc/entra_nel_gruppo', { metodo: 'POST', corpo: { p_gruppo: s.gruppo, p_ingresso: s.ingresso } });
    s.membro = true; await salva(s);
  }
  const g = () => encodeURIComponent(s.gruppo);
  return {
    spiega,
    entra,
    async caricaPacchetto(oggetto, versione) {
      await entra();
      const contenuto = await cifra(s.chiave, `${s.gruppo}|pacchetto`, oggetto);
      await conAccesso('/rest/v1/pacchetti?on_conflict=gruppo_id,utente_id', { metodo: 'POST', intestazioni: { Prefer: 'resolution=merge-duplicates,return=minimal' }, corpo: { gruppo_id: s.gruppo, utente_id: s.sessione.utente, versione, contenuto } });
    },
    async scaricaPacchetti() {
      await entra();
      const righe = await conAccesso(`/rest/v1/pacchetti?gruppo_id=eq.${g()}&utente_id=neq.${encodeURIComponent(s.sessione.utente)}&select=utente_id,versione,aggiornato_il,contenuto`) || [];
      const out = [];
      for (const r of righe) {
        try { out.push({ utente: r.utente_id, versione: r.versione, aggiornato_il: r.aggiornato_il, pacchetto: await decifra(s.chiave, `${s.gruppo}|pacchetto`, r.contenuto) }); }
        catch (e) { out.push({ utente: r.utente_id, versione: r.versione, aggiornato_il: r.aggiornato_il, errore: e.message }); }
      }
      return out;
    },
    async archivioStato() {
      await entra();
      const r = await conAccesso(`/rest/v1/archivio?gruppo_id=eq.${g()}&select=versione,pubblicato_il,pubblicato_da`) || [];
      return r[0] ? { versione: r[0].versione, pubblicato_il: r[0].pubblicato_il, mio: r[0].pubblicato_da === s.sessione.utente } : null;
    },
    async archivioLeggi() {
      await entra();
      const r = await conAccesso(`/rest/v1/archivio?gruppo_id=eq.${g()}&select=versione,pubblicato_il,contenuto`) || [];
      if (!r[0]) return null;
      return { versione: r[0].versione, pubblicato_il: r[0].pubblicato_il, archivio: await decifra(s.chiave, `${s.gruppo}|archivio`, r[0].contenuto) };
    },
    async archivioPubblica(archivio) {
      await entra();
      const ora = await this.archivioStato();
      const versione = (ora ? ora.versione : 0) + 1;
      const contenuto = await cifra(s.chiave, `${s.gruppo}|archivio`, archivio);
      await conAccesso('/rest/v1/archivio?on_conflict=gruppo_id', { metodo: 'POST', intestazioni: { Prefer: 'resolution=merge-duplicates,return=minimal' }, corpo: { gruppo_id: s.gruppo, versione, contenuto } });
      return versione;
    },
  };
}
