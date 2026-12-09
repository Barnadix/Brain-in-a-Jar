-- =====================================================================
-- Brain in a Jar — base Supabase, étape 14.1 : la table des sauvegardes
-- À lancer UNE fois dans Supabase : SQL Editor → New query → coller → Run.
--
-- Ce fichier est public (dépôt GitHub) et c'est normal : il décrit la forme de la base
-- et ses règles, il ne contient AUCUN secret. La sécurité ne repose pas sur le fait de
-- cacher ce script, mais sur les droits et les règles qu'il installe.
-- =====================================================================


-- ---------------------------------------------------------------------
-- 1) La table : UNE ligne par joueur, remplacée à chaque sauvegarde
-- ---------------------------------------------------------------------
create table public.saves (
  -- Le joueur propriétaire = son identifiant de compte Supabase.
  -- "primary key" : impossible d'avoir 2 lignes pour le même joueur.
  -- "on delete cascade" : si le compte est supprimé, sa partie l'est aussi (RGPD).
  user_id    uuid primary key default auth.uid()
             references auth.users (id) on delete cascade,

  -- La sauvegarde du jeu, telle que save.js la fabrique (format JSON)
  data       jsonb not null,

  -- Numéro de version : +1 à chaque sauvegarde (anti-conflit entre appareils, voir 3)
  version    integer not null default 1,

  -- Date de la dernière sauvegarde, donnée par l'horloge DU SERVEUR (voir 3)
  updated_at timestamptz not null default now(),

  -- Taille maximale d'une sauvegarde : 100 000 octets (une partie pèse quelques Ko).
  -- Empêche un compte malveillant de remplir la base.
  constraint saves_data_size check (octet_length(data::text) <= 100000)
);


-- ---------------------------------------------------------------------
-- 2) Les deux verrous
-- ---------------------------------------------------------------------

-- Verrou n° 1 : QUI a le droit de toucher à la table.
--   anon          = visiteur non connecté      → RIEN
--   authenticated = joueur connecté            → lire, créer, modifier
--   (pas de "delete" pour l'instant : on l'ajoutera à l'étape 14.7, avec
--    "Supprimer mon compte". Moindre privilège : on n'ouvre que ce qui sert.)
revoke all on table public.saves from anon, authenticated;
grant select, insert, update on table public.saves to authenticated;

-- Verrou n° 2 : QUELLES LIGNES (Row Level Security).
-- Déjà activée automatiquement (option choisie à la création), on la force quand même :
-- un script de sécurité ne doit pas dépendre d'un réglage qu'on pourrait oublier.
alter table public.saves enable row level security;

-- Règles : chacun ne voit, ne crée et ne modifie QUE sa propre ligne.
-- auth.uid() = l'identifiant du joueur connecté qui fait la demande (vérifié par Supabase,
-- impossible à falsifier depuis le navigateur).
create policy "Lire sa propre partie"
  on public.saves for select
  to authenticated
  using ((select auth.uid()) = user_id);

create policy "Créer sa propre partie"
  on public.saves for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

create policy "Modifier sa propre partie"
  on public.saves for update
  to authenticated
  using ((select auth.uid()) = user_id)        -- on ne peut viser que sa ligne…
  with check ((select auth.uid()) = user_id);  -- …et elle doit rester à soi après modification


-- ---------------------------------------------------------------------
-- 3) Le gardien des versions (anti-conflit), DANS la base
-- ---------------------------------------------------------------------
-- Un "trigger" = une fonction que la base exécute toute seule avant chaque écriture.
-- Création : version = 1 et date du serveur, quoi que le jeu ait envoyé.
-- Modification : acceptée SEULEMENT si elle part de la dernière version (version + 1).
--   Un appareil qui a raté une sauvegarde faite ailleurs est donc REFUSÉ au lieu
--   d'écraser en silence : il devra d'abord récupérer la version en ligne.
-- "set search_path = ''" : protection classique des fonctions (exigée par le Security Advisor).

create function public.saves_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.version := 1;
  else
    if new.version <> old.version + 1 then
      raise exception 'Conflit de version : attendu %, reçu %', old.version + 1, new.version
        using errcode = '40001';
    end if;
    new.user_id := old.user_id;   -- le propriétaire ne change jamais
  end if;
  new.updated_at := now();        -- l'heure vient toujours du serveur
  return new;
end;
$$;

create trigger saves_guard
  before insert or update on public.saves
  for each row execute function public.saves_guard();
