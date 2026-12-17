import { Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { api, som, useApi } from '../api';
import { Button, Empty, Glass, Page, PageHeader, PanelHead, Skeleton, useToast } from '../ui';

interface Tier { id: string; name: string; monthPrice: number }
interface Duration { months: number; discount: number; freezeDays: number }
interface Promo { code: string; pct: number; uses: number; revenue: number }
interface Finance { byMonths: Record<string, number>; activeAbonements: number; subscriptionRevenue: number }

export function Plans() {
  const p = useApi<{ tiers: Tier[]; durations: Duration[] }>('/payment/admin/plans');
  const fin = useApi<Finance>('/payment/admin/finance');
  const promos = useApi<Promo[]>('/payment/admin/promos');
  const [price, setPrice] = useState<string | null>(null);
  const [dd, setDd] = useState<Record<number, { discountPct: string; freezeDays: string }>>({});
  const [code, setCode] = useState('');
  const [pct, setPct] = useState('10');
  const toast = useToast();
  const plan = p.data?.tiers[0];
  const monthPrice = Number(price ?? plan?.monthPrice ?? 0);

  const savePrice = async () => {
    if (!plan) return;
    try {
      await api(`/payment/admin/plans/${plan.id}`, { method: 'PATCH', body: { monthPrice } });
      toast('Obuna narxi saqlandi — yangi xaridlarga qo\'llanadi');
      setPrice(null);
      p.reload();
    } catch (e) {
      toast((e as Error).message, 'bad');
    }
  };
  const saveDur = async (m: number) => {
    const d = dd[m];
    try {
      await api(`/payment/admin/durations/${m}`, { method: 'PATCH', body: { discountPct: Number(d.discountPct), freezeDays: Number(d.freezeDays) } });
      toast(`${m} oylik muddat saqlandi`);
      setDd(({ [m]: _, ...rest }) => rest);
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
      <PageHeader title="Obuna va promo kodlar" sub="Mijoz obunani bir marta to'laydi; obuna davomida har joyda o'sha joyning chegirmasi (Joylar bo'limida) ishlaydi" />

      <Glass pad={0} style={{ overflow: 'hidden' }}>
        <PanelHead title="JoySpace obuna" sub={fin.data ? `${fin.data.activeAbonements} ta faol obunachi · obunadan tushum ${som(fin.data.subscriptionRevenue)}` : 'Oylik bazaviy narx'} />
        {plan ? (
          <div style={{ display: 'flex', gap: 12, alignItems: 'center', padding: '16px 20px', flexWrap: 'wrap' }}>
            <span style={{ fontWeight: 600 }}>Oylik narx, so'm</span>
            <input className="input num" style={{ width: 160 }} inputMode="numeric" value={price ?? plan.monthPrice} onChange={(e) => setPrice(e.target.value.replace(/\D/g, ''))} aria-label="Oylik narx" />
            {price !== null && <Button small onClick={savePrice} disabled={monthPrice < 10000}>Saqlash</Button>}
            <span className="muted" style={{ fontSize: 13 }}>Kartadan avtomatik yechilmaydi — muddat tugagach mijoz o'zi yangilaydi.</span>
          </div>
        ) : <div style={{ padding: 20 }}><Skeleton h={60} /></div>}
      </Glass>

      <div className="g-2">
        <Glass pad={0} style={{ overflow: 'hidden' }}>
          <PanelHead title="Muddatlar" sub="Uzoqroq muddat — arzonroq oylik narx" />
          {p.data ? (
            <table className="t">
              <thead><tr><th>Muddat</th><th className="r">Chegirma, %</th><th className="r">Muzlatish, kun</th><th className="r">Jami narx</th><th className="r">Sotilgan</th><th /></tr></thead>
              <tbody>
                {p.data.durations.map((d) => {
                  const e = dd[d.months];
                  const pc = Number(e?.discountPct ?? Math.round(d.discount * 100));
                  const total = Math.round((monthPrice * d.months * (100 - pc)) / 100 / 1000) * 1000;
                  const set = (k: 'discountPct' | 'freezeDays', v: string) => setDd({ ...dd, [d.months]: { discountPct: e?.discountPct ?? String(Math.round(d.discount * 100)), freezeDays: e?.freezeDays ?? String(d.freezeDays), [k]: v.replace(/\D/g, '').slice(0, 2) } });
                  return (
                    <tr key={d.months}>
                      <td className="num" style={{ fontWeight: 500 }}>{d.months} oy</td>
                      <td className="r"><input className="input num" style={{ width: 64, textAlign: 'right' }} inputMode="numeric" value={e?.discountPct ?? Math.round(d.discount * 100)} onChange={(x) => set('discountPct', x.target.value)} aria-label={`${d.months} oy chegirmasi`} /></td>
                      <td className="r"><input className="input num" style={{ width: 64, textAlign: 'right' }} inputMode="numeric" value={e?.freezeDays ?? d.freezeDays} onChange={(x) => set('freezeDays', x.target.value)} aria-label={`${d.months} oy muzlatish`} /></td>
                      <td className="r num">{som(total)}</td>
                      <td className="r num">{fin.data?.byMonths?.[d.months] ?? 0}</td>
                      <td className="r">{e && <Button small onClick={() => saveDur(d.months)} disabled={pc > 50}>Saqlash</Button>}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          ) : <div style={{ padding: 20 }}><Skeleton h={160} /></div>}
        </Glass>

        <Glass pad={0} style={{ overflow: 'hidden' }}>
          <PanelHead title="Promo kodlar" sub="Obuna xaridida chegirma beradi" />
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
