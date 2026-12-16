import { Coins as CoinsIcon, Gift, TrendingDown, TrendingUp, Wallet } from 'lucide-react';
import { useMemo, useState } from 'react';
import { api, dt, som, useApi } from '../api';
import { Badge, Button, Empty, ErrorNote, Field, Glass, KpiStrip, Modal, Page, PageHeader, PanelHead, Skeleton, useToast } from '../ui';

interface Economy {
  value: number; holders: number; balance: number; earned: number; spent: number;
  top: { userId: string; balance: number; earned: number; spent: number }[];
  recent: { id: string; userId: string; at: string; amount: number; type: string; reason: string; ref?: string }[];
}
interface Client { id: string; name: string; phone: string; status: string }

const kindName: Record<string, [string, string]> = {
  earn: ['Topildi', 'ok'],
  spend: ['Sarflandi', 'plum'],
  hold: ['Band', 'warn'],
  refund: ['Qaytdi', 'gold'],
  release: ['Bo\'shatildi', 'gold'],
  adjust: ['Tuzatish', 'bad'],
};

function GrantModal({ open, onClose, clients, preset, done }: { open: boolean; onClose: () => void; clients: Client[]; preset?: string; done: () => void }) {
  const [q, setQ] = useState('');
  const [userId, setUserId] = useState<string | null>(preset ?? null);
  const [amount, setAmount] = useState(100);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const found = q.trim().length >= 2 ? clients.filter((c) => `${c.name} ${c.phone}`.toLowerCase().includes(q.toLowerCase())).slice(0, 6) : [];
  const who = clients.find((c) => c.id === (userId ?? preset));
  const submit = async () => {
    if (!who) return;
    setBusy(true);
    try {
      await api(`/payment/admin/coins/${who.id}`, { method: 'POST', body: { amount, reason } });
      toast(`${amount > 0 ? '+' : ''}${amount} coin — ${who.name}`);
      setReason('');
      setQ('');
      setUserId(null);
      done();
      onClose();
    } catch (e) {
      toast((e as Error).message, 'bad');
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal open={open} onClose={onClose} title="Coin berish yoki olish">
      {!who ? (
        <Field label="Mijoz">
          <input className="input" autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ism yoki telefon" />
          {found.length > 0 && (
            <div className="glass" style={{ padding: 4, marginTop: 6 }}>
              {found.map((c) => (
                <button key={c.id} type="button" className="nav-item" onClick={() => setUserId(c.id)} style={{ width: '100%' }}>
                  <span style={{ fontWeight: 500 }}>{c.name}</span><span className="dim num" style={{ marginLeft: 'auto', fontSize: 12.5 }}>{c.phone}</span>
                </button>
              ))}
            </div>
          )}
        </Field>
      ) : (
        <Field label="Mijoz">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '8px 12px', border: '1px solid var(--line)', borderRadius: 8 }}>
            <span><span style={{ fontWeight: 500 }}>{who.name}</span> <span className="dim num">{who.phone}</span></span>
            {!preset && <Button small kind="ghost" onClick={() => setUserId(null)}>O'zgartirish</Button>}
          </div>
        </Field>
      )}
      <Field label="Miqdor (manfiy — olib qo'yish)">
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <input className="input num" type="number" value={amount} onChange={(e) => setAmount(Math.trunc(Number(e.target.value) || 0))} style={{ width: 140 }} />
          {[50, 100, 300, 1000].map((n) => <Button key={n} small kind="ghost" onClick={() => setAmount(n)}>{n}</Button>)}
          <span className="dim num" style={{ marginLeft: 'auto', fontSize: 13 }}>≈ {som(Math.abs(amount) * 500)}</span>
        </div>
      </Field>
      <Field label="Sabab (mijozga ko'rinadi)">
        <input className="input" value={reason} maxLength={80} onChange={(e) => setReason(e.target.value)} placeholder="Masalan: Hakaton g'olibi" />
      </Field>
      <div className="form-foot">
        <Button kind="ghost" onClick={onClose}>Bekor</Button>
        <Button icon={Gift} loading={busy} disabled={!who || !amount || reason.trim().length < 3} onClick={submit}>Tasdiqlash</Button>
      </div>
    </Modal>
  );
}

