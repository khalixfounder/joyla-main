import { Camera, Eye, Heart, ImagePlus, Phone, ShieldCheck, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { API, api } from '../api';
import { Badge, Field, Glass, PageHeader, PanelHead, useToast } from '../ui';

interface Me { userId: string; username: string; name: string; avatar?: string; bio?: string; followers: number }
interface Story { id: string; image?: string; text: string; bg: string; at: string; expiresAt: string; views?: number; likes: number }
interface Group { mine: boolean; items: Story[] }
interface AuthMe { name: string; phone: string; adminRole?: string }

const BGS = ['#7C2086', '#2B0059', '#13804B', '#A15C00', '#16121A', '#C2342C'];
const media = (p?: string) => (!p ? undefined : p.startsWith('http') || p.startsWith('data:') ? p : API + p);
const hoursLeft = (iso: string) => Math.max(0, Math.round((+new Date(iso) - Date.now()) / 3600e3));

/** Faylni JPEG data URI ga kichraytirish (server 4 MB gacha qabul qiladi) */
function toJpeg(file: File, max: number): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height));
      const cv = document.createElement('canvas');
      cv.width = Math.round(img.width * k);
      cv.height = Math.round(img.height * k);
      cv.getContext('2d')!.drawImage(img, 0, 0, cv.width, cv.height);
      URL.revokeObjectURL(img.src);
      resolve(cv.toDataURL('image/jpeg', 0.8));
    };
    img.onerror = () => reject(new Error('Rasm o\'qilmadi'));
    img.src = URL.createObjectURL(file);
  });
}

