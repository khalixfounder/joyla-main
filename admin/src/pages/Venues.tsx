import { AnimatePresence, motion } from 'motion/react';
import { BadgeCheck, BookOpen, Copy, RefreshCw, Briefcase, Building2, Coffee, CupSoda, Dumbbell, ImagePlus, Pause, Percent, Play, Plus, Search, Settings2, Star, Trash2, Upload, X } from 'lucide-react';
import { useRef, useState } from 'react';
import { API, api, som, useApi } from '../api';
import { Badge, Button, Empty, ErrorNote, Field, Glass, Modal, Page, PageHeader, Segmented, Skeleton, useToast } from '../ui';

interface Room { id: string; name: string; type: string; capacity: number; price: number; seats?: number; active?: boolean }
export type Kind = 'coworking' | 'office' | 'library' | 'cafe' | 'choyxona' | 'sport';
export interface Venue {
  id: string; name: string; partner: string; district: string; address: string; landmark?: string; metro?: string; status: string; monthlyLimit: number;
  rating: number; reviews: number; verified: boolean; commission: { credit: number; card: number }; rooms: Room[]; color: string; hours: string; open24?: boolean;
  phone?: string; description?: string; features?: string[]; kind?: Kind; discount?: number; photos?: string[];
  createdBy?: string; createdAt?: string; bookFrom?: number; bookTo?: number; closedDays?: number[];
}
const statusTone: Record<string, [string, string]> = { active: ['Faol', 'ok'], suspended: ['To\'xtatilgan', 'bad'], pending: ['Tekshiruvda', 'warn'] };
export const KINDS: Record<Kind, { label: string; icon: typeof Building2 }> = {
  coworking: { label: 'Coworking', icon: Building2 },
  library: { label: 'Kutubxona', icon: BookOpen },
  office: { label: 'Ofis', icon: Briefcase },
  cafe: { label: 'Kafe', icon: Coffee },
  choyxona: { label: 'Choyxona', icon: CupSoda },
  sport: { label: 'Sport', icon: Dumbbell },
};
const ROOM_LABEL: Record<string, string> = { hotdesk: 'Joy / stol (kunlik)', meeting: 'Xona (soatlik)', office: 'Ofis (kunlik)', hall: 'Zal (soatlik)', daypass: 'Kunlik' };
const photoUrl = (p: string) => API + p;

/** Rasmni brauzerda kichraytirib JPEG ga o'tkazadi (tez yuklanadi, serverga yengil) */
function compress(file: File, max = 1600): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * k);
      c.height = Math.round(img.height * k);
      c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(img.src);
      resolve(c.toDataURL('image/jpeg', 0.84));
    };
    img.onerror = () => reject(new Error('Rasmni o\'qib bo\'lmadi'));
    img.src = URL.createObjectURL(file);
  });
}

