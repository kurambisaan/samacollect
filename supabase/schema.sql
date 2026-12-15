-- =====================================================================
-- SamaCollect : schéma de la base Supabase (tables, sécurité RLS, fonctions)
-- Fichier : supabase/schema.sql
--
-- Reconstitué à partir du code de l'application (app.js, extras.js,
-- import.js, demo.js). À exécuter dans Supabase : SQL Editor → New query.
--
-- ⚠️ Sur un projet qui fonctionne déjà, NE PAS exécuter tel quel sans
-- avoir comparé avec la base existante (Table Editor / Database → Policies).
-- Le script est écrit pour être relancé sans erreur (« if not exists »,
-- « drop policy if exists »), mais il remplace les règles RLS du même nom.
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- 1. Table des formulaires (questionnaires)
-- ---------------------------------------------------------------------
create table if not exists public.forms (
  id           uuid primary key default gen_random_uuid(),
  owner        uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title        text not null default '',
  description  text not null default '',
  questions    jsonb not null default '[]'::jsonb,   -- liste des questions
  settings     jsonb not null default '{}'::jsonb,   -- ex. { "askEnumerator": true }
  status       text not null default 'draft'
               check (status in ('draft', 'published', 'closed')),
  open_data    boolean not null default false,       -- publié en données ouvertes (CC BY 4.0)
  author_name  text not null default '',
  institution  text not null default '',
  discipline   text not null default '',
  region       text not null default '',
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create index if not exists forms_owner_idx on public.forms (owner, updated_at desc);

-- Mise à jour automatique de updated_at
create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists forms_touch on public.forms;
create trigger forms_touch before update on public.forms
for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------
-- 2. Table des réponses
--    L'identifiant est créé sur le téléphone (collecte hors ligne) :
--    un renvoi en double est refusé par la clé primaire (code 23505).
-- ---------------------------------------------------------------------
create table if not exists public.submissions (
  id                 uuid primary key,
  form_id            uuid not null references public.forms (id) on delete cascade,
  answers            jsonb not null default '{}'::jsonb,
  enumerator         text not null default '',        -- nom de l'enquêteur (facultatif)
  client_created_at  timestamptz,                      -- heure de saisie sur l'appareil
  created_at         timestamptz not null default now()
);

create index if not exists submissions_form_idx on public.submissions (form_id, created_at, id);

-- ---------------------------------------------------------------------
-- 3. Administrateurs de la plateforme
-- ---------------------------------------------------------------------
create table if not exists public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade
);
-- Pour se déclarer administratrice (remplacer l'adresse) :
-- insert into public.admins (user_id)
--   select id from auth.users where email = 'kurambisaan@gmail.com';

-- ---------------------------------------------------------------------
-- 4. Sécurité : Row Level Security (RLS)
-- ---------------------------------------------------------------------
alter table public.forms       enable row level security;
alter table public.submissions enable row level security;
alter table public.admins      enable row level security;   -- aucune règle : invisible depuis l'application

-- FORMS ---------------------------------------------------------------
-- Lecture : sa propre fiche, ou tout formulaire qui n'est plus un brouillon
-- (les répondants doivent pouvoir ouvrir le lien sans compte).
drop policy if exists forms_select on public.forms;
create policy forms_select on public.forms for select
  to anon, authenticated
  using (owner = auth.uid() or status <> 'draft');

drop policy if exists forms_insert on public.forms;
create policy forms_insert on public.forms for insert
  to authenticated
  with check (owner = auth.uid());

drop policy if exists forms_update on public.forms;
create policy forms_update on public.forms for update
  to authenticated
  using (owner = auth.uid())
  with check (owner = auth.uid());

drop policy if exists forms_delete on public.forms;
create policy forms_delete on public.forms for delete
  to authenticated
  using (owner = auth.uid());

-- SUBMISSIONS ---------------------------------------------------------
-- Tout le monde peut répondre, mais seulement à un formulaire « published ».
drop policy if exists submissions_insert on public.submissions;
create policy submissions_insert on public.submissions for insert
  to anon, authenticated
  with check (exists (
    select 1 from public.forms f
    where f.id = form_id and f.status = 'published'));

-- Seule la propriétaire du formulaire lit et supprime les réponses.
drop policy if exists submissions_select on public.submissions;
create policy submissions_select on public.submissions for select
  to authenticated
  using (exists (
    select 1 from public.forms f
    where f.id = form_id and f.owner = auth.uid()));

drop policy if exists submissions_delete on public.submissions;
create policy submissions_delete on public.submissions for delete
  to authenticated
  using (exists (
    select 1 from public.forms f
    where f.id = form_id and f.owner = auth.uid()));

-- Pas de règle UPDATE : une réponse envoyée ne peut pas être modifiée.

-- ---------------------------------------------------------------------
-- 5. Stockage des photos (bucket privé « photos »)
--    Chemin d'un fichier : <form_id>/<submission_id>/<question_id>.jpg
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('photos', 'photos', false)
on conflict (id) do nothing;

drop policy if exists photos_insert on storage.objects;
create policy photos_insert on storage.objects for insert
  to anon, authenticated
  with check (
    bucket_id = 'photos'
    and exists (
      select 1 from public.forms f
      where f.id::text = (storage.foldername(name))[1]
        and f.status = 'published'));

drop policy if exists photos_select on storage.objects;
create policy photos_select on storage.objects for select
  to authenticated
  using (
    bucket_id = 'photos'
    and exists (
      select 1 from public.forms f
      where f.id::text = (storage.foldername(name))[1]
        and f.owner = auth.uid()));

drop policy if exists photos_delete on storage.objects;
create policy photos_delete on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'photos'
    and exists (
      select 1 from public.forms f
      where f.id::text = (storage.foldername(name))[1]
        and f.owner = auth.uid()));