export function Profile() {
  const toast = useToast();
  const [me, setMe] = useState<Me | null>(null);
  const [auth, setAuth] = useState<AuthMe | null>(null);
  const [stories, setStories] = useState<Story[]>([]);
  const [form, setForm] = useState({ name: '', username: '', bio: '' });
  const [saving, setSaving] = useState(false);
  const [draft, setDraft] = useState<{ image?: string; text: string; bg: string }>({ text: '', bg: BGS[0] });
  const [posting, setPosting] = useState(false);
  const [pw, setPw] = useState({ cur: '', next: '', again: '' });
  const [pwBusy, setPwBusy] = useState(false);
  const changePw = async () => {
    setPwBusy(true);
    try {
      await api('/auth/password', { method: 'POST', body: { current: pw.cur, next: pw.next } });
      setPw({ cur: '', next: '', again: '' });
      toast('Parol yangilandi');
    } catch (e) {
      toast((e as Error).message, 'bad');
    } finally {
      setPwBusy(false);
    }
  };
  const avatarIn = useRef<HTMLInputElement>(null);
  const storyIn = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    const [m, g, a] = await Promise.all([api<Me>('/social/me'), api<Group[]>('/social/stories').catch(() => []), api<AuthMe>('/auth/me').catch(() => null)]);
    setMe(m);
    setAuth(a);
    setForm({ name: m.name, username: m.username, bio: m.bio || '' });
    setStories(g.find((x) => x.mine)?.items ?? []);
  }, []);
  useEffect(() => { load().catch((e) => toast((e as Error).message, 'bad')); }, [load, toast]);

  const onAvatar = async (file?: File) => {
    if (!file) return;
    try { setMe(await api<Me>('/social/me', { method: 'PATCH', body: { avatar: await toJpeg(file, 600) } })); toast('Rasm yangilandi'); }
    catch (e) { toast((e as Error).message, 'bad'); }
  };
  const save = async () => {
    if (!me) return;
    setSaving(true);
    try {
      const body: Record<string, string> = { bio: form.bio };
      if (form.name.trim() !== me.name) body.name = form.name.trim();
      if (form.username.trim() !== me.username) body.username = form.username.trim();
      setMe(await api<Me>('/social/me', { method: 'PATCH', body }));
      toast('Profil saqlandi');
    } catch (e) { toast((e as Error).message, 'bad'); }
    setSaving(false);
  };
  const post = async () => {
    setPosting(true);
    try {
      await api('/social/stories', { method: 'POST', body: draft });
      setDraft({ text: '', bg: BGS[0] });
      toast('Storis joylandi — mijozlar Hamjamiyatda ko\'radi');
      load();
    } catch (e) { toast((e as Error).message, 'bad'); }
    setPosting(false);
  };
  const remove = async (id: string) => {
    if (!confirm('Storisni o\'chirasizmi?')) return;
    await api(`/social/stories/${id}`, { method: 'DELETE' }).catch((e) => toast((e as Error).message, 'bad'));
    load();
  };

  if (!me) return <div style={{ display: 'grid', gap: 16 }}><PageHeader title="Profil" /><Glass>Yuklanmoqda…</Glass></div>;
  const dirty = form.name.trim() !== me.name || form.username.trim() !== me.username || form.bio !== (me.bio || '');

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <PageHeader title="Profil" />
      <div className="g-main">
        <div style={{ display: 'grid', gap: 16 }}>
          <Glass>
            <div style={{ display: 'flex', alignItems: 'center', gap: 18, flexWrap: 'wrap' }}>
              <button onClick={() => avatarIn.current?.click()} title="Rasmni almashtirish" style={{ position: 'relative', width: 88, height: 88, borderRadius: 44, overflow: 'hidden', background: 'var(--plum-soft)', color: 'var(--plum)', fontSize: 32, fontWeight: 600, flexShrink: 0 }}>
                {me.avatar ? <img src={media(me.avatar)} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : me.name[0]}
                <span style={{ position: 'absolute', inset: 'auto 0 0 0', height: 26, background: 'rgba(22,18,26,0.55)', color: '#fff', display: 'grid', placeItems: 'center' }}><Camera size={14} /></span>
              </button>
              <input ref={avatarIn} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={(e) => { onAvatar(e.target.files?.[0]); e.target.value = ''; }} />
              <div style={{ minWidth: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 20, fontWeight: 600 }}>{me.name} <ShieldCheck size={18} color="var(--plum)" /></div>
                <div className="muted" style={{ fontSize: 13.5 }}>@{me.username}</div>
                <div style={{ display: 'flex', gap: 6, marginTop: 8, flexWrap: 'wrap' }}>
                  <Badge tone="plum">{auth?.adminRole === 'finance' ? 'Moliya' : 'Bosh administrator'}</Badge>
                  <Badge>{me.followers} obunachi</Badge>
                </div>
              </div>
            </div>
          </Glass>

          <Glass pad={0}>
            <PanelHead title="Ma'lumotlar" />
            <div style={{ padding: 20, display: 'grid', gap: 14 }}>
              <Field label="Ko'rinadigan ism"><input className="input" value={form.name} maxLength={60} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
              <Field label="Username"><input className="input" value={form.username} maxLength={20} onChange={(e) => setForm({ ...form, username: e.target.value.replace(/[^a-zA-Z0-9_.]/g, '').toLowerCase() })} /></Field>
              <Field label="Bio"><textarea className="input" rows={3} value={form.bio} maxLength={160} onChange={(e) => setForm({ ...form, bio: e.target.value })} placeholder="Masalan: JoySpace jamoasi — savollaringizga javob beramiz" /></Field>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
                <span className="muted" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13 }}><Phone size={14} /> {auth?.phone ?? '—'}</span>
                <button className="btn btn-primary" disabled={!dirty || saving || form.name.trim().length < 2} onClick={save}>{saving ? 'Saqlanmoqda…' : 'Saqlash'}</button>
              </div>
            </div>
          </Glass>
          <Glass pad={0}>
            <PanelHead title="Parolni o'zgartirish" />
            <form style={{ padding: 20, display: 'grid', gap: 14 }} onSubmit={(e) => (e.preventDefault(), changePw())}>
              <Field label="Joriy parol"><input className="input" type="password" autoComplete="current-password" value={pw.cur} onChange={(e) => setPw({ ...pw, cur: e.target.value })} /></Field>
              <Field label="Yangi parol (kamida 6 belgi)"><input className="input" type="password" autoComplete="new-password" value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} /></Field>
              <Field label="Yangi parolni takrorlang"><input className="input" type="password" autoComplete="new-password" value={pw.again} onChange={(e) => setPw({ ...pw, again: e.target.value })} /></Field>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                <span style={{ color: 'var(--bad)', fontSize: 13 }}>{pw.again && pw.next !== pw.again ? 'Parollar mos emas' : ''}</span>
                <button className="btn btn-primary" type="submit" disabled={pwBusy || !pw.cur || pw.next.length < 6 || pw.next !== pw.again}>{pwBusy ? 'Saqlanmoqda…' : 'Parolni saqlash'}</button>
              </div>
            </form>
          </Glass>
        </div>

        <Glass pad={0}>
          <PanelHead title="Yangi storis" />
          <div style={{ padding: 20, display: 'grid', gap: 12 }}>
            <button onClick={() => storyIn.current?.click()} style={{ position: 'relative', aspectRatio: '9 / 14', maxHeight: 340, width: '100%', borderRadius: 14, overflow: 'hidden', background: draft.bg, color: '#fff', display: 'grid', placeItems: 'center', padding: 14 }}>
              {draft.image ? <img src={draft.image} alt="" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }} /> : <span style={{ display: 'grid', placeItems: 'center', gap: 6, fontWeight: 500 }}><ImagePlus size={24} />Rasm tanlash</span>}
              {!!draft.text && <span style={{ position: 'relative', fontWeight: 600, textAlign: 'center', textShadow: '0 1px 4px rgba(0,0,0,.4)' }}>{draft.text}</span>}
            </button>
            <input ref={storyIn} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) setDraft({ ...draft, image: await toJpeg(f, 1080) }); }} />
            <textarea className="input" rows={2} maxLength={300} value={draft.text} onChange={(e) => setDraft({ ...draft, text: e.target.value })} placeholder="Matn: yangilik, aksiya, e'lon…" />
            {!draft.image && (
              <div style={{ display: 'flex', gap: 8 }}>
                {BGS.map((x) => <button key={x} aria-label="Fon rangi" onClick={() => setDraft({ ...draft, bg: x })} style={{ width: 26, height: 26, borderRadius: 13, background: x, outline: draft.bg === x ? '2px solid var(--text)' : 'none', outlineOffset: 2 }} />)}
              </div>
            )}
            <div style={{ display: 'flex', gap: 8 }}>
              {draft.image && <button className="btn btn-ghost" onClick={() => setDraft({ ...draft, image: undefined })}>Rasmsiz</button>}
              <button className="btn btn-primary" style={{ flex: 1 }} disabled={posting || (!draft.image && !draft.text.trim())} onClick={post}>{posting ? 'Joylanmoqda…' : 'Joylash'}</button>
            </div>
          </div>
        </Glass>
      </div>

      <Glass pad={0}>
        <PanelHead title="Faol storislarim" sub={`${stories.length} ta`} />
        {stories.length === 0 ? <div className="muted" style={{ padding: 20, fontSize: 13.5 }}>Hozir faol storis yo'q.</div> : (
          <div style={{ padding: 20, display: 'flex', gap: 12, overflowX: 'auto' }}>
            {stories.map((x) => (
              <div key={x.id} style={{ position: 'relative', flex: '0 0 132px', height: 210, borderRadius: 12, overflow: 'hidden', background: x.bg, color: '#fff', display: 'grid', placeItems: 'center', padding: 10 }}>
                {x.image && <img src={media(x.image)} alt="" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }} />}
                {!!x.text && <span style={{ position: 'relative', fontSize: 13, fontWeight: 600, textAlign: 'center', textShadow: '0 1px 4px rgba(0,0,0,.4)' }}>{x.text}</span>}
                <span style={{ position: 'absolute', top: 8, left: 8, fontSize: 11, background: 'rgba(0,0,0,.4)', padding: '2px 6px', borderRadius: 6 }}>{hoursLeft(x.expiresAt)} soat</span>
                <div style={{ position: 'absolute', left: 8, right: 8, bottom: 8, display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: 'rgba(0,0,0,.45)', borderRadius: 8, padding: '4px 8px', fontSize: 12 }}>
                  <span style={{ display: 'inline-flex', gap: 4, alignItems: 'center' }}><Eye size={12} />{x.views ?? 0}</span>
                  <span style={{ display: 'inline-flex', gap: 4, alignItems: 'center' }}><Heart size={12} />{x.likes}</span>
                  <button title="O'chirish" onClick={() => remove(x.id)} style={{ color: '#fff', display: 'grid' }}><Trash2 size={13} /></button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Glass>
    </div>
  );
}
