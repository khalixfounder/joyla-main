import { Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { api, som, useApi } from '../api';
import { Badge, Button, Empty, Glass, Page, PageHeader, PanelHead, Skeleton, useToast } from '../ui';

interface Tier { id: string; name: string; monthPrice: number; credits: number }
interface Duration { months: number; discount: number; freezeDays: number; guests: number; installment: boolean }
interface Promo { code: string; pct: number; uses: number; revenue: number }
interface Finance { byTier: Record<string, number> }

export function Plans() {
  const p = useApi<{ tiers: Tier[]; durations: Duration[] }>('/payment/admin/plans');
  const fin = useApi<Finance>('/payment/admin/finance');
  const promos = useApi<Promo[]>('/payment/admin/promos');
  const [draft, setDraft] = useState<Record<string, { monthPrice: string; credits: string }>>({});
  const [code, setCode] = useState('');
  const [pct, setPct] = useState('10');
  const toast = useToast();

  const save = async (t: Tier) => {
    const d = draft[t.id];
    try {
      await api(`/payment/admin/plans/${t.id}`, { method: 'PATCH', body: { monthPrice: Number(d.monthPrice), credits: Number(d.credits) } });
      toast(`${t.name} saqlandi — yangi xaridlarga qo'llanadi`);
      setDraft(({ [t.id]: _, ...rest }) => rest);
      p.reload();
    } catch (e) {
      toast((e as Error).message, 'bad');
    }
  };
  const addPromo = async () => {
    try {
      await api('/payment/admin/promos', { method: 'POST', body: { code, pct: Number(pct) } });
      toast(`${code.toUpperCase()} yaratildi — ilovada darhol ishlaydi`);
      setCode('');
      promos.reload();
    } catch (e) {
      toast((e as Error).message, 'bad');
    }
  };
  const delPromo = async (c: string) => {
    if (!confirm(`${c} o'chirilsinmi? Yangi xaridlarda ishlamay qoladi.`)) return;
    try {
      await api(`/payment/admin/promos/${c}`, { method: 'DELETE' });
      toast(`${c} o'chirildi`);
      promos.reload();
    } catch (e) {
      toast((e as Error).message, 'bad');
    }
  };

  return (
    <Page>
      <PageHeader title="Tariflar va promo kodlar" />

      <Glass pad={0} style={{ overflow: 'hidden' }}>
        <PanelHead title="Tariflar" sub="Oylik narx va har 30 kunda beriladigan kredit" />
        {p.data ? (
          <table className="t">
            <thead><tr><th>Tarif</th><th>Oylik narx, so'm</th><th>Kredit / oy</th><th className="r">1 kredit narxi</th><th className="r">Sotilgan</th><th /></tr></thead>
            <tbody>
              {p.data.tiers.map((t) => {
                const d = draft[t.id];
                const price = Number(d?.monthPrice ?? t.monthPrice);
                const cr = Number(d?.credits ?? t.credits);
                return (
                  <tr key={t.id}>
                    <td style={{ fontWeight: 600 }}>{t.name}</td>
                    <td><input className="input num" style={{ width: 150 }} inputMode="numeric" value={d?.monthPrice ?? t.monthPrice} onChange={(e) => setDraft({ ...draft, [t.id]: { monthPrice: e.target.value.replace(/\D/g, ''), credits: d?.credits ?? String(t.credits) } })} aria-label={`${t.name} narxi`} /></td>
                    <td><input className="input num" style={{ width: 90 }} inputMode="numeric" value={d?.credits ?? t.credits} onChange={(e) => setDraft({ ...draft, [t.id]: { credits: e.target.value.replace(/\D/g, ''), monthPrice: d?.monthPrice ?? String(t.monthPrice) } })} aria-label={`${t.name} kreditlari`} /></td>
                    <td className="r num">{cr ? som(price / cr) : '—'}</td>
                    <td className="r num">{fin.data?.byTier[t.id] ?? 0}</td>
                    <td className="r">{d && <Button small onClick={() => save(t)}>Saqlash</Button>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        ) : <div style={{ padding: 20 }}><Skeleton h={140} /></div>}
      </Glass>

      <div className="g-2">
        <Glass pad={0} style={{ overflow: 'hidden' }}>
          <PanelHead title="Muddatlar" sub="Uzoqroq muddat — kattaroq chegirma va imtiyozlar" />
          {p.data ? (
            <table className="t">
              <thead><tr><th>Muddat</th><th className="r">Chegirma</th><th className="r">Muzlatish</th><th className="r">Mehmon</th><th>Bo'lib to'lash</th></tr></thead>
              <tbody>
                {p.data.durations.map((d) => (
                  <tr key={d.months}>
                    <td className="num" style={{ fontWeight: 500 }}>{d.months} oy</td>
                    <td className="r num">{d.discount ? `−${Math.round(d.discount * 100)}%` : <span className="dim">—</span>}</td>
                    <td className="r num">{d.freezeDays ? `${d.freezeDays} kun` : <span className="dim">—</span>}</td>
                    <td className="r num">{d.guests || <span className="dim">—</span>}</td>
                    <td>{d.installment ? <Badge tone="ok">Mumkin</Badge> : <span className="dim">Yo'q</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : <div style={{ padding: 20 }}><Skeleton h={160} /></div>}
        </Glass>

        <Glass pad={0} style={{ overflow: 'hidden' }}>
          <PanelHead title="Promo kodlar" sub="Abonement xaridida chegirma beradi" />
          <form onSubmit={(e) => { e.preventDefault(); addPromo(); }} style={{ display: 'flex', gap: 8, padding: '14px 20px', borderBottom: '1px solid var(--line)', alignItems: 'center' }}>
            <input className="input" placeholder="Kod, masalan BAHOR25" value={code} onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 16))} aria-label="Promo kod" />
            <select className="input" value={pct} onChange={(e) => setPct(e.target.value)} style={{ width: 96 }} aria-label="Chegirma foizi">
              {[5, 10, 15, 20, 25, 30, 40, 50].map((x) => <option key={x} value={x}>−{x}%</option>)}
            </select>
            <Button type="submit" icon={Plus} disabled={code.length < 3}>Yaratish</Button>
          </form>
          {promos.data ? (promos.data.length ? (
            <table className="t">
              <thead><tr><th>Kod</th><th className="r">Chegirma</th><th className="r">Ishlatilgan</th><th className="r">Tushum</th><th /></tr></thead>
              <tbody>
                {promos.data.map((x) => (
                  <tr key={x.code}>
                    <td style={{ fontWeight: 600, letterSpacing: '0.02em' }}>{x.code}</td>
                    <td className="r num">−{x.pct}%</td>
                    <td className="r num">{x.uses} marta</td>
                    <td className="r num">{som(x.revenue)}</td>
                    <td className="r"><button className="icon-btn" style={{ display: 'inline-grid' }} title="O'chirish" aria-label={`${x.code} ni o'chirish`} onClick={() => delPromo(x.code)}><Trash2 size={15} /></button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : <Empty text="Promo kod yo'q. Yuqorida yarating." />) : <div style={{ padding: 20 }}><Skeleton h={120} /></div>}
          <div className="muted" style={{ fontSize: 12.5, padding: '10px 20px 14px', borderTop: '1px solid var(--line)' }}>Mijozlarning shaxsiy taklif kodlari (JOY-XXXX) avtomatik ishlaydi: −10%.</div>
        </Glass>
      </div>
    </Page>
  );
}
