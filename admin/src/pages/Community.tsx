import { Ban, Check, EyeOff, Flag, Gamepad2, MessagesSquare, Star, Trophy, Users } from 'lucide-react';
import { useMemo, useState } from 'react';
import { API, api, ago, dt, useApi } from '../api';
import { LineChart } from '../charts';
import { Badge, Button, Empty, ErrorNote, Field, Glass, KpiStrip, Modal, Page, PageHeader, PanelHead, Segmented, Skeleton, useToast } from '../ui';

interface Brief { userId: string; username: string; name: string; avatar?: string; stars: number; level: { name: string; index: number } }
interface Overview {
  users: number; active7: number; groups: number; directs: number; messages: number; posts: number; likes: number; games: number; gamePlays: number; stars: number; openReports: number;
  days: { day: string; messages: number; posts: number }[]; top: Brief[];
}
interface Group { id: string; name: string; emoji: string; color: string; description?: string; interest?: string; official: boolean; members: number; blocked: boolean; messages: number; owner: Brief | null; createdAt: string; lastAt?: string; activeGame: boolean }
interface Post { id: string; text: string; image?: string; at: string; user: Brief; likes: number; comments: unknown[]; hidden: boolean; reports: number }
interface Profile extends Brief { bio?: string; interests: string[]; followers: number; following: number; posts: number; blocked: boolean; demo: boolean; messages: number; createdAt: string }
interface Report { id: string; kind: string; targetId: string; reason: string; at: string; status: string; byUser: Brief }

type Tab = 'overview' | 'groups' | 'posts' | 'users' | 'reports';
const media = (p?: string) => (!p ? '' : p.startsWith('http') || p.startsWith('data:') ? p : API + p);
const levelTone = ['dim', 'plum', 'gold', 'ok', 'warn'];

function Who({ u }: { u: Brief }) {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
      {u.avatar ? <img src={media(u.avatar)} alt="" width={26} height={26} style={{ borderRadius: 13, objectFit: 'cover' }} /> : <span className="avatar" style={{ width: 26, height: 26, borderRadius: 13, background: 'var(--plum-soft)', color: 'var(--plum)', display: 'grid', placeItems: 'center', fontSize: 12, fontWeight: 600 }}>{u.name?.[0] ?? '?'}</span>}
      <span style={{ minWidth: 0 }}>
        <span style={{ fontWeight: 500 }}>{u.name}</span> <span className="dim" style={{ fontSize: 12.5 }}>@{u.username}</span>
      </span>
    </span>
  );
}

