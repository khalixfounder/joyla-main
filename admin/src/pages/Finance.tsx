import { CheckCircle2, FileSpreadsheet, RotateCcw, Send, Undo2 } from 'lucide-react';
import { downloadXlsx, type Col } from '../xlsx';
import { useState } from 'react';
import { api, compact, dt, som, useApi } from '../api';
import { Badge, Button, Segmented, Donut, ErrorNote, Glass, KpiStrip, Modal, Page, PageHeader, PanelHead, Skeleton, txTone, useToast, Empty } from '../ui';
import type { FinanceData } from './Dashboard';

interface Tx { id: string; kind: string; amount: number; provider: string; providerName: string; status: string; createdAt: string; paidAt?: string; userId: string; providerFee?: number; meta?: Record<string, unknown> }
const kindLabel: Record<string, string> = { abonement: 'Obuna', booking: 'Bron (karta)', refund: 'Qaytarish', renewal: 'Avto-yangilanish', upgrade: 'Tarif oshirish' };

export function Finance() {
  const fin = useApi<FinanceData>('/payment/admin/finance', 15000);
  const [kind, setKind] = useState('');
  const txs = useApi<Tx[]>(`/payment/admin/transactions${kind ? `?kind=${kind}` : ''}`, 15000);
  const [refundTx, setRefundTx] = useState<Tx | null>(null);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const f = fin.data;

  const KIND: Record<string, string> = { '': 'Barcha turlar', abonement: 'Obuna', booking: 'Bron', refund: 'Qaytarish' };
  const exportTx = () => {
    const list = txs.data ?? [];
    const cols: Col<Tx>[] = [
      { title: 'ID', value: (t) => t.id, type: 'mono', width: 18 },
      { title: 'Turi', value: (t) => kindLabel[t.kind] ?? t.kind, width: 15 },
      { title: 'Provayder', value: (t) => t.providerName, width: 13 },
      { title: "Summa (so'm)", value: (t) => (t.kind === 'refund' ? -t.amount : t.amount), type: 'money', sum: true },
      { title: "Provayder haqi (so'm)", value: (t) => t.providerFee ?? 0, type: 'money', sum: true },
      { title: 'Holat', value: (t) => txTone[t.status]?.[0] ?? t.status, type: 'status', tone: (t) => txTone[t.status]?.[1] },
      { title: 'Yaratilgan', value: (t) => t.createdAt, type: 'datetime' },
      { title: "To'langan", value: (t) => t.paidAt, type: 'datetime' },
      { title: 'Mijoz ID', value: (t) => t.userId, type: 'mono', width: 18 },
    ];
    const ok = list.filter((t) => t.status === 'success' && t.kind !== 'refund');
    const refunds = list.filter((t) => t.kind === 'refund' && t.status === 'success');
    const gross = ok.reduce((s, t) => s + t.amount, 0);
    const back = refunds.reduce((s, t) => s + t.amount, 0);
    downloadXlsx(`joyspace-tolovlar-${new Date().toISOString().slice(0, 10)}`, [{ name: 'Tranzaksiyalar', title: "JoySpace — To'lovlar", subtitle: KIND[kind] ?? kind, cols, rows: list }], {
      title: "To'lovlar — xulosa",
      items: [
        ['Tranzaksiyalar', list.length, 'int'],
        ['Muvaffaqiyatli to\'lovlar', ok.length, 'int'],
        ["Tushum (so'm)", gross, 'money'],
        ["Qaytarilgan (so'm)", back, 'money'],
        ["Sof tushum (so'm)", gross - back, 'money'],
        ["Provayderlar haqi (so'm)", ok.reduce((s, t) => s + (t.providerFee ?? 0), 0), 'money'],
        ['Rad etilgan / muvaffaqiyatsiz', list.filter((t) => t.status === 'failed').length, 'int'],
        ["Obuna tushumi (so'm)", ok.filter((t) => t.kind === 'abonement' || t.kind === 'renewal').reduce((s, t) => s + t.amount, 0), 'money'],
        ["Bron tushumi (so'm)", ok.filter((t) => t.kind === 'booking').reduce((s, t) => s + t.amount, 0), 'money'],
      ],
    });
  };

  const doRefund = async () => {
    if (!refundTx) return;
    setBusy(true);
    try {
      await api(`/payment/admin/transactions/${refundTx.id}/refund`, { method: 'POST' });
      toast(`${som(refundTx.amount)} qaytarildi`);
      setRefundTx(null);
      txs.reload();
      fin.reload();
    } catch (e) {
      toast((e as Error).message, 'bad');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Page>
      <PageHeader title="To'lovlar" sub="Click, Payme, Uzcard, Humo va bo'lib to'lash" />
      {fin.error && <ErrorNote text={fin.error} />}
      {f ? (
        <KpiStrip items={[
          { label: 'Sof tushum', value: compact(f.revenue), foot: 'qaytarishlar ayirilgan' },
          { label: 'JoySpace komissiyasi', value: compact(f.commission), foot: 'hamkor bronlaridan' },
          { label: 'Hamkorlarga qarz', value: compact(f.partnerUnpaid), foot: `${compact(f.paidOut)} o'tkazilgan` },
          { label: 'Obunalardan', value: compact(f.subscriptionRevenue), foot: `${f.activeAbonements} faol obunachi` },
          { label: "To'lov tizimlari komissiyasi", value: compact(f.providerFees), foot: `${f.refundedCount} ta qaytarish` },
        ]} />
      ) : <Skeleton h={104} />}

      <div className="g-2 stretch">
        <Glass>
          <h3 style={{ fontSize: 14.5, fontWeight: 600, marginBottom: 16 }}>To'lov tizimlari ulushi</h3>
          {f ? (
            Object.keys(f.byProvider).length ? (
              <Donut data={Object.entries(f.byProvider).map(([k, v]) => ({ label: k[0].toUpperCase() + k.slice(1), value: v }))}
                center={<div><div className="dim" style={{ fontSize: 11 }}>Jami</div><b style={{ fontSize: 18 }}>{compact(Object.values(f.byProvider).reduce((a, b) => a + b, 0))}</b></div>} />
            ) : <Empty text="Hali to'lov yo'q" />
          ) : <Skeleton h={170} />}
                  </Glass>
        <Glass>
          <h3 style={{ fontSize: 14.5, fontWeight: 600, marginBottom: 16 }}>Obunalar muddat bo'yicha</h3>
          {f ? (
            Object.keys(f.byMonths ?? {}).length ? (
              <Donut data={Object.entries(f.byMonths).map(([k, v]) => ({ label: `${k} oy`, value: v }))}
                center={<div><div className="dim" style={{ fontSize: 11 }}>Sotilgan</div><b style={{ fontSize: 22 }}>{Object.values(f.byMonths).reduce((a, b) => a + b, 0)}</b></div>} />
            ) : <Empty text="Hali obuna sotilmagan" />
          ) : <Skeleton h={170} />}
        </Glass>
      </div>

      <Glass pad={0}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '12px 20px', borderBottom: '1px solid var(--line)' }}>
          <h3 style={{ fontSize: 14.5, fontWeight: 600 }}>Tranzaksiyalar</h3>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <Segmented value={kind} onChange={setKind} items={[['', 'Hammasi'], ['abonement', 'Obuna'], ['booking', 'Bron'], ['refund', 'Qaytarish']]} />
            <Button small kind="ghost" icon={FileSpreadsheet} onClick={exportTx} disabled={!txs.data?.length}>Excel</Button>
          </div>
        </div>
        <table className="t">
          <thead><tr><th>ID</th><th>Turi</th><th>Provayder</th><th>Summa</th><th>Holat</th><th>Vaqt</th><th /></tr></thead>
          <tbody>

              {(txs.data ?? []).map((t) => (
                <tr key={t.id}>
                  <td className="dim" style={{ fontFamily: 'ui-monospace, monospace', fontSize: 12.5 }}>{t.id.slice(0, 11)}</td>
                  <td>{kindLabel[t.kind] ?? t.kind}</td>
                  <td>{t.providerName}</td>
                  <td style={{ fontWeight: 600, color: t.kind === 'refund' ? 'var(--gold)' : undefined }}>{t.kind === 'refund' ? '−' : ''}{som(t.amount)}</td>
                  <td><Badge tone={txTone[t.status]?.[1]} dot>{txTone[t.status]?.[0] ?? t.status}</Badge></td>
                  <td className="muted">{dt(t.paidAt ?? t.createdAt)}</td>
                  <td style={{ textAlign: 'right' }}>{t.status === 'success' && t.kind !== 'refund' && <Button small kind="ghost" icon={Undo2} onClick={() => setRefundTx(t)}>Qaytarish</Button>}</td>
                </tr>
              ))}

          </tbody>
        </table>
        {txs.data && !txs.data.length && <Empty text="Tranzaksiya yo'q" />}
        {!txs.data && <div style={{ padding: 24 }}><Skeleton h={200} /></div>}
      </Glass>

      <Modal open={!!refundTx} onClose={() => setRefundTx(null)} title="To'lovni qaytarish">
        {refundTx && (
          <>
            <p className="muted" style={{ fontSize: 14.5, lineHeight: 1.6 }}>
              <b style={{ color: 'var(--text)' }}>{som(refundTx.amount)}</b> {refundTx.providerName} orqali mijoz kartasiga qaytariladi. {refundTx.kind === 'abonement' && 'Obuna bekor bo\'ladi va chegirmalar o\'chadi.'}
            </p>
            <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 24 }}>
              <Button kind="ghost" onClick={() => setRefundTx(null)}>Bekor</Button>
              <Button kind="danger" icon={RotateCcw} loading={busy} onClick={doRefund}>Qaytarish</Button>
            </div>
          </>
        )}
      </Modal>
    </Page>
  );
}