-- ---------------------------------------------------------------------
-- 6. Fonctions appelées par l'application
-- ---------------------------------------------------------------------

-- Retire d'une liste de questions celles marquées « personal »
create or replace function public.public_questions(q jsonb)
returns jsonb language sql immutable as $$
  select coalesce(jsonb_agg(e), '[]'::jsonb)
  from jsonb_array_elements(coalesce(q, '[]'::jsonb)) e
  where coalesce((e ->> 'personal')::boolean, false) = false
$$;

-- Catalogue des jeux de données ouverts (sans les questions personnelles)
create or replace function public.open_catalog()
returns table (
  id uuid, title text, description text, questions jsonb,
  author_name text, institution text, discipline text, region text,
  status text, open_data boolean, created_at timestamptz, updated_at timestamptz,
  n bigint)
language sql stable security definer set search_path = public as $$
  select f.id, f.title, f.description, public_questions(f.questions),
         f.author_name, f.institution, f.discipline, f.region,
         f.status, f.open_data, f.created_at, f.updated_at,
         (select count(*) from submissions s where s.form_id = f.id)
  from forms f
  where f.open_data
  order by f.updated_at desc
$$;

-- Réponses d'un jeu de données ouvert, sans les réponses aux questions personnelles
create or replace function public.open_dataset(fid uuid)
returns table (id uuid, created_at timestamptz, answers jsonb)
language sql stable security definer set search_path = public as $$
  with f as (
    select questions from forms where id = fid and open_data
  ),
  hidden as (
    select e ->> 'id' as qid
    from f, jsonb_array_elements(f.questions) e
    where coalesce((e ->> 'personal')::boolean, false)
  )
  select s.id, s.created_at,
         coalesce((select jsonb_object_agg(k, v)
                   from jsonb_each(s.answers) as a(k, v)
                   where k not in (select qid from hidden)
                     and k <> '_meta'), '{}'::jsonb)
  from submissions s
  where s.form_id = fid and exists (select 1 from f)
  order by s.created_at
$$;

-- L'utilisatrice connectée est-elle administratrice ?
create or replace function public.is_admin()
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from admins where user_id = auth.uid())
$$;

-- Statistiques globales pour le tableau de bord administrateur
-- (aucune réponse individuelle). Renvoie null si l'appelant n'est pas admin.
create or replace function public.admin_stats()
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  r jsonb;
begin
  if not public.is_admin() then
    return null;
  end if;

  select jsonb_build_object(
    'users',           (select count(*) from auth.users),
    'users_30d',       (select count(*) from auth.users where created_at > now() - interval '30 days'),
    'researchers',     (select count(distinct owner) from forms),
    'forms',           (select count(*) from forms),
    'published',       (select count(*) from forms where status = 'published'),
    'submissions',     (select count(*) from submissions),
    'submissions_30d', (select count(*) from submissions where created_at > now() - interval '30 days'),
    'open_data',       (select count(*) from forms where open_data),
    'subs_by_month',   coalesce((select jsonb_agg(jsonb_build_object('k', k, 'n', n) order by k)
                         from (select to_char(created_at, 'YYYY-MM') k, count(*) n
                               from submissions group by 1) t), '[]'::jsonb),
    'users_by_month',  coalesce((select jsonb_agg(jsonb_build_object('k', k, 'n', n) order by k)
                         from (select to_char(created_at, 'YYYY-MM') k, count(*) n
                               from auth.users group by 1) t), '[]'::jsonb),
    'regions',         coalesce((select jsonb_agg(jsonb_build_object('k', k, 'n', n) order by n desc)
                         from (select nullif(trim(region), '') k, count(*) n
                               from forms where trim(region) <> '' group by 1) t), '[]'::jsonb),
    'disciplines',     coalesce((select jsonb_agg(jsonb_build_object('k', k, 'n', n) order by n desc)
                         from (select nullif(trim(discipline), '') k, count(*) n
                               from forms where trim(discipline) <> '' group by 1) t), '[]'::jsonb)
  ) into r;

  return r;
end $$;

-- Droits d'exécution
revoke all on function public.open_catalog()      from public;
revoke all on function public.open_dataset(uuid)  from public;
revoke all on function public.is_admin()          from public;
revoke all on function public.admin_stats()       from public;
grant execute on function public.open_catalog()     to anon, authenticated;
grant execute on function public.open_dataset(uuid) to anon, authenticated;
grant execute on function public.is_admin()         to authenticated;
grant execute on function public.admin_stats()      to authenticated;

-- Droits sur les tables (la RLS filtre ensuite ligne par ligne)
grant select                         on public.forms       to anon;
grant select, insert, update, delete on public.forms       to authenticated;
grant insert                         on public.submissions to anon;
grant select, insert, delete         on public.submissions to authenticated;