export function Venues({ isOwner = false }: { isOwner?: boolean }) {
  const vs = useApi<Venue[]>('/venue/admin/venues');
  const [editId, setEditId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [filter, setFilter] = useState('all');
  const [kind, setKind] = useState<Kind | 'all'>('all');
  const toast = useToast();
  const edit = vs.data?.find((v) => v.id === editId) ?? null;

  const patch = async (v: Venue, body: Record<string, unknown>, msg: string) => {
    try {
      await api(`/venue/admin/venues/${v.id}`, { method: 'PATCH', body });
      toast(msg);
      vs.reload();
      return true;
    } catch (e) {
      toast((e as Error).message, 'bad');
      return false;
    }
  };
  const stats = useApi<{ perVenue: Record<string, number> }>('/booking/admin/stats', 30000);
  const [q, setQ] = useState('');
  const needle = q.trim().toLowerCase();
  const list = (vs.data ?? []).filter((v) => (filter === 'all' || v.status === filter) && (kind === 'all' || (v.kind ?? 'coworking') === kind) && (!needle || `${v.name} ${v.district} ${v.address}`.toLowerCase().includes(needle)));
  const n = (st: string) => (vs.data ?? []).filter((v) => st === 'all' || v.status === st).length;
  const discounted = (vs.data ?? []).filter((v) => v.discount).length;

  return (
    <Page>
      <PageHeader
        title="Joylar va chegirmalar"
        sub={vs.data ? `${vs.data.length} ta joy · ${n('active')} ta faol · ${discounted} tasida chegirma bor` : 'Yuklanmoqda…'}
        right={<Button icon={Plus} onClick={() => setCreating(true)}>Joy qo'shish</Button>}
      />
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
        <Segmented value={filter} onChange={setFilter} items={[
          ['all', <>Hammasi <span className="dim">{n('all')}</span></>],
          ['active', <>Faol <span className="dim">{n('active')}</span></>],
          ['pending', <>Tekshiruvda <span className="dim">{n('pending')}</span></>],
          ['suspended', <>To'xtatilgan <span className="dim">{n('suspended')}</span></>],
        ]} />
        <Segmented<Kind | 'all'> value={kind} onChange={setKind} items={[['all', 'Barcha turlar'], ...(Object.entries(KINDS) as [Kind, { label: string }][]).map(([k, v]) => [k, v.label] as [Kind, string])]} />
        <div style={{ position: 'relative', marginLeft: 'auto', width: 240 }}>
          <Search size={15} className="dim" style={{ position: 'absolute', left: 11, top: 11 }} />
          <input className="input" placeholder="Nomi yoki manzil" value={q} onChange={(e) => setQ(e.target.value)} style={{ paddingLeft: 32 }} aria-label="Joyni qidirish" />
        </div>
      </div>
      {vs.error && <ErrorNote text={vs.error} />}
      {n('pending') > 0 && filter !== 'pending' && (
        <div className="glass" style={{ padding: '12px 16px', display: 'flex', alignItems: 'center', gap: 12, borderColor: '#ecd9b0', background: '#fdf8ee' }}>
          <span style={{ fontSize: 13.5 }}><b className="num">{n('pending')}</b> ta yangi filial tekshiruvni kutmoqda — rasm, manzil va narxni ko'rib, ▶ bilan faollashtiring.</span>
          <span style={{ marginLeft: 'auto' }}><Button small kind="ghost" onClick={() => setFilter('pending')}>Ko'rish</Button></span>
        </div>
      )}
      <Glass pad={0} style={{ overflow: 'hidden' }}>
        <div style={{ overflowX: 'auto' }}>
          <table className="t">
            <thead><tr><th>Joy</th><th>Turi</th><th className="r">Xonalar</th><th className="r">Narx (obunachi)</th><th className="r">Obuna chegirmasi</th><th className="r">Komissiya</th><th className="r">Reyting</th><th className="r">Bronlar</th><th>Holat</th><th /></tr></thead>
            <tbody>
              {list.map((v) => {
                const K = KINDS[v.kind ?? 'coworking'];
                const cover = v.photos?.[0];
                const rooms = v.rooms.filter((r) => r.active !== false);
                const min = rooms.length ? Math.min(...rooms.map((r) => r.price)) : 0;
                return (
                  <tr key={v.id} className="clickable" onClick={() => setEditId(v.id)}>
                    <td style={{ minWidth: 240 }}>
                      <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
                        <span style={{ width: 44, height: 32, borderRadius: 5, flexShrink: 0, background: cover ? `#ecebef url("${photoUrl(cover)}") center/cover` : '#efedf2', display: 'grid', placeItems: 'center' }} title={cover ? `${v.photos?.length} ta rasm` : 'Rasm qo\'shilmagan'}>
                          {!cover && <ImagePlus size={14} color="var(--dim)" />}
                        </span>
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontWeight: 500, display: 'flex', alignItems: 'center', gap: 6 }}>{v.name}{v.verified && <BadgeCheck size={14} color="var(--plum)" aria-label="Tasdiqlangan" />}</div>
                          <div className="muted" style={{ fontSize: 12.5 }}>{v.district ? `${v.district} · ` : ''}{v.address} · <span className="num">{v.open24 ? '24/7' : v.hours}</span></div>
                        </div>
                      </div>
                    </td>
                    <td className="muted" style={{ whiteSpace: 'nowrap' }}><K.icon size={13} style={{ verticalAlign: -2, marginRight: 6 }} />{K.label}</td>
                    <td className="r num">{rooms.length}</td>
                    <td className="r num">{min ? som(Math.round((min * (100 - (v.discount ?? 0))) / 100 / 1000) * 1000) : '—'}</td>
                    <td className="r num">{v.discount ? <span style={{ color: 'var(--gold)', fontWeight: 600 }}>−{v.discount}%</span> : <span className="dim">—</span>}</td>
                    <td className="r num">{Math.round(v.commission.credit * 100)}%</td>
                    <td className="r num"><Star size={12} fill="var(--gold)" color="var(--gold)" style={{ verticalAlign: -1, marginRight: 4 }} />{v.rating || '—'} <span className="muted">({v.reviews})</span></td>
                    <td className="r num">{stats.data?.perVenue[v.id] ?? 0}</td>
                    <td style={{ whiteSpace: 'nowrap' }}><Badge tone={statusTone[v.status]?.[1]} dot>{statusTone[v.status]?.[0]}</Badge>{v.createdBy && v.status === 'pending' && <> <Badge tone="plum">Hamkor qo'shgan</Badge></>}</td>
                    <td className="r" onClick={(e) => e.stopPropagation()} style={{ whiteSpace: 'nowrap' }}>
                      {v.status === 'active'
                        ? <button className="icon-btn" style={{ display: 'inline-grid' }} title="To'xtatish (yangi bron qabul qilmaydi)" aria-label="To'xtatish" onClick={() => confirm(`${v.name} to'xtatilsinmi? Yangi bron qabul qilmaydi.`) && patch(v, { status: 'suspended' }, `${v.name} to'xtatildi`)}><Pause size={15} /></button>
                        : <button className="icon-btn" style={{ display: 'inline-grid' }} title="Faollashtirish" aria-label="Faollashtirish" onClick={() => patch(v, { status: 'active', verified: true }, `${v.name} faollashtirildi`)}><Play size={15} /></button>}
                      <button className="icon-btn" title="Tahrirlash" aria-label="Tahrirlash" onClick={() => setEditId(v.id)} style={{ display: 'inline-grid' }}><Settings2 size={15} /></button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {!vs.data && <div style={{ padding: 20 }}><Skeleton h={280} /></div>}
        {vs.data && !list.length && <Empty text="Bu filtrda joy yo'q" />}
      </Glass>
      <EditVenue isOwner={isOwner} v={edit} onClose={() => setEditId(null)} onChanged={vs.reload} onSave={async (body) => edit && (await patch(edit, body, 'Saqlandi')) && setEditId(null)} />
      <CreateVenue isOwner={isOwner} open={creating} onClose={() => setCreating(false)} onCreated={(id) => { setCreating(false); vs.reload(); setEditId(id); }} />
    </Page>
  );
}

type Tab = 'info' | 'photos' | 'price';

function EditVenue({ v, onClose, onSave, onChanged, isOwner }: { isOwner: boolean; v: Venue | null; onClose: () => void; onSave: (b: Record<string, unknown>) => void; onChanged: () => void }) {
  const [tab, setTab] = useState<Tab>('info');
  const [f, setF] = useState<Record<string, string>>({});
  const [kind, setKind] = useState<Kind>('coworking');
  const [open24, setOpen24] = useState(false);
  const [features, setFeatures] = useState<string[]>([]);
  const [feat, setFeat] = useState('');
  const [discount, setDiscount] = useState(0);
  const [credit, setCredit] = useState('20');
  const [card, setCard] = useState('15');
  const [limit, setLimit] = useState('12');
  const [rooms, setRooms] = useState<Room[]>([]);
  const [key, setKey] = useState('');
  if (v && key !== v.id) {
    setKey(v.id);
    setTab('info');
    setF({ name: v.name, partner: v.partner, district: v.district, address: v.address, landmark: v.landmark ?? '', metro: v.metro ?? '', hours: v.hours, phone: v.phone ?? '', description: v.description ?? '' });
    setKind(v.kind ?? 'coworking');
    setOpen24(!!v.open24);
    setFeatures(v.features ?? []);
    setDiscount(v.discount ?? 0);
    setCredit(String(Math.round(v.commission.credit * 100)));
    setCard(String(Math.round(v.commission.card * 100)));
    setLimit(String(v.monthlyLimit));
    setRooms(v.rooms.map((r) => ({ ...r })));
  }
  if (!v && key) setKey('');

  const save = () =>
    onSave({
      ...f, kind, open24, features, discount,
      commission: { credit: Number(credit) / 100, card: Number(card) / 100 }, monthlyLimit: Number(limit),
      rooms: rooms.map((r) => ({ id: r.id, name: r.name, price: Number(r.price), capacity: Number(r.capacity), seats: r.seats ? Number(r.seats) : undefined })),
    });
  const tabs: [Tab, string][] = [['info', 'Ma\'lumotlar'], ['photos', `Rasmlar${v?.photos?.length ? ` · ${v.photos.length}` : ''}`], ['price', 'Narx va chegirma']];
  const input = (k: string, label: string, ph = '') => (
    <Field label={label}><input className="input" placeholder={ph} value={f[k] ?? ''} onChange={(e) => setF({ ...f, [k]: e.target.value })} /></Field>
  );

  return (
    <Modal open={!!v} onClose={onClose} title={v?.name ?? ''} width={820}>
      <div style={{ display: 'flex', gap: 6, marginBottom: 18, padding: 4, borderRadius: 14, background: 'rgba(23,20,27,0.03)', border: '1px solid var(--line)', width: 'fit-content' }}>
        {tabs.map(([k, l]) => (
          <button key={k} onClick={() => setTab(k)} style={{ position: 'relative', padding: '8px 16px', borderRadius: 10, fontSize: 13.5, color: tab === k ? 'var(--plum)' : 'var(--muted)' }}>
            {tab === k && <motion.span layoutId="ev-tab" transition={{ type: 'spring', stiffness: 420, damping: 34 }} style={{ position: 'absolute', inset: 0, borderRadius: 10, background: 'var(--surface)', boxShadow: '0 1px 2px rgba(23,20,27,0.1)' }} />}
            <span style={{ position: 'relative' }}>{l}</span>
          </button>
        ))}
      </div>
      <div style={{ maxHeight: '62vh', overflowY: 'auto', paddingRight: 6 }}>
        <AnimatePresence mode="wait">
          <motion.div key={tab} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.22 }}>
            {tab === 'info' && (
              <>
                <Field label="Joy turi">
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10 }}>
                    {(Object.keys(KINDS) as Kind[]).map((k) => {
                      const K = KINDS[k];
                      const on = kind === k;
                      return (
                        <motion.button type="button" key={k} whileTap={{ scale: 0.97 }} onClick={() => setKind(k)}
                          style={{ padding: '14px 12px', borderRadius: 14, display: 'flex', gap: 10, alignItems: 'center', border: `1px solid ${on ? 'rgba(124,32,134,0.6)' : 'var(--line)'}`, background: on ? 'rgba(124,32,134,0.12)' : 'rgba(23,20,27,0.02)', color: on ? 'var(--plum)' : 'var(--muted)' }}>
                          <K.icon size={18} /> {K.label}
                        </motion.button>
                      );
                    })}
                  </div>
                </Field>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
                  {input('name', 'Nomi')}
                  {input('partner', 'Hamkor / tashkilot')}
                  {input('district', 'Tuman')}
                  {input('address', 'Manzil')}
                  {input('landmark', 'Mo\'ljal', 'Masalan: metro yonida')}
                  {input('metro', 'Metro bekati')}
                  {input('hours', 'Ish vaqti', '09:00–21:00')}
                  {input('phone', 'Telefon', '+998 ...')}
                </div>
                <label style={{ display: 'flex', gap: 10, alignItems: 'center', marginBottom: 14, fontSize: 14, cursor: 'pointer' }}>
                  <input type="checkbox" checked={open24} onChange={(e) => setOpen24(e.target.checked)} /> 24/7 ochiq
                </label>
                <Field label="Tavsif (mijoz ilovasida ko'rinadi)">
                  <textarea className="input" rows={5} value={f.description ?? ''} onChange={(e) => setF({ ...f, description: e.target.value })} style={{ height: 'auto', padding: 14, resize: 'vertical', lineHeight: 1.5 }} />
                </Field>
                <Field label="Xususiyatlar">
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, padding: 10, borderRadius: 14, border: '1px solid var(--line)', background: 'rgba(23,20,27,0.02)' }}>
                    <AnimatePresence>
                      {features.map((x) => (
                        <motion.span key={x} layout initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.8 }}
                          style={{ display: 'inline-flex', gap: 6, alignItems: 'center', padding: '5px 10px', borderRadius: 999, fontSize: 13, background: 'rgba(124,32,134,0.14)', border: '1px solid rgba(124,32,134,0.3)' }}>
                          {x}
                          <button type="button" onClick={() => setFeatures(features.filter((y) => y !== x))} style={{ display: 'grid', placeItems: 'center' }}><X size={12} /></button>
                        </motion.span>
                      ))}
                    </AnimatePresence>
                    <input value={feat} onChange={(e) => setFeat(e.target.value)} placeholder="Qo'shish va Enter…"
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && feat.trim()) {
                          e.preventDefault();
                          if (!features.includes(feat.trim())) setFeatures([...features, feat.trim()]);
                          setFeat('');
                        }
                      }}
                      style={{ flex: 1, minWidth: 160, background: 'none', border: 0, outline: 'none', fontSize: 13.5 }} />
                  </div>
                </Field>
              </>
            )}
            {tab === 'photos' && v && <Photos v={v} onChanged={onChanged} />}
            {tab === 'price' && (
              <>
                <DiscountSlider value={discount} onChange={setDiscount} sample={rooms.find((r) => r.type === 'meeting') ?? rooms[0]} />
                <h4 style={{ fontSize: 14, fontWeight: 600, margin: '22px 0 10px' }}>Xonalar va narxlar</h4>
                <div style={{ display: 'grid', gap: 8 }}>
                  {rooms.map((r, i) => (
                    <div key={r.id} style={{ display: 'grid', gridTemplateColumns: '1.6fr 1fr 0.7fr 0.7fr', gap: 8, alignItems: 'center' }}>
                      <div>
                        <input className="input" value={r.name} onChange={(e) => setRooms(rooms.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} style={{ height: 42 }} />
                        <div className="dim" style={{ fontSize: 11.5, marginTop: 4 }}>{ROOM_LABEL[r.type] ?? r.type}</div>
                      </div>
                      <input className="input" title="Narx, so'm" value={r.price} onChange={(e) => setRooms(rooms.map((x, j) => (j === i ? { ...x, price: Number(e.target.value.replace(/\D/g, '')) } : x)))} style={{ height: 42 }} />
                      <input className="input" title="Sig'im" value={r.capacity} onChange={(e) => setRooms(rooms.map((x, j) => (j === i ? { ...x, capacity: Number(e.target.value.replace(/\D/g, '')) || 1 } : x)))} style={{ height: 42 }} />
                      {r.type === 'hotdesk' ? (
                        <input className="input" title="O'rinlar soni" value={r.seats ?? 20} onChange={(e) => setRooms(rooms.map((x, j) => (j === i ? { ...x, seats: Number(e.target.value.replace(/\D/g, '')) || 1 } : x)))} style={{ height: 42 }} />
                      ) : <span />}
                    </div>
                  ))}
                  <div className="dim" style={{ display: 'grid', gridTemplateColumns: '1.6fr 1fr 0.7fr 0.7fr', gap: 8, fontSize: 11.5 }}>
                    <span /> <span>narx (so'm)</span> <span>sig'im</span> <span>o'rinlar</span>
                  </div>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 14, marginTop: 18 }}>
                  <Field label={isOwner ? 'Komissiya: kirish, %' : 'Komissiya: kirish, % · bosh admin'}><input className="input num" inputMode="numeric" disabled={!isOwner} value={credit} onChange={(e) => setCredit(e.target.value.replace(/\D/g, '').slice(0, 2))} /></Field>
                  <Field label={isOwner ? 'Komissiya: karta, %' : 'Komissiya: karta, % · bosh admin'}><input className="input num" inputMode="numeric" disabled={!isOwner} value={card} onChange={(e) => setCard(e.target.value.replace(/\D/g, '').slice(0, 2))} /></Field>
                  <Field label="30 kunlik tashrif limiti"><input className="input" value={limit} onChange={(e) => setLimit(e.target.value)} /></Field>
                </div>
              </>
            )}
          </motion.div>
        </AnimatePresence>
      </div>
      {tab !== 'photos' && (
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 18 }}>
          <Button kind="ghost" onClick={onClose}>Bekor</Button>
          <Button onClick={save}>Saqlash</Button>
        </div>
      )}
    </Modal>
  );
}

