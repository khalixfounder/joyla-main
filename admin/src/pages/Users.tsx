import { Ban, Building2, CheckCircle2, Copy, KeyRound, RefreshCw, Trash2, UserPlus, XCircle } from 'lucide-react';
import { useMemo, useState } from 'react';
import { api, dt, useApi } from '../api';
import { Badge, Button, Drawer, Empty, Facts, Field, Glass, Modal, Page, PageHeader, Segmented, Skeleton, useToast } from '../ui';
import { genPassword, type Venue } from './Venues';

interface Application { company: string; venueName: string; kind: string; district: string; address: string; hours?: string; seats?: number; submittedAt: string }
interface User { id: string; name: string; phone: string; role: string; status: string; partnerId?: string; venueIds?: string[]; createdAt: string; lastLoginAt?: string; adminRole?: string; application?: Application; reviewNote?: string }
type Tab = 'requests' | 'partners' | 'draft' | 'admins';
const roleName: Record<string, string> = { owner: 'Super admin', admin: 'Administrator', finance: 'Moliya' };
const kindName: Record<string, string> = { coworking: 'Coworking', office: 'Ofis', library: 'Kutubxona', cafe: 'Kafe', choyxona: 'Choyxona', sport: 'Sport' };
const statusBadge: Record<string, [string, string]> = { active: ['Faol', 'ok'], blocked: ['Bloklangan', 'bad'], pending: ['Ariza', 'warn'], draft: ['Ariza to\'ldirmagan', 'dim'], rejected: ['Rad etilgan', 'bad'] };