function GameModal({ group, onClose }: { group: Group | null; onClose: () => void }) {
  const [question, setQuestion] = useState('');
  const [options, setOptions] = useState(['', '', '', '']);
  const [answer, setAnswer] = useState(0);
  const [reward, setReward] = useState(40);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const custom = question.trim().length > 0;
  const valid = !custom || (question.trim().length >= 5 && options.filter((o) => o.trim()).length >= 2 && options[answer]?.trim());
  const start = async () => {
    if (!group) return;
    setBusy(true);
    try {
      await api(`/social/admin/groups/${group.id}/games`, { method: 'POST', body: { reward, ...(custom ? { question: question.trim(), options: options.map((o) => o.trim()).filter(Boolean), answer } : {}) } });
      toast(`O'yin boshlandi: ${group.name}`);
      setQuestion('');
      setOptions(['', '', '', '']);
      onClose();
    } catch (e) {
      toast((e as Error).message, 'bad');
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal open={!!group} onClose={onClose} title={`Viktorina: ${group?.name ?? ''}`}>
      <p className="muted" style={{ fontSize: 13.5, marginTop: -6, marginBottom: 16 }}>Savolni bo'sh qoldirsangiz, savollar bankidan tasodifiy tanlanadi. Birinchi to'g'ri javob — 2x, top-3 — 1.5x mukofot.</p>
      <Field label="Savol (ixtiyoriy)">
        <input className="input" value={question} maxLength={200} onChange={(e) => setQuestion(e.target.value)} placeholder="Masalan: Python'da ro'yxat qanday belgilanadi?" />
      </Field>
      {custom && (
        <Field label="Variantlar — to'g'risini belgilang">
          <div style={{ display: 'grid', gap: 8 }}>
            {options.map((o, i) => (
              <div key={i} style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <input type="radio" name="ans" checked={answer === i} onChange={() => setAnswer(i)} aria-label={`${i + 1}-variant to'g'ri`} />
                <input className="input" value={o} maxLength={80} onChange={(e) => setOptions(options.map((x, j) => (j === i ? e.target.value : x)))} placeholder={`${i + 1}-variant`} />
              </div>
            ))}
          </div>
        </Field>
      )}
      <Field label="Mukofot (yulduz va coin, 1–500)">
        <input className="input num" type="number" min={1} max={500} value={reward} onChange={(e) => setReward(Math.max(1, Math.min(500, Number(e.target.value) || 1)))} style={{ width: 140 }} />
      </Field>
      <div className="form-foot">
        <Button kind="ghost" onClick={onClose}>Bekor</Button>
        <Button icon={Gamepad2} loading={busy} disabled={!valid} onClick={start}>Boshlash</Button>
      </div>
    </Modal>
  );
}

function OverviewTab() {
  const o = useApi<Overview>('/social/admin/overview', 15000);
  if (o.error) return <ErrorNote text={o.error} />;
  if (!o.data) return <Skeleton h={320} />;
  const d = o.data;
  const label = (day: string) => `${Number(day.slice(8))}.${day.slice(5, 7)}`;
  return (
    <>
      <KpiStrip items={[
        { icon: Users, label: 'Profillar', value: d.users.toLocaleString('ru-RU'), foot: `7 kunda faol: ${d.active7}` },
        { icon: MessagesSquare, label: 'Xabarlar', value: d.messages.toLocaleString('ru-RU'), foot: `${d.groups} guruh · ${d.directs} shaxsiy`, spark: d.days.map((x) => x.messages) },
        { icon: Star, label: 'Postlar / layklar', value: `${d.posts} / ${d.likes}`, spark: d.days.map((x) => x.posts) },
        { icon: Gamepad2, label: "O'yinlar", value: d.games, foot: `${d.gamePlays} ta javob` },
        { icon: Flag, label: 'Ochiq shikoyatlar', value: d.openReports, delta: d.openReports ? { text: 'ko\'rib chiqing', good: false } : { text: 'toza', good: true } },
      ]} />
      <div className="g-2" style={{ gridTemplateColumns: 'minmax(0, 1.6fr) minmax(0, 1fr)' }}>
        <Glass pad={0}>
          <PanelHead title="Xabarlar, 14 kun" sub="Guruh va shaxsiy chatlar (tizim xabarlarisiz)" />
          <div style={{ padding: 16 }}><LineChart data={d.days.map((x) => ({ label: label(x.day), value: x.messages }))} unit="xabar" /></div>
        </Glass>
        <Glass pad={0}>
          <PanelHead title="Reyting" sub={`Jami ${d.stars.toLocaleString('ru-RU')} ⭐ (namuna profillarsiz)`} right={<Trophy size={16} className="dim" />} />
          <table className="t">
            <tbody>
              {d.top.map((u, i) => (
                <tr key={u.userId}>
                  <td className="num dim" style={{ width: 36 }}>{i + 1}</td>
                  <td><Who u={u} /></td>
                  <td><Badge tone={levelTone[u.level.index] ?? 'dim'}>{u.level.name}</Badge></td>
                  <td className="r num" style={{ fontWeight: 600 }}>{u.stars.toLocaleString('ru-RU')} ⭐</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!d.top.length && <Empty text="Hali faollik yo'q" />}
        </Glass>
      </div>
    </>
  );
}

function GroupsTab() {
  const g = useApi<Group[]>('/social/admin/groups', 15000);
  const [game, setGame] = useState<Group | null>(null);
  const [q, setQ] = useState('');
  const toast = useToast();
  const patch = async (x: Group, body: object, msg: string) => {
    try {
      await api(`/social/admin/groups/${x.id}`, { method: 'PATCH', body });
      toast(msg);
      g.reload();
    } catch (e) {
      toast((e as Error).message, 'bad');
    }
  };
  const rows = (g.data ?? []).filter((x) => !q || `${x.name} ${x.interest ?? ''}`.toLowerCase().includes(q.toLowerCase())).sort((a, b) => b.members - a.members);
  return (
    <Glass pad={0} style={{ overflow: 'hidden' }}>
      <PanelHead title="Guruhlar" sub="Rasmiy guruhlar qiziqish bo'yicha avtomatik tavsiya qilinadi" right={<input className="input" placeholder="Qidirish" value={q} onChange={(e) => setQ(e.target.value)} style={{ width: 220, height: 34 }} aria-label="Guruh qidirish" />} />
      <table className="t">
        <thead><tr><th>Guruh</th><th>Egasi</th><th className="r">A'zolar</th><th className="r">Xabarlar</th><th>Oxirgi</th><th>Holat</th><th className="r">Amallar</th></tr></thead>
        <tbody>
          {rows.map((x) => (
            <tr key={x.id}>
              <td>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
                  <span style={{ width: 30, height: 30, borderRadius: 9, background: x.color + '22', display: 'grid', placeItems: 'center', fontSize: 16 }}>{x.emoji}</span>
                  <span><span style={{ fontWeight: 500 }}>{x.name}</span>{x.interest && <span className="dim" style={{ fontSize: 12.5 }}> · {x.interest}</span>}</span>
                </span>
              </td>
              <td className="muted">{x.owner ? '@' + x.owner.username : 'Joyla'}</td>
              <td className="r num">{x.members}</td>
              <td className="r num">{x.messages}</td>
              <td className="muted num" style={{ fontSize: 13 }}>{x.lastAt ? ago(x.lastAt) : '—'}</td>
              <td style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {x.official && <Badge tone="plum">Rasmiy</Badge>}
                {x.blocked ? <Badge tone="bad">Bloklangan</Badge> : <Badge tone="ok" dot>Faol</Badge>}
                {x.activeGame && <Badge tone="gold">O'yin</Badge>}
              </td>
              <td className="r" style={{ whiteSpace: 'nowrap' }}>
                <span style={{ display: 'inline-flex', gap: 6 }}>
                  <Button small kind="ghost" icon={Gamepad2} disabled={x.blocked || x.activeGame} onClick={() => setGame(x)}>O'yin</Button>
                  <Button small kind="ghost" onClick={() => patch(x, { official: !x.official }, x.official ? 'Rasmiy belgisi olindi' : 'Rasmiy qilindi')}>{x.official ? 'Oddiy' : 'Rasmiy'}</Button>
                  <Button small kind={x.blocked ? 'ghost' : 'danger'} icon={x.blocked ? Check : Ban} onClick={() => patch(x, { blocked: !x.blocked }, x.blocked ? 'Guruh ochildi' : 'Guruh bloklandi')}>{x.blocked ? 'Ochish' : 'Bloklash'}</Button>
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {!g.data && <div style={{ padding: 20 }}><Skeleton h={240} /></div>}
      {g.data && !rows.length && <Empty text="Guruh topilmadi" />}
      <GameModal group={game} onClose={() => { setGame(null); g.reload(); }} />
    </Glass>
  );
}

function PostsTab() {
  const p = useApi<Post[]>('/social/admin/posts', 15000);
  const [only, setOnly] = useState<'all' | 'reported' | 'hidden'>('all');
  const toast = useToast();
  const toggle = async (x: Post) => {
    try {
      await api(`/social/admin/posts/${x.id}`, { method: 'PATCH', body: { hidden: !x.hidden } });
      toast(x.hidden ? 'Post qaytarildi' : 'Post yashirildi');
      p.reload();
    } catch (e) {
      toast((e as Error).message, 'bad');
    }
  };
  const rows = (p.data ?? []).filter((x) => (only === 'reported' ? x.reports > 0 : only === 'hidden' ? x.hidden : true));
  return (
    <Glass pad={0} style={{ overflow: 'hidden' }}>
      <PanelHead title="Lenta postlari" sub="Oxirgi 200 ta" right={<Segmented value={only} onChange={setOnly} items={[['all', 'Hammasi'], ['reported', 'Shikoyat bor'], ['hidden', 'Yashirilgan']]} />} />
      <table className="t">
        <thead><tr><th>Muallif</th><th>Post</th><th className="r">❤️</th><th className="r">Izoh</th><th className="r">Shikoyat</th><th>Vaqt</th><th className="r" /></tr></thead>
        <tbody>
          {rows.map((x) => (
            <tr key={x.id} style={x.hidden ? { opacity: 0.55 } : undefined}>
              <td><Who u={x.user} /></td>
              <td style={{ maxWidth: 420 }}>
                <span style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                  {x.image && <img src={media(x.image)} alt="" width={44} height={44} style={{ borderRadius: 8, objectFit: 'cover', flexShrink: 0 }} />}
                  <span style={{ display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden', fontSize: 13.5 }}>{x.text || <span className="dim">(rasm)</span>}</span>
                </span>
              </td>
              <td className="r num">{x.likes}</td>
              <td className="r num">{x.comments.length}</td>
              <td className="r num">{x.reports ? <Badge tone="bad">{x.reports}</Badge> : <span className="dim">0</span>}</td>
              <td className="muted num" style={{ fontSize: 13, whiteSpace: 'nowrap' }}>{dt(x.at)}</td>
              <td className="r"><Button small kind={x.hidden ? 'ghost' : 'danger'} icon={x.hidden ? Check : EyeOff} onClick={() => toggle(x)}>{x.hidden ? 'Qaytarish' : 'Yashirish'}</Button></td>
            </tr>
          ))}
        </tbody>
      </table>
      {!p.data && <div style={{ padding: 20 }}><Skeleton h={240} /></div>}
      {p.data && !rows.length && <Empty text="Post yo'q" />}
    </Glass>
  );
}

function UsersTab() {
  const u = useApi<Profile[]>('/social/admin/users', 20000);
  const [q, setQ] = useState('');
  const [hideDemo, setHideDemo] = useState(true);
  const toast = useToast();
  const patch = async (x: Profile, body: object, msg: string) => {
    try {
      await api(`/social/admin/users/${x.userId}`, { method: 'PATCH', body });
      toast(msg);
      u.reload();
    } catch (e) {
      toast((e as Error).message, 'bad');
    }
  };
  const rows = (u.data ?? []).filter((x) => (!hideDemo || !x.demo) && (!q || `${x.name} ${x.username}`.toLowerCase().includes(q.toLowerCase())));
  return (
    <Glass pad={0} style={{ overflow: 'hidden' }}>
      <PanelHead title="Profillar" sub="Yulduz bo'yicha tartiblangan"
        right={
          <span style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
            <label className="muted" style={{ display: 'flex', gap: 6, alignItems: 'center', fontSize: 13 }}><input type="checkbox" checked={hideDemo} onChange={(e) => setHideDemo(e.target.checked)} /> Namuna profillarsiz</label>
            <input className="input" placeholder="Ism yoki @username" value={q} onChange={(e) => setQ(e.target.value)} style={{ width: 220, height: 34 }} aria-label="Profil qidirish" />
          </span>
        } />
      <table className="t">
        <thead><tr><th>Foydalanuvchi</th><th>Daraja</th><th className="r">⭐</th><th className="r">Obunachi</th><th className="r">Post</th><th className="r">Xabar</th><th>Qiziqishlar</th><th className="r">Amallar</th></tr></thead>
        <tbody>
          {rows.map((x) => (
            <tr key={x.userId} style={x.blocked ? { opacity: 0.6 } : undefined}>
              <td><Who u={x} /> {x.demo && <Badge>namuna</Badge>}</td>
              <td><Badge tone={levelTone[x.level.index] ?? 'dim'}>{x.level.name}</Badge></td>
              <td className="r num" style={{ fontWeight: 600 }}>{x.stars.toLocaleString('ru-RU')}</td>
              <td className="r num">{x.followers}</td>
              <td className="r num">{x.posts}</td>
              <td className="r num">{x.messages}</td>
              <td className="muted" style={{ fontSize: 12.5, maxWidth: 200, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{x.interests.join(', ') || '—'}</td>
              <td className="r" style={{ whiteSpace: 'nowrap' }}>
                <span style={{ display: 'inline-flex', gap: 6 }}>
                  <Button small kind="ghost" icon={Star} onClick={() => patch(x, { stars: 50 }, `+50 ⭐ @${x.username}`)}>+50</Button>
                  <Button small kind={x.blocked ? 'ghost' : 'danger'} icon={x.blocked ? Check : Ban} onClick={() => { if (x.blocked || confirm(`@${x.username} cheklansinmi? Xabar va post yoza olmaydi.`)) patch(x, { blocked: !x.blocked }, x.blocked ? 'Cheklov olindi' : 'Foydalanuvchi cheklandi'); }}>{x.blocked ? 'Ochish' : 'Cheklash'}</Button>
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {!u.data && <div style={{ padding: 20 }}><Skeleton h={240} /></div>}
      {u.data && !rows.length && <Empty text="Profil topilmadi" />}
    </Glass>
  );
}

function ReportsTab({ onChange }: { onChange: () => void }) {
  const r = useApi<Report[]>('/social/admin/reports', 10000);
  const [open, setOpen] = useState(true);
  const toast = useToast();
  const close = async (x: Report) => {
    try {
      await api(`/social/admin/reports/${x.id}`, { method: 'PATCH', body: {} });
      toast('Shikoyat yopildi');
      r.reload();
      onChange();
    } catch (e) {
      toast((e as Error).message, 'bad');
    }
  };
  const rows = (r.data ?? []).filter((x) => !open || x.status === 'open');
  const kind: Record<string, string> = { post: 'Post', message: 'Xabar', user: 'Foydalanuvchi', chat: 'Guruh' };
  return (
    <Glass pad={0} style={{ overflow: 'hidden' }}>
      <PanelHead title="Shikoyatlar" sub="Postni yashirish yoki foydalanuvchini cheklash — tegishli bo'limlarda" right={<Segmented value={open ? 'open' : 'all'} onChange={(k) => setOpen(k === 'open')} items={[['open', 'Ochiq'], ['all', 'Hammasi']]} />} />
      <table className="t">
        <thead><tr><th>Vaqt</th><th>Turi</th><th>Sabab</th><th>Kim</th><th>Obyekt</th><th>Holat</th><th className="r" /></tr></thead>
        <tbody>
          {rows.map((x) => (
            <tr key={x.id}>
              <td className="muted num" style={{ whiteSpace: 'nowrap', fontSize: 13 }}>{dt(x.at)}</td>
              <td><Badge tone="warn">{kind[x.kind] ?? x.kind}</Badge></td>
              <td style={{ maxWidth: 320 }}>{x.reason || <span className="dim">—</span>}</td>
              <td><Who u={x.byUser} /></td>
              <td className="dim num" style={{ fontSize: 12.5 }}>{x.targetId}</td>
              <td>{x.status === 'open' ? <Badge tone="bad" dot>Ochiq</Badge> : <Badge>Yopilgan</Badge>}</td>
              <td className="r">{x.status === 'open' && <Button small kind="ghost" icon={Check} onClick={() => close(x)}>Yopish</Button>}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {!r.data && <div style={{ padding: 20 }}><Skeleton h={160} /></div>}
      {r.data && !rows.length && <Empty text={open ? 'Ochiq shikoyat yo\'q' : 'Shikoyat yo\'q'} />}
    </Glass>
  );
}

export function Community() {
  const [tab, setTab] = useState<Tab>('overview');
  const o = useApi<Overview>('/social/admin/overview', 20000);
  const reports = o.data?.openReports ?? 0;
  const items = useMemo<[Tab, React.ReactNode][]>(() => [
    ['overview', 'Umumiy'], ['groups', 'Guruhlar'], ['posts', 'Lenta'], ['users', 'Profillar'],
    ['reports', reports ? `Shikoyatlar · ${reports}` : 'Shikoyatlar'],
  ], [reports]);
  return (
    <Page>
      <PageHeader title="Hamjamiyat" sub="Qiziqish guruhlari, lenta, o'yinlar va moderatsiya" right={<Segmented value={tab} onChange={setTab} items={items} />} />
      {tab === 'overview' && <OverviewTab />}
      {tab === 'groups' && <GroupsTab />}
      {tab === 'posts' && <PostsTab />}
      {tab === 'users' && <UsersTab />}
      {tab === 'reports' && <ReportsTab onChange={o.reload} />}
    </Page>
  );
}