interface Payout { id: string; venueId: string; venueName: string; amount: number; count: number; status: string; createdAt: string; paidAt?: string; bankRef?: string }

export function Payouts() {
  const data = useApi<{ pending: { venueId: string; venueName: string; amount: number; count: number }[]; payouts: Payout[] }>('/payment/admin/payouts', 3000);
  const [busy, setBusy] = useState<string | null>(null);
  const toast = useToast();
  const total = (data.data?.pending ?? []).reduce((s, p) => s + p.amount, 0);

  const run = async (venueId?: string) => {
    setBusy(venueId ?? 'all');
    try {
      const r = await api<{ payouts: Payout[] }>('/payment/admin/payouts/run', { method: 'POST', body: venueId ? { venueId } : {} });
      toast(r.payouts.length ? `${r.payouts.length} ta filialga to'lov yuborildi` : 'To\'lanadigan summa yo\'q', r.payouts.length ? 'ok' : 'info');

      data.reload();
    } catch (e) {
      toast((e as Error).message, 'bad');
    } finally {
      setBusy(null);
    }
  };

  return (
    <Page>
      <PageHeader title="Hamkorlarga to'lov" sub="Bajarilgan bronlar bo'yicha hamkorlar ulushi" right={<Button kind="gold" icon={Send} loading={busy === 'all'} disabled={!total} onClick={() => run()}>Hammasini to'lash · {compact(total)}</Button>} />
      <KpiStrip items={[
        { label: "To'lanishi kerak", value: som(total), foot: `${data.data?.pending.length ?? 0} ta hamkor` },
        { label: "O'tkazilgan", value: som((data.data?.payouts ?? []).filter((p) => p.status === 'paid').reduce((s, p) => s + p.amount, 0)), foot: `${(data.data?.payouts ?? []).filter((p) => p.status === 'paid').length} ta o'tkazma` },
        { label: 'Jarayonda', value: (data.data?.payouts ?? []).filter((p) => p.status !== 'paid').length, foot: 'bankda' },
        { label: 'Jadval', value: 'Har oy 5-sana', foot: 'komissiya ayirilgan holda' },
      ]} />
      <Glass pad={0}>
        <PanelHead title="Kutilayotgan to'lovlar" sub="Bajarilgan va kelinmagan bronlar uchun hamkor ulushi" />
        <table className="t">
          <thead><tr><th>Filial</th><th>Tashriflar</th><th>Summa</th><th /></tr></thead>
          <tbody>
            {(data.data?.pending ?? []).map((p) => (
              <tr key={p.venueId}>
                <td style={{ fontWeight: 500 }}>{p.venueName}</td>
                <td className="muted">{p.count}</td>
                <td style={{ fontWeight: 600 }}>{som(p.amount)}</td>
                <td style={{ textAlign: 'right' }}><Button small icon={Send} loading={busy === p.venueId} onClick={() => run(p.venueId)}>To'lash</Button></td>
              </tr>
            ))}
          </tbody>
        </table>
        {data.data && !data.data.pending.length && <Empty text="Barcha hamkorlarga to'langan" />}
      </Glass>

      <Glass pad={0}>
        <PanelHead title="O'tkazmalar tarixi" />
        <table className="t">
          <thead><tr><th>Filial</th><th>Summa</th><th>Holat</th><th>Bank ref</th><th>Vaqt</th></tr></thead>
          <tbody>
            {(data.data?.payouts ?? []).map((p) => (
              <tr key={p.id}>
                <td style={{ fontWeight: 500 }}>{p.venueName}</td>
                <td style={{ fontWeight: 600 }}>{som(p.amount)}</td>
                <td>
                  <Badge tone={txTone[p.status]?.[1]} dot>{p.status === 'paid' && <CheckCircle2 size={12} />}{txTone[p.status]?.[0]}</Badge>
                </td>
                <td className="dim" style={{ fontFamily: 'ui-monospace, monospace', fontSize: 12.5 }}>{p.bankRef ?? '—'}</td>
                <td className="muted">{dt(p.paidAt ?? p.createdAt)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {data.data && !data.data.payouts.length && <Empty text="Hali to'lov qilinmagan" />}
      </Glass>
    </Page>
  );
}