export function UsersPage({ isOwner = false }: { isOwner?: boolean }) {
  const [tab, setTab] = useState<Tab>('requests');
  const partners = useApi<User[]>('/auth/admin/users?role=partner', 20000);
  const admins = useApi<User[]>('/auth/admin/users?role=admin');
  const venues = useApi<Venue[]>('/venue/admin/venues');
  const [adding, setAdding] = useState(false);
  const [addingAdmin, setAddingAdmin] = useState(false);
  const [editAdmin, setEditAdmin] = useState<User | null>(null);
  const [approve, setApprove] = useState<User | null>(null);
  const [reject, setReject] = useState<User | null>(null);
  const [manage, setManage] = useState<User | null>(null);
  const [pwFor, setPwFor] = useState<User | null>(null);
  const toast = useToast();

  const all = partners.data ?? [];
  const requests = all.filter((u) => u.status === 'pending').sort((a, b) => +new Date(b.application?.submittedAt ?? 0) - +new Date(a.application?.submittedAt ?? 0));
  const active = all.filter((u) => ['active', 'blocked'].includes(u.status));
  const drafts = all.filter((u) => ['draft', 'rejected'].includes(u.status));
  const vName = useMemo(() => new Map((venues.data ?? []).map((v) => [v.id, v.name])), [venues.data]);
  const reload = () => { partners.reload(); venues.reload(); };

  const setStatus = async (u: User, status: string) => {
    try {
      await api(`/auth/admin/users/${u.id}`, { method: 'PATCH', body: { status } });
      toast(status === 'blocked' ? `${u.name} bloklandi` : `${u.name} faollashtirildi`);
      reload();
    } catch (e) {
      toast((e as Error).message, 'bad');
    }
  };

  return (
    <Page>
      <PageHeader title="Hamkorlar"
        right={tab === 'partners' ? <Button icon={UserPlus} onClick={() => setAdding(true)}>Hamkor qo'shish</Button> : tab === 'admins' && isOwner ? <Button icon={UserPlus} onClick={() => setAddingAdmin(true)}>Admin qo'shish</Button> : null} />
      <div>
        <Segmented<Tab> value={tab} onChange={setTab} items={[
          ['requests', `Arizalar${requests.length ? ` · ${requests.length}` : ''}`],
          ['partners', `Hamkorlar · ${active.length}`],
          ['draft', `Ariza to'ldirmagan · ${drafts.length}`],
          ['admins', 'Administratorlar'],
        ]} />
      </div>

      {!partners.data && <Skeleton h={220} />}

      {partners.data && tab === 'requests' && (
        <Glass pad={0} style={{ overflowX: 'auto' }}>
          <table className="t">
            <thead><tr><th>Joy</th><th>Turi</th><th>Manzil</th><th>Ariza beruvchi</th><th>Yuborilgan</th><th /></tr></thead>
            <tbody>
              {requests.map((u) => (
                <tr key={u.id}>
                  <td><div style={{ fontWeight: 500 }}>{u.application?.venueName}</div><div className="muted" style={{ fontSize: 12.5 }}>{u.application?.company}</div></td>
                  <td>{kindName[u.application?.kind ?? ''] ?? '—'}{u.application?.seats ? <div className="muted" style={{ fontSize: 12.5 }}>{u.application.seats} o'rin</div> : null}</td>
                  <td><div>{u.application?.district}</div><div className="muted" style={{ fontSize: 12.5, maxWidth: 260 }}>{u.application?.address}</div></td>
                  <td><div>{u.name}</div><div className="muted num" style={{ fontSize: 12.5 }}>{u.phone}</div></td>
                  <td className="muted num">{u.application ? dt(u.application.submittedAt) : '—'}</td>
                  <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                    <div style={{ display: 'inline-flex', gap: 8 }}>
                      <Button small kind="ghost" icon={XCircle} onClick={() => setReject(u)}>Rad etish</Button>
                      <Button small icon={CheckCircle2} onClick={() => setApprove(u)}>Tasdiqlash</Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!requests.length && <Empty text="Yangi ariza yo'q. Hamkor ilovasiga istalgan raqam bilan kirib ariza qoldirish mumkin." />}
        </Glass>
      )}

      {partners.data && tab === 'partners' && (
        <Glass pad={0} style={{ overflowX: 'auto' }}>
          <table className="t">
            <thead><tr><th>Hamkor</th><th>Telefon</th><th>Filiallar</th><th>Holat</th><th>Oxirgi kirish</th><th /></tr></thead>
            <tbody>
              {active.map((u) => (
                <tr key={u.id}>
                  <td><div style={{ fontWeight: 500 }}>{u.name}</div>{u.application?.company && <div className="muted" style={{ fontSize: 12.5 }}>{u.application.company}</div>}</td>
                  <td className="muted num">{u.phone}</td>
                  <td style={{ maxWidth: 320 }}>
                    <span style={{ fontSize: 13 }}>{(u.venueIds ?? []).slice(0, 3).map((id) => vName.get(id) ?? id).join(', ') || <span className="muted">Biriktirilmagan</span>}</span>
                    {(u.venueIds?.length ?? 0) > 3 && <span className="muted" style={{ fontSize: 12.5 }}> va yana {(u.venueIds?.length ?? 0) - 3}</span>}
                  </td>
                  <td><Badge tone={statusBadge[u.status]?.[1]} dot>{statusBadge[u.status]?.[0] ?? u.status}</Badge></td>
                  <td className="muted num">{u.lastLoginAt ? dt(u.lastLoginAt) : '—'}</td>
                  <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                    <div style={{ display: 'inline-flex', gap: 8 }}>
                      <Button small kind="ghost" icon={Building2} onClick={() => setManage(u)}>Filiallar</Button>
                      {isOwner && <Button small kind="ghost" icon={KeyRound} onClick={() => setPwFor(u)}>Kirish</Button>}
                      {u.status === 'active'
                        ? <Button small kind="danger" icon={Ban} onClick={() => setStatus(u, 'blocked')}>Bloklash</Button>
                        : <Button small kind="ghost" icon={CheckCircle2} onClick={() => setStatus(u, 'active')}>Faollashtirish</Button>}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!active.length && <Empty text="Hali hamkor yo'q" />}
        </Glass>
      )}

      {partners.data && tab === 'draft' && (
        <Glass pad={0} style={{ overflowX: 'auto' }}>
          <table className="t">
            <thead><tr><th>Telefon</th><th>Holat</th><th>Izoh</th><th>Ro'yxatdan o'tgan</th></tr></thead>
            <tbody>
              {drafts.map((u) => (
                <tr key={u.id}>
                  <td className="num">{u.phone}<div className="muted" style={{ fontSize: 12.5 }}>{u.name}</div></td>
                  <td><Badge tone={statusBadge[u.status]?.[1]} dot>{statusBadge[u.status]?.[0]}</Badge></td>
                  <td className="muted">{u.reviewNote ?? '—'}</td>
                  <td className="muted num">{dt(u.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!drafts.length && <Empty text="Hammasi ariza to'ldirgan" />}
        </Glass>
      )}

      {tab === 'admins' && (
        <Glass pad={0}>
          <table className="t">
            <thead><tr><th>Ism</th><th>Telefon</th><th>Rol</th><th>Holat</th><th>Oxirgi kirish</th>{isOwner && <th />}</tr></thead>
            <tbody>
              {(admins.data ?? []).map((u) => (
                <tr key={u.id}>
                  <td style={{ fontWeight: 500 }}>{u.name}</td>
                  <td className="muted num">{u.phone}</td>
                  <td><Badge tone={u.adminRole === 'owner' ? 'plum' : 'dim'}>{roleName[u.adminRole ?? 'admin'] ?? 'Administrator'}</Badge></td>
                  <td><Badge tone={u.status === 'blocked' ? 'bad' : 'ok'} dot>{u.status === 'blocked' ? 'Bloklangan' : 'Faol'}</Badge></td>
                  <td className="muted num">{u.lastLoginAt ? dt(u.lastLoginAt) : '—'}</td>
                  {isOwner && <td style={{ textAlign: 'right' }}>{u.adminRole !== 'owner' && <div style={{ display: 'inline-flex', gap: 8 }}><Button small kind="ghost" icon={KeyRound} onClick={() => setPwFor(u)}>Kirish</Button><Button small kind="ghost" onClick={() => setEditAdmin(u)}>Boshqarish</Button></div>}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </Glass>
      )}

      <ApproveModal user={approve} onClose={() => setApprove(null)} onDone={() => { setApprove(null); reload(); setTab('partners'); }} />
      <RejectModal user={reject} onClose={() => setReject(null)} onDone={() => { setReject(null); reload(); }} />
      <ManageVenues user={manage} venues={venues.data ?? []} onClose={() => setManage(null)} onDone={() => { setManage(null); reload(); }} />
      <AddAdmin open={addingAdmin} onClose={() => setAddingAdmin(false)} onDone={() => { setAddingAdmin(false); admins.reload(); }} />
      <EditAdmin user={editAdmin} onClose={() => setEditAdmin(null)} onDone={() => { setEditAdmin(null); admins.reload(); }} />
      <AccessModal user={pwFor} onClose={() => setPwFor(null)} onDone={reload} />
      <AddPartner open={adding} venues={venues.data ?? []} onClose={() => setAdding(false)} onDone={() => { setAdding(false); reload(); }} />
    </Page>
  );
}

/** Tasdiqlash: arizadan filial yaratiladi, hamkorga biriktiriladi va mijozlarga ko'rinadi */
function ApproveModal({ user, onClose, onDone }: { user: User | null; onClose: () => void; onDone: () => void }) {
  const a = user?.application;
  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [hours, setHours] = useState('');
  const [price, setPrice] = useState('120000');
  const [busy, setBusy] = useState(false);
  const [seen, setSeen] = useState<string | null>(null);
  const toast = useToast();
  if (user && seen !== user.id) {
    setSeen(user.id);
    setName(a?.venueName ?? '');
    setAddress(a?.address ?? '');
    setHours(a?.hours ?? '09:00–21:00');
  }
  const submit = async () => {
    if (!user || !a) return;
    setBusy(true);
    try {
      const rooms = [{ name: a.kind === 'cafe' ? 'Stol' : 'Hot desk', type: 'hotdesk', capacity: 1, seats: a.seats ?? 10, price: Number(price) }];
      const v = await api<{ id: string }>('/venue/admin/venues', { method: 'POST', body: { name, address, district: a.district, kind: a.kind, hours, partner: a.company, partnerId: user.partnerId, phone: user.phone, rooms } });
      await api(`/venue/admin/venues/${v.id}`, { method: 'PATCH', body: { status: 'active' } });
      await api(`/auth/admin/users/${user.id}`, { method: 'PATCH', body: { status: 'active', venueIds: [...(user.venueIds ?? []), v.id] } });
      toast(`${name} tasdiqlandi. Hamkor kabineti ochildi`);
      setSeen(null);
      onDone();
    } catch (e) {
      toast((e as Error).message, 'bad');
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal open={!!user} onClose={onClose} title="Arizani tasdiqlash" width={560}>
      {a && (
        <>
          <div style={{ marginBottom: 18 }}>
            <Facts rows={[['Kompaniya', a.company], ['Ariza beruvchi', `${user?.name} · ${user?.phone}`], ['Turi', kindName[a.kind] ?? a.kind], ['Tuman', a.district], ['Ish o\'rinlari', a.seats ?? '—']]} />
          </div>
          <Field label="Joy nomi (mijozlar ko'radi)"><input className="input" value={name} onChange={(e) => setName(e.target.value)} /></Field>
          <Field label="Manzil"><input className="input" value={address} onChange={(e) => setAddress(e.target.value)} /></Field>
          <div className="g-2" style={{ gap: 12 }}>
            <Field label="Ish vaqti"><input className="input" value={hours} onChange={(e) => setHours(e.target.value)} /></Field>
            <Field label="Kunlik narx, so'm"><input className="input num" value={price} onChange={(e) => setPrice(e.target.value.replace(/\D/g, ''))} /></Field>
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
            <Button kind="ghost" onClick={onClose}>Bekor</Button>
            <Button icon={CheckCircle2} loading={busy} disabled={name.trim().length < 2 || address.trim().length < 5 || !Number(price)} onClick={submit}>Tasdiqlash va kabinet ochish</Button>
          </div>
        </>
      )}
    </Modal>
  );
}

function RejectModal({ user, onClose, onDone }: { user: User | null; onClose: () => void; onDone: () => void }) {
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const reasons = ['Manzil aniqlanmadi', 'Joy talablarga mos emas', 'Ma\'lumotlar to\'liq emas', 'Telefon orqali bog\'lanib bo\'lmadi'];
  const submit = async () => {
    if (!user) return;
    setBusy(true);
    try {
      await api(`/auth/admin/users/${user.id}`, { method: 'PATCH', body: { status: 'rejected', note } });
      toast('Ariza rad etildi. Hamkor tuzatib qayta yuborishi mumkin');
      setNote('');
      onDone();
    } catch (e) {
      toast((e as Error).message, 'bad');
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal open={!!user} onClose={onClose} title={`Rad etish: ${user?.application?.venueName ?? ''}`}>
      <Field label="Sabab (hamkorga ko'rinadi)">
        <textarea className="input" rows={3} value={note} onChange={(e) => setNote(e.target.value)} />
      </Field>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 16 }}>
        {reasons.map((r) => <button key={r} type="button" className="btn btn-ghost btn-sm" onClick={() => setNote(r)}>{r}</button>)}
      </div>
      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
        <Button kind="ghost" onClick={onClose}>Bekor</Button>
        <Button kind="danger" icon={XCircle} loading={busy} disabled={note.trim().length < 3} onClick={submit}>Rad etish</Button>
      </div>
    </Modal>
  );
}

function VenuePicker({ venues, sel, setSel }: { venues: Venue[]; sel: string[]; setSel: (v: string[]) => void }) {
  const [q, setQ] = useState('');
  const list = venues.filter((v) => v.name.toLowerCase().includes(q.toLowerCase()));
  return (
    <div style={{ display: 'grid', gap: 10 }}>
      <input className="input" placeholder="Filial qidirish" value={q} onChange={(e) => setQ(e.target.value)} />
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, maxHeight: 220, overflowY: 'auto' }}>
        {list.map((v) => {
          const on = sel.includes(v.id);
          return (
            <button key={v.id} type="button" aria-pressed={on} onClick={() => setSel(on ? sel.filter((x) => x !== v.id) : [...sel, v.id])}
              style={{ padding: '6px 11px', borderRadius: 8, fontSize: 13, border: `1px solid ${on ? 'var(--plum)' : 'var(--line-2)'}`, background: on ? 'var(--plum-soft)' : 'var(--surface)', color: on ? 'var(--plum)' : 'var(--text)' }}>
              {v.name}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function ManageVenues({ user, venues, onClose, onDone }: { user: User | null; venues: Venue[]; onClose: () => void; onDone: () => void }) {
  const [sel, setSel] = useState<string[]>([]);
  const [seen, setSeen] = useState<string | null>(null);
  const toast = useToast();
  if (user && seen !== user.id) {
    setSeen(user.id);
    setSel(user.venueIds ?? []);
  }
  const save = async () => {
    if (!user) return;
    try {
      await api(`/auth/admin/users/${user.id}`, { method: 'PATCH', body: { venueIds: sel } });
      toast(`${user.name}: ${sel.length} ta filial biriktirildi`);
      setSeen(null);
      onDone();
    } catch (e) {
      toast((e as Error).message, 'bad');
    }
  };
  return (
    <Drawer open={!!user} onClose={() => { setSeen(null); onClose(); }} title={user?.name ?? ''} width={520}>
      <VenuePicker venues={venues} sel={sel} setSel={setSel} />
      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
        <Button onClick={save}>Saqlash · {sel.length} ta filial</Button>
      </div>
    </Drawer>
  );
}

function AddPartner({ open, venues, onClose, onDone }: { open: boolean; venues: Venue[]; onClose: () => void; onDone: () => void }) {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('+998 ');
  const [sel, setSel] = useState<string[]>([]);
  const [password, setPassword] = useState(genPassword);
  const toast = useToast();
  const submit = async () => {
    try {
      const r = await api<{ passwordSet: boolean }>('/auth/admin/partners', { method: 'POST', body: { name, phone, venueIds: sel, password } });
      if (r.passwordSet) { navigator.clipboard?.writeText(`JoySpace Hamkor\nTelefon: ${phone.trim()}\nVaqtinchalik parol: ${password}`); toast(`${name} qo'shildi · parol nusxalandi: ${password}`); }
      else toast(`${name}: filiallar biriktirildi`);
      setName(''); setPhone('+998 '); setSel([]); setPassword(genPassword());
      onDone();
    } catch (e) {
      toast((e as Error).message, 'bad');
    }
  };
  return (
    <Modal open={open} onClose={onClose} title="Hamkor qo'shish" width={560}>
      <Field label="Ism yoki kompaniya"><input className="input" value={name} onChange={(e) => setName(e.target.value)} /></Field>
      <Field label="Telefon"><input className="input" value={phone} onChange={(e) => setPhone(e.target.value)} /></Field>
      <Field label="Vaqtinchalik parol">
        <div style={{ display: 'flex', gap: 8 }}>
          <input className="input num" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value.trim())} />
          <Button kind="ghost" icon={RefreshCw} onClick={() => setPassword(genPassword())} aria-label="Yangi parol yaratish" />
        </div>
      </Field>
      <Field label="Biriktirilgan filiallar"><VenuePicker venues={venues} sel={sel} setSel={setSel} /></Field>
      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 8 }}>
        <Button kind="ghost" onClick={onClose}>Bekor</Button>
        <Button icon={UserPlus} disabled={!name || !sel.length || password.length < 6} onClick={submit}>Qo'shish</Button>
      </div>
    </Modal>
  );
}

const roleHint: Record<string, string> = { admin: "Hamma bo'limlar, adminlarni boshqarishdan tashqari", finance: "To'lovlar va hamkorlarga to'lov" };
function RolePick({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
      {(['admin', 'finance'] as const).map((r) => (
        <button key={r} type="button" onClick={() => onChange(r)}
          style={{ textAlign: 'left', padding: '10px 12px', borderRadius: 8, border: `1px solid ${value === r ? 'var(--plum)' : 'var(--line-2)'}`, background: value === r ? 'var(--plum-soft)' : 'var(--surface)' }}>
          <div style={{ fontWeight: 500, color: value === r ? 'var(--plum)' : 'var(--text)' }}>{roleName[r]}</div>
          <div className="muted" style={{ fontSize: 12, marginTop: 2 }}>{roleHint[r]}</div>
        </button>
      ))}
    </div>
  );
}

/** Yangi administrator: faqat super admin qo'sha oladi (server ham tekshiradi) */
function AddAdmin({ open, onClose, onDone }: { open: boolean; onClose: () => void; onDone: () => void }) {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('+998 ');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState('admin');
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const ok = name.trim().length >= 2 && phone.replace(/\D/g, '').length === 12 && password.length >= 8;
  const submit = async () => {
    setBusy(true);
    try {
      await api('/auth/admin/admins', { method: 'POST', body: { name, phone, password, adminRole: role } });
      toast(`${name} qo'shildi. Admin panelga shu raqam va parol bilan kiradi`);
      setName(''); setPhone('+998 '); setPassword(''); setRole('admin');
      onDone();
    } catch (e) {
      toast((e as Error).message, 'bad');
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal open={open} onClose={onClose} title="Administrator qo'shish" width={520}>
      <Field label="Ism"><input className="input" value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" /></Field>
      <Field label="Telefon"><input className="input" value={phone} onChange={(e) => setPhone(e.target.value)} autoComplete="off" /></Field>
      <Field label="Parol (kamida 8 belgi)"><input className="input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" /></Field>
      <Field label="Rol"><RolePick value={role} onChange={setRole} /></Field>
      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 8 }}>
        <Button kind="ghost" onClick={onClose}>Bekor</Button>
        <Button icon={UserPlus} disabled={!ok} loading={busy} onClick={submit}>Qo'shish</Button>
      </div>
    </Modal>
  );
}

function EditAdmin({ user, onClose, onDone }: { user: User | null; onClose: () => void; onDone: () => void }) {
  const [role, setRole] = useState('admin');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const [seen, setSeen] = useState<string | null>(null);
  if (user && seen !== user.id) { setSeen(user.id); setRole(user.adminRole ?? 'admin'); setPassword(''); }
  const call = async (method: 'PATCH' | 'DELETE', body?: object, msg?: string) => {
    if (!user) return;
    setBusy(true);
    try {
      await api(`/auth/admin/admins/${user.id}`, { method, body });
      toast(msg ?? 'Saqlandi');
      onDone();
    } catch (e) {
      toast((e as Error).message, 'bad');
    } finally {
      setBusy(false);
    }
  };
  const blocked = user?.status === 'blocked';
  return (
    <Modal open={!!user} onClose={onClose} title={user ? user.name : ''} width={520}>
      <div className="muted num" style={{ marginBottom: 12 }}>{user?.phone}</div>
      <Field label="Rol"><RolePick value={role} onChange={setRole} /></Field>
      <Field label="Yangi parol (ixtiyoriy)"><input className="input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" placeholder="O'zgartirmaslik uchun bo'sh qoldiring" /></Field>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, marginTop: 8, flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', gap: 8 }}>
          <Button kind="ghost" icon={blocked ? CheckCircle2 : Ban} disabled={busy} onClick={() => call('PATCH', { status: blocked ? 'active' : 'blocked' }, blocked ? 'Faollashtirildi' : 'Bloklandi')}>{blocked ? 'Faollashtirish' : 'Bloklash'}</Button>
          <Button kind="danger" icon={Trash2} disabled={busy} onClick={() => { if (confirm(`${user?.name} o'chirilsinmi?`)) call('DELETE', undefined, "O'chirildi"); }}>O'chirish</Button>
        </div>
        <Button icon={KeyRound} loading={busy} disabled={!!password && password.length < 8} onClick={() => call('PATCH', { adminRole: role, ...(password ? { password } : {}) })}>Saqlash</Button>
      </div>
    </Modal>
  );
}

/** Super admin: foydalanuvchiga yangi vaqtinchalik parol yoki yangi telefon raqami */
export function AccessModal({ user, onClose, onDone }: { user: { id: string; name: string; phone: string } | null; onClose: () => void; onDone?: () => void }) {
  const [tab, setTab] = useState<'password' | 'phone'>('password');
  const [password, setPassword] = useState(genPassword);
  const [phone, setPhone] = useState('+998 ');
  const [done, setDone] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const close = () => { if (done) onDone?.(); setDone(null); setTab('password'); setPhone('+998 '); setPassword(genPassword()); onClose(); };
  const save = async () => {
    if (!user) return;
    setBusy(true);
    try {
      if (tab === 'password') {
        await api(`/auth/admin/users/${user.id}/password`, { method: 'POST', body: { password } });
        setDone(`JoySpace\nTelefon: ${user.phone}\nVaqtinchalik parol: ${password}`);
      } else {
        const u = await api<{ phone: string }>(`/auth/admin/users/${user.id}/phone`, { method: 'POST', body: { phone } });
        await api(`/auth/admin/users/${user.id}/password`, { method: 'POST', body: { password } });
        setDone(`JoySpace\nYangi telefon: ${u.phone}\nVaqtinchalik parol: ${password}`);
      }
    } catch (e) {
      toast((e as Error).message, 'bad');
    } finally {
      setBusy(false);
    }
  };
  const phoneOk = phone.replace(/\D/g, '').length === 12;
  return (
    <Modal open={!!user} onClose={close} title={`Kirish ma'lumotlari · ${user?.name ?? ''}`}>
      {done ? (
        <>
          <pre className="glass num" style={{ padding: 16, margin: '0 0 16px', whiteSpace: 'pre-wrap', fontFamily: 'inherit', fontSize: 14 }}>{done}</pre>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
            <Button kind="ghost" icon={Copy} onClick={() => { navigator.clipboard?.writeText(done); toast('Nusxalandi'); }}>Nusxalash</Button>
            <Button onClick={close}>Tayyor</Button>
          </div>
        </>
      ) : (
        <>
          <div style={{ marginBottom: 16 }}><Segmented value={tab} onChange={(v) => setTab(v as 'password' | 'phone')} options={[{ value: 'password', label: 'Parolni tiklash' }, { value: 'phone', label: 'Telefonni almashtirish' }]} /></div>
          <Field label={tab === 'phone' ? 'Hozirgi telefon' : 'Telefon'}><input className="input num" value={user?.phone ?? ''} disabled /></Field>
          {tab === 'phone' && <Field label="Yangi telefon raqami"><input className="input num" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} /></Field>}
          <Field label="Yangi vaqtinchalik parol">
            <div style={{ display: 'flex', gap: 8 }}>
              <input className="input num" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value.trim())} />
              <Button kind="ghost" icon={RefreshCw} onClick={() => setPassword(genPassword())} aria-label="Yangi parol yaratish" />
            </div>
          </Field>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 8 }}>
            <Button kind="ghost" onClick={close}>Bekor</Button>
            <Button icon={KeyRound} loading={busy} disabled={password.length < 6 || (tab === 'phone' && !phoneOk)} onClick={save}>Saqlash</Button>
          </div>
        </>
      )}
    </Modal>
  );
}