function DiscountSlider({ value, onChange, sample }: { value: number; onChange: (n: number) => void; sample?: Room }) {
  const pct = (value / 50) * 100;
  return (
    <div style={{ padding: 20, borderRadius: 18, border: '1px solid var(--line)', background: 'var(--subtle)' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', fontWeight: 600 }}><Percent size={16} color="var(--gold)" /> Zona chegirmasi</div>
          <div className="dim" style={{ fontSize: 12.5, marginTop: 4 }}>Mijoz uchun kirish va so'm narxiga qo'llanadi · 0–50%</div>
        </div>
        <motion.b key={value} initial={{ scale: 1.25, opacity: 0.6 }} animate={{ scale: 1, opacity: 1 }} className="serif grad-text" style={{ fontSize: 44, lineHeight: 1 }}>
          {value}%
        </motion.b>
      </div>
      <div style={{ position: 'relative', height: 28, marginTop: 16 }}>
        <div style={{ position: 'absolute', top: 12, left: 0, right: 0, height: 4, borderRadius: 2, background: 'rgba(23,20,27,0.08)' }} />
        <motion.div animate={{ width: `${pct}%` }} transition={{ type: 'spring', stiffness: 300, damping: 30 }} style={{ position: 'absolute', top: 12, left: 0, height: 4, borderRadius: 2, background: 'var(--plum)' }} />
        <input type="range" min={0} max={50} step={5} value={value} onChange={(e) => onChange(Number(e.target.value))} style={{ position: 'absolute', inset: 0, width: '100%', opacity: 0, cursor: 'pointer' }} />
        <motion.div animate={{ left: `calc(${pct}% - 11px)` }} transition={{ type: 'spring', stiffness: 300, damping: 30 }} style={{ position: 'absolute', top: 3, width: 22, height: 22, borderRadius: 11, background: '#fff', boxShadow: '0 0 0 4px rgba(124,32,134,0.35), 0 4px 14px rgba(0,0,0,0.4)', pointerEvents: 'none' }} />
      </div>
      <div style={{ display: 'flex', gap: 6, marginTop: 10 }}>
        {[0, 10, 20, 30, 40, 50].map((n) => (
          <button key={n} type="button" onClick={() => onChange(n)} style={{ flex: 1, padding: '6px 0', borderRadius: 10, fontSize: 12.5, border: '1px solid var(--line)', background: value === n ? 'rgba(138,106,31,0.18)' : 'transparent', color: value === n ? 'var(--plum)' : 'var(--muted)' }}>{n}%</button>
        ))}
      </div>
      {sample && (
        <div className="muted" style={{ fontSize: 13, marginTop: 14 }}>
          Misol — {sample.name}: {value > 0 && <s className="dim">{som(sample.price)}</s>} <b style={{ color: 'var(--text)' }}>{som(Math.round((sample.price * (100 - value)) / 100 / 1000) * 1000)}</b>
        </div>
      )}
    </div>
  );
}

function Photos({ v, onChanged }: { v: Venue; onChanged: () => void }) {
  const [busy, setBusy] = useState(0);
  const [drag, setDrag] = useState(false);
  const ref = useRef<HTMLInputElement>(null);
  const toast = useToast();
  const photos = v.photos ?? [];

  const upload = async (files: FileList | File[]) => {
    const list = Array.from(files).filter((f) => f.type.startsWith('image/'));
    if (!list.length) return;
    setBusy(list.length);
    for (const file of list) {
      try {
        const data = await compress(file);
        await api(`/venue/admin/venues/${v.id}/photos`, { method: 'POST', body: { data } });
        onChanged();
      } catch (e) {
        toast((e as Error).message, 'bad');
      }
      setBusy((n) => n - 1);
    }
    toast('Rasmlar yuklandi');
  };
  const name = (p: string) => p.split('/').pop()!;
  const remove = async (p: string) => {
    try {
      await api(`/venue/admin/venues/${v.id}/photos/${name(p)}`, { method: 'DELETE' });
      toast('Rasm o\'chirildi');
      onChanged();
    } catch (e) {
      toast((e as Error).message, 'bad');
      return;
    }
  };
  const cover = async (p: string) => {
    await api(`/venue/admin/venues/${v.id}/photos/${name(p)}/cover`, { method: 'POST' }).catch(() => {});
    onChanged();
  };

  return (
    <>
      <motion.div
        onClick={() => ref.current?.click()}
        onDragOver={(e) => (e.preventDefault(), setDrag(true))}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => (e.preventDefault(), setDrag(false), upload(e.dataTransfer.files))}
        animate={{ borderColor: drag ? 'rgba(124,32,134,0.9)' : 'rgba(23,20,27,0.14)', background: drag ? 'rgba(124,32,134,0.1)' : 'rgba(23,20,27,0.02)' }}
        style={{ border: '1.5px dashed', borderRadius: 18, padding: 28, textAlign: 'center', cursor: 'pointer' }}
      >
        <motion.div animate={{ y: drag ? -4 : 0 }} style={{ display: 'grid', placeItems: 'center', gap: 8 }}>
          <Upload size={26} color="var(--orchid)" />
          <b>{busy ? `Yuklanmoqda… (${busy})` : 'Rasmlarni shu yerga tashlang yoki tanlang'}</b>
          <span className="dim" style={{ fontSize: 12.5 }}>JPG / PNG / WEBP · avtomatik siqiladi · 12 tagacha · birinchisi muqova</span>
        </motion.div>
        <input ref={ref} type="file" accept="image/*" multiple hidden onChange={(e) => e.target.files && upload(e.target.files)} />
      </motion.div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 12, marginTop: 16 }}>
        <AnimatePresence>
          {photos.map((p, i) => (
            <motion.div key={p} layout initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.94 }} transition={{ duration: 0.18 }}
              className="photo-tile" data-cover={i === 0 || undefined}>
              <div className="photo-img" style={{ backgroundImage: `url("${photoUrl(p)}")` }}>
                {i === 0 && <span className="photo-cover-badge">Muqova</span>}
              </div>
              <div className="photo-bar">
                {i === 0
                  ? <span className="muted" style={{ fontSize: 12.5 }}>Asosiy rasm</span>
                  : <button type="button" className="btn btn-ghost btn-sm" onClick={() => cover(p)}>Muqova qilish</button>}
                <button type="button" className="btn btn-danger btn-sm" onClick={() => confirm('Rasm o\'chirilsinmi?') && remove(p)}>
                  <Trash2 size={14} /> O'chirish
                </button>
              </div>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </>
  );
}

