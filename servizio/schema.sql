-- Altrove: schema del servizio di sincronizzazione (Supabase / Postgres).
-- Il servizio è una cassetta postale per contenuti CIFRATI sul telefono: il database non contiene dati leggibili.
-- Richiede l'accesso anonimo attivo (Authentication > Sign In / Providers > Allow anonymous sign-ins).
-- Nessun segreto in questo file.

create schema if not exists privato;
revoke all on schema privato from public, anon, authenticated;

create table public.gruppi (
  id uuid primary key,
  ingresso_hash text not null check (ingresso_hash ~ '^[0-9a-f]{64}$'),
  creato_da uuid not null default auth.uid(),
  creato_il timestamptz not null default now()
);
create table public.membri (
  gruppo_id uuid not null references public.gruppi(id) on delete cascade,
  utente_id uuid not null,
  entrato_il timestamptz not null default now(),
  primary key (gruppo_id, utente_id)
);
create index membri_utente on public.membri (utente_id);
create table public.pacchetti (
  gruppo_id uuid not null references public.gruppi(id) on delete cascade,
  utente_id uuid not null default auth.uid(),
  versione bigint not null default 1 check (versione > 0),
  aggiornato_il timestamptz not null default now(),
  contenuto text not null check (char_length(contenuto) between 1 and 1500000),
  primary key (gruppo_id, utente_id)
);
create table public.archivio (
  gruppo_id uuid primary key references public.gruppi(id) on delete cascade,
  versione bigint not null default 1 check (versione > 0),
  pubblicato_da uuid not null default auth.uid(),
  pubblicato_il timestamptz not null default now(),
  contenuto text not null check (char_length(contenuto) between 1 and 1500000)
);

alter table public.gruppi enable row level security;
alter table public.membri enable row level security;
alter table public.pacchetti enable row level security;
alter table public.archivio enable row level security;

-- Appartenenza, senza ricorsione nelle regole: funzione riservata, non raggiungibile dall'API.
create function privato.sono_membro(g uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.membri m where m.gruppo_id = g and m.utente_id = (select auth.uid()));
$$;
revoke all on function privato.sono_membro(uuid) from public, anon;
grant usage on schema privato to authenticated;
grant execute on function privato.sono_membro(uuid) to authenticated;

-- L'ora e l'autore li mette sempre il servizio, non il telefono.
create function privato.timbra_pacchetto() returns trigger language plpgsql set search_path = '' as $$
begin new.aggiornato_il := now(); new.utente_id := (select auth.uid()); return new; end $$;
create trigger timbra before insert or update on public.pacchetti for each row execute function privato.timbra_pacchetto();
create function privato.timbra_archivio() returns trigger language plpgsql set search_path = '' as $$
begin new.pubblicato_il := now(); new.pubblicato_da := (select auth.uid()); return new; end $$;
create trigger timbra before insert or update on public.archivio for each row execute function privato.timbra_archivio();

-- Regole di accesso: solo utenti autenticati e solo dentro il proprio gruppo. Nessuna cancellazione via API.
revoke all on public.gruppi, public.membri, public.pacchetti, public.archivio from anon, authenticated;
grant select on public.membri to authenticated;
grant select, insert, update on public.pacchetti to authenticated;
grant select, insert, update on public.archivio to authenticated;

create policy membri_leggi on public.membri for select to authenticated
  using (privato.sono_membro(gruppo_id));
create policy pacchetti_leggi on public.pacchetti for select to authenticated
  using (privato.sono_membro(gruppo_id));
create policy pacchetti_scrivi on public.pacchetti for insert to authenticated
  with check (utente_id = (select auth.uid()) and privato.sono_membro(gruppo_id));
create policy pacchetti_aggiorna on public.pacchetti for update to authenticated
  using (utente_id = (select auth.uid()) and privato.sono_membro(gruppo_id))
  with check (utente_id = (select auth.uid()) and privato.sono_membro(gruppo_id));
create policy archivio_leggi on public.archivio for select to authenticated
  using (privato.sono_membro(gruppo_id));
create policy archivio_scrivi on public.archivio for insert to authenticated
  with check (privato.sono_membro(gruppo_id));
create policy archivio_aggiorna on public.archivio for update to authenticated
  using (privato.sono_membro(gruppo_id)) with check (privato.sono_membro(gruppo_id));

-- Creazione del gruppo e ingresso con invito: uniche porte, con limiti contro gli abusi.
create function public.crea_gruppo(p_gruppo uuid, p_ingresso_hash text) returns void
language plpgsql security definer set search_path = '' as $$
declare io uuid := (select auth.uid());
begin
  if io is null then raise exception 'accesso richiesto'; end if;
  if (select count(*) from public.gruppi) >= 20 then raise exception 'limite gruppi raggiunto'; end if;
  if (select count(*) from public.gruppi g where g.creato_da = io) >= 2 then raise exception 'limite gruppi per dispositivo raggiunto'; end if;
  insert into public.gruppi (id, ingresso_hash, creato_da) values (p_gruppo, p_ingresso_hash, io);
  insert into public.membri (gruppo_id, utente_id) values (p_gruppo, io);
end $$;

create function public.entra_nel_gruppo(p_gruppo uuid, p_ingresso text) returns void
language plpgsql security definer set search_path = '' as $$
declare io uuid := (select auth.uid()); atteso text;
begin
  if io is null then raise exception 'accesso richiesto'; end if;
  select g.ingresso_hash into atteso from public.gruppi g where g.id = p_gruppo;
  if atteso is null or atteso <> encode(sha256(convert_to(p_ingresso, 'UTF8')), 'hex') then raise exception 'invito non valido'; end if;
  if exists (select 1 from public.membri m where m.gruppo_id = p_gruppo and m.utente_id = io) then return; end if;
  if (select count(*) from public.membri m where m.gruppo_id = p_gruppo) >= 8 then raise exception 'gruppo completo'; end if;
  insert into public.membri (gruppo_id, utente_id) values (p_gruppo, io);
end $$;

revoke all on function public.crea_gruppo(uuid, text) from public, anon;
revoke all on function public.entra_nel_gruppo(uuid, text) from public, anon;
grant execute on function public.crea_gruppo(uuid, text) to authenticated;
grant execute on function public.entra_nel_gruppo(uuid, text) to authenticated;
