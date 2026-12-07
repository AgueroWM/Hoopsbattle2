import {PGlite} from '@electric-sql/pglite';
import {readFileSync,readdirSync} from 'node:fs';
import assert from 'node:assert/strict';
const db=new PGlite(); const path='supabase/nouveau-projet/';
await db.exec("create role anon;create role authenticated;create schema auth;create table auth.users(id uuid primary key,email text);create function auth.uid() returns uuid language sql as $$select null::uuid$$;create publication supabase_realtime;");
for (const name of readdirSync(path).filter(x=>/^\d\d_/.test(x)&&!x.startsWith('03_')).sort()) {
 await db.exec(readFileSync(path+name,'utf8'));
 if(name.startsWith('11_')) await db.exec(readFileSync(path+name,'utf8'));
}
const rows=async q=>(await db.query(q)).rows;
const [counts]=await rows("select (select count(*)::int from players where edition2_code is not null) p,(select count(*)::int from matches where edition_id=2) m,(select count(*)::int from edition_teams where edition_id=2) t,(select count(*)::int from matches where edition_id=2 and next_match_id is not null) liens");
assert.deepEqual(counts,{p:150,m:15,t:16,liens:14});
const [g]=await rows("select * from matches where edition2_code='M01'");
await db.exec("create or replace function public.is_staff() returns boolean language sql as $$select true$$");
await db.exec(`update matches set status='live' where id=${g.id};select record_play(${g.id},${g.team_a_id},null,'foul',1);update matches set quarter=2 where id=${g.id}`);
assert.equal((await rows(`select team_a_fouls from matches where id=${g.id}`))[0].team_a_fouls,0);
await db.exec(`select record_play(${g.id},${g.team_a_id},null,'foul',2);update matches set quarter=3 where id=${g.id};select record_play(${g.id},${g.team_a_id},null,'foul',3)`);
assert.equal((await rows(`select team_a_fouls from matches where id=${g.id}`))[0].team_a_fouls,2);
await assert.rejects(db.exec(`select finish_match(${g.id})`),/egalite/);
await db.exec(`select record_play(${g.id},${g.team_a_id},null,'fg2',3); select finish_match(${g.id})`);
assert.equal((await rows("select team_a_id from matches where edition2_code='M03'"))[0].team_a_id,g.team_a_id);
await assert.rejects(db.exec("update matches set status='live' where edition2_code='M16'"),/equipes_non_qualifiees/);
await db.exec(`update matches set team_a_id=${g.team_a_id},team_b_id=${g.team_b_id},status='live' where edition2_code='M16'`);
await assert.rejects(db.exec("select finish_match(id) from matches where edition2_code='M16'"),/egalite/);
console.log(counts,'reprise, qualification, fautes et clôture vérifiées');await db.close();