export const genPassword = () => {
  const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
  const r = crypto.getRandomValues(new Uint32Array(8));
  return Array.from(r, (n) => abc[n % abc.length]).join('');
};

function CreateVenue({ open, onClose, onCreated, isOwner }: { open: boolean; isOwner: boolean; onClose: () => void; onCreated: (id: string) => void }) {
  const empty = { name: '', partner: '', district: '', address: '', hours: '09:00–21:00' };
  const [f, setF] = useState(empty);
  const [kind, setKind] = useState<Kind>('coworking');
  const [phone, setPhone] = useState('+998 ');
  const [password, setPassword] = useState(genPassword);
  const [credit, setCredit] = useState('20');
  const [card, setCard] = useState('15');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ id: string; phone: string; password?: string; existing: boolean } | null>(null);
  const toast = useToast();
  const phoneOk = phone.replace(/\D/g, '').length === 12;
  const reset = () => { setF(empty); setPhone('+998 '); setPassword(genPassword()); setCredit('20'); setCard('15'); setDone(null); };
  const submit = async () => {
    setBusy(true);
    try {
      const rooms =
        kind === 'library'
          ? [{ name: 'O\'quv joyi', type: 'hotdesk', capacity: 1, seats: 30, price: 40000 }, { name: 'Guruh xonasi', type: 'meeting', capacity: 6, price: 60000 }]
          : kind === 'cafe'
            ? [{ name: 'Ish stoli', type: 'hotdesk', capacity: 1, seats: 12, price: 60000 }, { name: 'Uchrashuv xonasi', type: 'meeting', capacity: 4, price: 70000 }]
            : [{ name: 'Hot desk', type: 'hotdesk', capacity: 1, seats: 20, price: 120000 }, { name: 'Meeting room', type: 'meeting', capacity: 6, price: 90000 }];
      const p = await api<{ partnerId: string; existing: boolean; passwordSet: boolean }>('/auth/admin/partners', { method: 'POST', body: { phone, name: f.partner || f.name, password } });
      const commission = isOwner ? { commission: { credit: Number(credit) / 100, card: Number(card) / 100 } } : {};
      const v = await api<Venue>('/venue/admin/venues', { method: 'POST', body: { ...f, kind, rooms, partnerId: p.partnerId, phone, ...commission } });
      await api('/auth/admin/partners', { method: 'POST', body: { phone, venueIds: [v.id] } });
      setDone({ id: v.id, phone: phone.trim(), password: p.passwordSet ? password : undefined, existing: p.existing });
    } catch (e) {
      toast((e as Error).message, 'bad');
    } finally {
      setBusy(false);
    }
  };
  const copy = (t: string) => { navigator.clipboard?.writeText(t); toast('Nusxalandi'); };
  const finish = () => { if (done) onCreated(done.id); reset(); };
  if (done) {
    const text = `JoySpace Hamkor\nTelefon: ${done.phone}${done.password ? `\nVaqtinchalik parol: ${done.password}` : ''}`;
    return (
      <Modal open={open} onClose={finish} title="Joy qo'shildi">
        <div className="glass" style={{ padding: 16, display: 'grid', gap: 10, marginBottom: 16 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}><span className="muted">Telefon</span><b className="num">{done.phone}</b></div>
          {done.password ? (
            <div style={{ display: 'flex', justifyContent: 'space-between' }}><span className="muted">Vaqtinchalik parol</span><b className="num" style={{ letterSpacing: 1 }}>{done.password}</b></div>
          ) : (
            <div className="muted">{done.existing ? 'Mavjud hamkorga yangi filial sifatida biriktirildi' : ''}</div>
          )}
        </div>
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
          <Button kind="ghost" icon={Copy} onClick={() => copy(text)}>Nusxalash</Button>
          <Button onClick={finish}>Tayyor</Button>
        </div>
      </Modal>
    );
  }
  return (
    <Modal open={open} onClose={onClose} title="Yangi joy">
      <Field label="Turi">
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
          {(Object.keys(KINDS) as Kind[]).map((k) => {
            const K = KINDS[k];
            return (
              <button type="button" key={k} onClick={() => setKind(k)} style={{ padding: '10px 8px', borderRadius: 12, display: 'flex', gap: 6, alignItems: 'center', justifyContent: 'center', fontSize: 13, border: `1px solid ${kind === k ? 'rgba(124,32,134,0.6)' : 'var(--line)'}`, background: kind === k ? 'rgba(124,32,134,0.12)' : 'transparent' }}>
                <K.icon size={15} /> {K.label}
              </button>
            );
          })}
        </div>
      </Field>
      {([['name', 'Nomi'], ['partner', 'Hamkor / tashkilot']] as const).map(([k, l]) => (
        <Field key={k} label={l}><input className="input" value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} /></Field>
      ))}
      <div className="g-2" style={{ gap: 12 }}>
        <Field label="Hamkor telefon raqami"><input className="input num" inputMode="tel" autoComplete="off" value={phone} onChange={(e) => setPhone(e.target.value)} /></Field>
        <Field label="Vaqtinchalik parol">
          <div style={{ display: 'flex', gap: 8 }}>
            <input className="input num" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value.trim())} />
            <Button kind="ghost" icon={RefreshCw} onClick={() => setPassword(genPassword())} aria-label="Yangi parol yaratish" />
          </div>
        </Field>
      </div>
      {([['district', 'Tuman'], ['address', 'Manzil'], ['hours', 'Ish vaqti']] as const).map(([k, l]) => (
        <Field key={k} label={l}><input className="input" value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} /></Field>
      ))}
      {isOwner && (
        <div className="g-2" style={{ gap: 12 }}>
          <Field label="Komissiya: kirish, %"><input className="input num" inputMode="numeric" value={credit} onChange={(e) => setCredit(e.target.value.replace(/\D/g, '').slice(0, 2))} /></Field>
          <Field label="Komissiya: karta, %"><input className="input num" inputMode="numeric" value={card} onChange={(e) => setCard(e.target.value.replace(/\D/g, '').slice(0, 2))} /></Field>
        </div>
      )}
      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 8 }}>
        <Button kind="ghost" onClick={onClose}>Bekor</Button>
        <Button icon={Plus} loading={busy} disabled={!f.name || !f.address || !phoneOk || password.length < 6 || +credit > 50 || +card > 50} onClick={submit}>Qo'shish</Button>
      </div>
    </Modal>
  );
}
