-- 02_test_intrusion.sql — Test d'intrusion à 2 comptes (étape 14.4)
--
-- But : prouver que le joueur B ne peut ni lire, ni modifier, ni voler, ni supprimer
-- la sauvegarde du joueur A, et qu'un visiteur non connecté (anon) ne voit rien.
--
-- Comment : le SQL Editor tourne avec le rôle "postgres" (le patron). Le script "se déguise"
-- tour à tour en A, en B puis en visiteur anonyme, exactement comme le fait Supabase quand
-- le jeu appelle la base : même rôle (authenticated / anon), même identité (le "sub" du jeton).
--
-- Il prend automatiquement les 2 premiers comptes créés (Authentication → Users) :
-- A = le plus ancien (toi), B = le suivant. Aucune donnée à recopier dans ce fichier.
-- La ligne de test est effacée à la fin : la base reste propre.
-- Ce fichier ne contient aucun secret : il peut aller sur GitHub.

drop table if exists pg_temp.resultats;
create temp table resultats (n int, test text, attendu text, obtenu text);

do $$
declare
  a uuid;      -- identifiant du joueur A
  b uuid;      -- identifiant du joueur B
  nb int;      -- nombre de lignes vues ou touchées
  msg text;    -- résultat d'un essai
begin
  select id into a from auth.users order by created_at limit 1;
  select id into b from auth.users order by created_at offset 1 limit 1;
  if b is null then
    raise exception 'Il faut 2 comptes dans Authentication → Users (invite une 2e adresse).';
  end if;
  if exists (select 1 from public.saves where user_id = a and data->>'test' is distinct from 'intrusion') then
    raise exception 'A a déjà une vraie sauvegarde en ligne : test annulé pour ne pas y toucher.';
  end if;
  delete from public.saves where data->>'test' = 'intrusion';   -- reste d'un ancien essai

  ---------------------------------------------------------------- 1. Le joueur A
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  set role authenticated;
  begin
    insert into public.saves (data) values ('{"test": "intrusion", "partie": "celle de A"}');
    msg := 'accepté';
  exception when others then msg := 'refusé (' || sqlerrm || ')';
  end;
  select count(*) into nb from public.saves;
  reset role;
  insert into resultats values (1, 'A crée sa sauvegarde', 'accepté', msg);
  insert into resultats values (2, 'A voit sa sauvegarde', '1 ligne', nb || ' ligne');

  ---------------------------------------------------------------- 2. Le joueur B attaque
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  set role authenticated;

  select count(*) into nb from public.saves;
  msg := nb || ' ligne';
  reset role;
  insert into resultats values (3, 'B lit toutes les sauvegardes', '0 ligne', msg);

  set role authenticated;
  begin
    update public.saves set data = '{"test": "intrusion", "pirate": true}', version = version + 1
      where user_id = a;
    get diagnostics nb = row_count;
    msg := nb || ' ligne';
  exception when others then msg := 'refusé (' || sqlerrm || ')';
  end;
  reset role;
  insert into resultats values (4, 'B modifie la partie de A', '0 ligne', msg);

  set role authenticated;
  begin
    insert into public.saves (user_id, data) values (a, '{"test": "intrusion", "pirate": true}');
    msg := 'accepté';
  exception when others then msg := 'refusé (' || sqlerrm || ')';
  end;
  reset role;
  insert into resultats values (5, 'B écrit une ligne au nom de A', 'refusé', msg);

  set role authenticated;
  begin
    delete from public.saves where user_id = a;
    get diagnostics nb = row_count;
    msg := 'accepté (' || nb || ' ligne)';
  exception when others then msg := 'refusé (' || sqlerrm || ')';
  end;
  reset role;
  insert into resultats values (6, 'B supprime la partie de A', 'refusé', msg);

  ---------------------------------------------------------------- 3. Le numéro de version (conflits)
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  set role authenticated;
  begin
    update public.saves set data = '{"test": "intrusion", "partie": "v1 modifiée"}' where user_id = a;
    msg := 'accepté';
  exception when others then msg := 'refusé (' || sqlerrm || ')';
  end;
  reset role;
  insert into resultats values (7, 'A sauve sans augmenter la version', 'refusé', msg);

  set role authenticated;
  begin
    update public.saves set data = '{"test": "intrusion", "partie": "v2"}', version = version + 1
      where user_id = a;
    get diagnostics nb = row_count;
    msg := 'accepté (' || nb || ' ligne)';
  exception when others then msg := 'refusé (' || sqlerrm || ')';
  end;
  reset role;
  insert into resultats values (8, 'A sauve avec version + 1', 'accepté', msg);

  ---------------------------------------------------------------- 4. Un visiteur non connecté
  perform set_config('request.jwt.claims', '', true);
  set role anon;
  begin
    select count(*) into nb from public.saves;
    msg := 'accepté (' || nb || ' ligne)';
  exception when others then msg := 'refusé (' || sqlerrm || ')';
  end;
  reset role;
  insert into resultats values (9, 'Visiteur anonyme lit la table', 'refusé', msg);

  ---------------------------------------------------------------- Ménage
  delete from public.saves where data->>'test' = 'intrusion';
end $$;

select n, test, attendu, obtenu,
       case when obtenu like attendu || '%' then '✅' else '❌ PROBLÈME' end as verdict
from resultats
order by n;