export function Coins() {
  const e = useApi<Economy>('/payment/admin/coins', 15000);
  const users = useApi<Client[]>('/auth/admin/users?role=client');
  const [grant, setGrant] = useState<{ open: boolean; userId?: string }>({ open: false });
  const byId = useMemo(() => new Map((users.data ?? []).map((u) => [u.id, u])), [users.data]);
  const name = (id: string) => byId.get(id)?.name ?? id;

  if (e.error) return <Page><PageHeader title="Coinlar" /><ErrorNote text={e.error} /></Page>;
  const d = e.data;
  return (
    <Page>
      <PageHeader title="Coinlar" sub="Faollik uchun beriladi; bepul kirish va abonementning 30% gacha qismiga sarflanadi. 1 coin = 500 so'm" right={<Button icon={Gift} onClick={() => setGrant({ open: true })}>Coin berish</Button>} />
      {!d ? <Skeleton h={320} /> : (
        <>
          <KpiStrip items={[
            { icon: Wallet, label: 'Muomalada', value: d.balance.toLocaleString('ru-RU'), foot: `≈ ${som(d.balance * d.value)} majburiyat` },
            { icon: TrendingUp, label: 'Jami berilgan', value: d.earned.toLocaleString('ru-RU') },
            { icon: TrendingDown, label: 'Jami sarflangan', value: d.spent.toLocaleString('ru-RU'), foot: d.earned ? `${Math.round((d.spent / d.earned) * 100)}% ishlatilgan` : undefined },
            { icon: CoinsIcon, label: 'Egalari', value: d.holders },
          ]} />
          <div className="g-2">
            <Glass pad={0} style={{ overflow: 'hidden' }}>
              <PanelHead title="Eng faol mijozlar" sub="Topgan coin bo'yicha" />
              <table className="t">
                <thead><tr><th>Mijoz</th><th className="r">Balans</th><th className="r">Topgan</th><th className="r">Sarflagan</th><th className="r" /></tr></thead>
                <tbody>
                  {d.top.map((t) => (
                    <tr key={t.userId}>
                      <td><span style={{ fontWeight: 500 }}>{name(t.userId)}</span> <span className="dim num" style={{ fontSize: 12.5 }}>{byId.get(t.userId)?.phone ?? ''}</span></td>
                      <td className="r num" style={{ fontWeight: 600 }}>{t.balance.toLocaleString('ru-RU')}</td>
                      <td className="r num">{t.earned.toLocaleString('ru-RU')}</td>
                      <td className="r num">{t.spent.toLocaleString('ru-RU')}</td>
                      <td className="r"><Button small kind="ghost" onClick={() => setGrant({ open: true, userId: t.userId })}>±</Button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {!d.top.length && <Empty text="Hali coin berilmagan" />}
            </Glass>
            <Glass pad={0} style={{ overflow: 'hidden' }}>
              <PanelHead title="Oxirgi harakatlar" sub="60 ta" />
              <table className="t">
                <thead><tr><th>Vaqt</th><th>Mijoz</th><th>Turi</th><th>Sabab</th><th className="r">Coin</th></tr></thead>
                <tbody>
                  {d.recent.map((r, i) => {
                    const k = kindName[r.type] ?? [r.type, 'dim'];
                    return (
                      <tr key={r.id ?? i}>
                        <td className="muted num" style={{ whiteSpace: 'nowrap', fontSize: 13 }}>{dt(r.at)}</td>
                        <td style={{ whiteSpace: 'nowrap' }}>{name(r.userId)}</td>
                        <td><Badge tone={k[1]}>{k[0]}</Badge></td>
                        <td className="muted" style={{ fontSize: 13, maxWidth: 220, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.reason}</td>
                        <td className="r num" style={{ fontWeight: 600, color: r.amount > 0 ? 'var(--ok)' : 'var(--text)' }}>{r.amount > 0 ? '+' : ''}{r.amount}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {!d.recent.length && <Empty text="Harakat yo'q" />}
            </Glass>
          </div>
        </>
      )}
      <GrantModal key={grant.userId ?? 'new'} open={grant.open} preset={grant.userId} clients={users.data ?? []} onClose={() => setGrant({ open: false })} done={e.reload} />
    </Page>
  );
}
