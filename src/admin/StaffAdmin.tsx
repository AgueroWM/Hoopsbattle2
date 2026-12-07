import { useEffect, useState } from 'react';
import { Trash2, UserPlus } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { live } from '../lib/essai';
import { Card, Head, inputCls, useToast } from './ui';

/* ------------------------------------------------------------------
   Accès (Direction uniquement) : qui a un compte, avec quel rôle.
   Une liste, un formulaire. Les droits sont vérifiés par la base elle-même.
------------------------------------------------------------------- */

type Role = 'admin' | 'stats' | 'scorer' | 'moderator';
type Member = { user_id: string; email: string; role: Role; display_name: string | null };

const ROLES: { id: Role; label: string; can: string }[] = [
  { id: 'stats', label: 'Statisticien', can: 'Console de match, équipes, joueurs, calendrier, slam dunk.' },
  { id: 'scorer', label: 'Table de marque', can: 'La console de match seulement : score, fautes, stats.' },
  { id: 'admin', label: 'Direction', can: 'Tout, y compris cette page.' },
  { id: 'moderator', label: 'Modération', can: 'Console de match et validation des envois du public.' },
];
const label = (r: Role) => ROLES.find((x) => x.id === r)?.label ?? r;

/** Erreurs SQL de staff_upsert → phrases claires */
const why = (m: string) =>
  /introuvable/i.test(m)
    ? 'Aucun compte avec cet email. Crée-le d’abord dans Supabase : Authentication → Users → Add user.'
    : /dernier_admin/.test(m)
      ? 'Tu es la dernière personne Direction : nomme quelqu’un d’autre avant de changer ton rôle.'
      : /reserve_aux_admins/.test(m)
        ? 'Réservé à la Direction.'
        : /staff_(list|upsert)/.test(m)
          ? 'La base n’est pas encore installée (01_schema.sql).'
          : m;

export default function StaffAdmin() {
  const toast = useToast();
  const real = live();
  const [list, setList] = useState<Member[] | null>(real ? null : []);
  const [err, setErr] = useState<string | null>(null);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<Role>('stats');

  const load = async () => {
    if (!real) return;
    const { data, error } = await supabase!.rpc('staff_list');
    if (error) return setErr(why(error.message));
    setList(data as Member[]);
  };
  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const save = async (mail: string, r: Role) => {
    if (!real) return toast.show('Mode essai : rien n’est envoyé à la base.', false);
    const { error } = await supabase!.rpc('staff_upsert', { p_email: mail.trim().toLowerCase(), p_role: r });
    if (error) return toast.show(why(error.message), false);
    toast.show('C’est fait');
    void load();
    return true;
  };

  return (
    <div className="max-w-3xl">
      {toast.node}
      <Head eyebrow="Direction" title="Accès">
        Chaque personne a son propre compte. Tu choisis son rôle, la base fait respecter le reste.
      </Head>

      <Card className="space-y-4">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (await save(email, role)) setEmail('');
          }}
          className="space-y-3"
        >
          <div className="font-display text-2xl">Ajouter quelqu’un</div>
          <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="email@exemple.com" aria-label="Email du compte" className={inputCls} />
          <div className="flex flex-wrap gap-1.5">
            {ROLES.slice(0, 3).map((r) => (
              <button type="button" key={r.id} onClick={() => setRole(r.id)} className={`rounded-full px-3.5 py-1.5 font-cond text-sm font-bold uppercase tracking-wider ring-1 ${role === r.id ? 'bg-amber text-ink ring-amber' : 'bg-white/[0.04] ring-white/10 hover:bg-white/[0.08]'}`}>
                {r.label}
              </button>
            ))}
          </div>
          <p className="text-xs text-chalk/55">{ROLES.find((r) => r.id === role)?.can}</p>
          <button className="btn btn-primary w-full">
            <UserPlus size={16} /> Donner l’accès
          </button>
          <p className="text-xs text-chalk/40">Le compte doit exister : Supabase → Authentication → Users → Add user (email + mot de passe).</p>
        </form>
      </Card>

      <div className="mt-6 font-cond text-xs font-bold uppercase tracking-[0.2em] text-chalk/45">Ont accès</div>
      <Card className="mt-2 !p-0">
        {!real && <div className="p-5 text-sm text-chalk/55">Mode essai : la liste des comptes n’est lue qu’avec la vraie base.</div>}
        {err && <div className="p-5 text-sm text-amber">{err}</div>}
        {real && !list && !err && <div className="p-5 text-sm text-chalk/50">Chargement…</div>}
        {real && list?.length === 0 && <div className="p-5 text-sm text-chalk/50">Personne pour l’instant.</div>}
        <ul className="divide-y divide-white/5">
          {list?.map((m) => (
            <li key={m.user_id} className="flex items-center gap-3 px-5 py-3">
              <div className="min-w-0 flex-1">
                <div className="truncate font-cond font-bold">{m.display_name || m.email}</div>
                {m.display_name && <div className="truncate text-xs text-chalk/45">{m.email}</div>}
              </div>
              <select value={m.role} onChange={(e) => void save(m.email, e.target.value as Role)} aria-label={`Rôle de ${m.email}`} className={`${inputCls} !w-40`}>
                {ROLES.map((r) => (
                  <option key={r.id} value={r.id} className="bg-ink">
                    {label(r.id)}
                  </option>
                ))}
              </select>
              <button
                onClick={async () => {
                  if (!confirm(`Retirer l’accès de ${m.email} ?`)) return;
                  const { error } = await supabase!.from('staff').delete().eq('user_id', m.user_id);
                  if (error) toast.show(error.message, false);
                  else {
                    toast.show('Accès retiré');
                    void load();
                  }
                }}
                className="rounded-full p-2 text-chalk/30 hover:bg-crimson/15 hover:text-crimson-hot"
                aria-label={`Retirer l’accès de ${m.email}`}
              >
                <Trash2 size={16} />
              </button>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
