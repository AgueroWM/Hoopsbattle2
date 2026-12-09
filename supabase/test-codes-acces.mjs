// Rejoue supabase/compte-statisticien.sql sur une copie locale (PGlite) : tables auth reproduites
// avec les colonnes de Supabase, chiffrement bcrypt de pgcrypto dans le schéma « extensions ».
// Vérifie : refus du code d'exemple, création du compte + identité + rôle, code vérifiable,
// changement de code (l'ancien ne marche plus), relance sans doublon.
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const sql = readFileSync(new URL('./compte-statisticien.sql', import.meta.url), 'utf8');
const db = new PGlite({ extensions: { pgcrypto } });
await db.exec(`
  create schema auth; create schema extensions;
  create extension pgcrypto schema extensions;
  create table auth.users (
    instance_id uuid, id uuid primary key, aud varchar(255), role varchar(255), email varchar(255),
    encrypted_password varchar(255), email_confirmed_at timestamptz, raw_app_meta_data jsonb, raw_user_meta_data jsonb,
    created_at timestamptz, updated_at timestamptz,
    confirmation_token varchar(255), recovery_token varchar(255), email_change_token_new varchar(255), email_change varchar(255),
    phone_change text default '', phone_change_token varchar(255) default '', email_change_token_current varchar(255) default '', reauthentication_token varchar(255) default ''
  );
  create table auth.identities (
    id uuid primary key default gen_random_uuid(), provider_id text not null, user_id uuid not null references auth.users(id),
    identity_data jsonb not null, provider text not null, last_sign_in_at timestamptz, created_at timestamptz, updated_at timestamptz,
    unique (provider_id, provider)
  );
  create table public.staff (
    user_id uuid primary key references auth.users(id) on delete cascade,
    role text not null default 'scorer' check (role in ('admin', 'stats', 'scorer', 'moderator')),
    display_name text, created_at timestamptz not null default now()
  );
`);

const run = (code, direction = '') =>
  db.exec(sql.replace("'code', 'CHANGE-MOI')", `'code', '${code}')`).replace("'nom', 'Direction',    'code', '')", `'nom', 'Direction',    'code', '${direction}')`));
const ok = async (email, code) =>
  (await db.query(`select encrypted_password = extensions.crypt($2, encrypted_password) as ok from auth.users where email = $1`, [email, code])).rows[0]?.ok === true;

// 1. le fichier tel quel refuse de tourner
await assert.rejects(db.exec(sql), /Remplace CHANGE-MOI/);
await assert.rejects(run('court'), /au moins 8/);
console.log('✓ refuse le code d’exemple et les codes trop courts');

// 2. création
await run('Hoops2026stat');
const u = (await db.query(`select u.id, u.email_confirmed_at, u.encrypted_password, s.role from auth.users u join public.staff s on s.user_id = u.id where u.email = 'statisticien@hoopscg.com'`)).rows;
assert.equal(u.length, 1);
assert.equal(u[0].role, 'stats');
assert.ok(u[0].email_confirmed_at, 'compte confirmé');
assert.ok(!u[0].encrypted_password.includes('Hoops2026stat') && u[0].encrypted_password.startsWith('$2'), 'empreinte bcrypt, pas de code en clair');
assert.equal((await db.query(`select count(*)::int n from auth.identities where user_id = $1 and provider = 'email'`, [u[0].id])).rows[0].n, 1);
assert.ok(await ok('statisticien@hoopscg.com', 'Hoops2026stat'));
assert.equal((await db.query(`select count(*)::int n from auth.users where email = 'direction@hoopscg.com'`)).rows[0].n, 0, 'ligne Direction vide ignorée');
console.log('✓ crée le compte statisticien (identité, rôle stats, code chiffré)');

// 3. changement de code + Direction, sans doublon
await run('NouveauCode42', 'Direction2026');
assert.equal((await db.query(`select count(*)::int n from auth.users`)).rows[0].n, 2);
assert.equal((await db.query(`select count(*)::int n from auth.identities`)).rows[0].n, 2);
assert.ok(await ok('statisticien@hoopscg.com', 'NouveauCode42'));
assert.ok(!(await ok('statisticien@hoopscg.com', 'Hoops2026stat')), 'l’ancien code ne marche plus');
assert.equal((await db.query(`select s.role from public.staff s join auth.users u on u.id = s.user_id where u.email = 'direction@hoopscg.com'`)).rows[0].role, 'admin');
console.log('✓ change le code (l’ancien ne marche plus) et ajoute la Direction sans doublon');

const check = await db.query(sql.slice(sql.indexOf('select u.email, s.role'), sql.indexOf("'direction@hoopscg.com');", sql.indexOf('select u.email, s.role')) + 25));
assert.equal(check.rows.length, 2);
console.log('✓ la requête de vérification affiche les deux comptes');
console.log('\nTout est vert.');
