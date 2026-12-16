import { Send } from 'lucide-react';
import { useState } from 'react';
import { api, dt, useApi } from '../api';
import { Button, Empty, Field, Glass, Page, PageHeader, PanelHead, Segmented, Skeleton, useToast } from '../ui';

interface Broadcast { id: string; at: string; title: string; body: string; audience: string; recipients: number | null }
interface User { id: string; status: string }
interface Money { abonement: { status: string; end: string } | null }
type Audience = 'all' | 'ab' | 'noab';
const audienceName: Record<string, string> = { all: 'Barcha mijozlar', ab: 'Abonementi borlar', noab: 'Abonementi yo\'qlar', one: 'Bitta mijoz' };

export function Messages() {
  const sent = useApi<Broadcast[]>('/notify/admin/broadcasts');
  const users = useApi<User[]>('/auth/admin/users?role=client');
  const money = useApi<Record<string, Money>>('/payment/admin/clients');
  const [audience, setAudience] = useState<Audience>('all');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  const toast = useToast();

  const active = (id: string) => {
    const a = money.data?.[id]?.abonement;
    return !!a && a.status === 'active' && +new Date(a.end) > Date.now();
  };
  const all = (users.data ?? []).filter((u) => u.status === 'active');
  const target = audience === 'all' ? all : all.filter((u) => (audience === 'ab' ? active(u.id) : !active(u.id)));

  const send = async () => {
    if (!confirm(`${target.length} ta mijozga yuborilsinmi?`)) return;
    setBusy(true);
    try {
      await api('/notify/admin/broadcast', { method: 'POST', body: { title, body, audience, userIds: audience === 'all' ? undefined : target.map((u) => u.id) } });
      toast(`Yuborildi: ${target.length} ta mijoz`);
      setTitle('');
      setBody('');
      sent.reload();
    } catch (e) {
      toast((e as Error).message, 'bad');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Page>
      <PageHeader title="Xabarlar" />
      <div className="g-2">
        <Glass>
          <form onSubmit={(e) => { e.preventDefault(); send(); }}>
            <Field label="Kimga">
              <div><Segmented<Audience> value={audience} onChange={setAudience} items={[['all', 'Hammaga'], ['ab', 'Abonementi borlar'], ['noab', 'Abonementi yo\'qlar']]} /></div>
            </Field>
            <Field label="Sarlavha">
              <input className="input" value={title} maxLength={80} onChange={(e) => setTitle(e.target.value)} placeholder="Masalan: Chilonzorda yangi coworking ochildi" />
            </Field>
            <Field label="Matn">
              <textarea className="input" rows={5} value={body} maxLength={400} onChange={(e) => setBody(e.target.value)} placeholder="Qisqa va aniq: nima o'zgardi va mijoz nima qilishi kerak." style={{ resize: 'vertical' }} />
            </Field>
            <div className="form-foot">
              <span className="muted num" style={{ fontSize: 13 }}>{users.data && money.data ? `${target.length} ta mijozga boradi` : 'Hisoblanmoqda…'} · {body.length}/400</span>
              <Button type="submit" icon={Send} loading={busy} disabled={title.trim().length < 3 || body.trim().length < 3 || !target.length}>Yuborish</Button>
            </div>
          </form>
        </Glass>
        <Glass pad={0} style={{ overflow: 'hidden' }}>
          <PanelHead title="Yuborilganlar" sub={sent.data ? `${sent.data.length} ta xabar` : undefined} />
          {sent.data ? (sent.data.length ? (
            <table className="t">
              <tbody>
                {sent.data.map((m) => (
                  <tr key={m.id}>
                    <td>
                      <div style={{ fontWeight: 500 }}>{m.title}</div>
                      <div className="muted" style={{ fontSize: 12.5, maxWidth: 420 }}>{m.body}</div>
                    </td>
                    <td className="muted" style={{ whiteSpace: 'nowrap', fontSize: 12.5 }}>{audienceName[m.audience] ?? m.audience}{m.recipients != null ? ` · ${m.recipients}` : ''}</td>
                    <td className="r muted num" style={{ whiteSpace: 'nowrap' }}>{dt(m.at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : <Empty text="Hali xabar yuborilmagan" />) : <div style={{ padding: 20 }}><Skeleton h={160} /></div>}
        </Glass>
      </div>
    </Page>
  );
}
