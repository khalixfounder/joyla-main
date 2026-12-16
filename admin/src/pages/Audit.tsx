import { Search } from 'lucide-react';
import { useState } from 'react';
import type { LiveEvent } from '../api';
import { dt, useApi } from '../api';
import { Badge, Empty, Glass, Page, PageHeader, Segmented, Skeleton } from '../ui';

type Src = '' | 'auth' | 'venue' | 'booking' | 'payment' | 'notify' | 'social';
const srcName: Record<string, [string, string]> = {
  auth: ['Foydalanuvchilar', 'ok'],
  venue: ['Joylar', 'plum'],
  booking: ['Bronlar', 'plum'],
  payment: ["To'lovlar", 'gold'],
  notify: ['Xabarlar', 'dim'],
  social: ['Hamjamiyat', 'plum'],
};

export function Audit() {
  const [source, setSource] = useState<Src>('');
  const [warn, setWarn] = useState(false);
  const [q, setQ] = useState('');
  const ev = useApi<LiveEvent[]>(`/notify/admin/events?${new URLSearchParams({ ...(source && { source }), ...(warn && { severity: 'warn' }) })}`, 5000);
  const needle = q.trim().toLowerCase();
  const rows = (ev.data ?? []).filter((e) => !needle || `${e.title} ${e.body ?? ''}`.toLowerCase().includes(needle));
  return (
    <Page>
      <PageHeader title="Audit jurnali" />
      <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
        <Segmented<Src> value={source} onChange={setSource} items={[['', 'Hammasi'], ['auth', 'Foydalanuvchilar'], ['booking', 'Bronlar'], ['payment', "To'lovlar"], ['venue', 'Joylar'], ['social', 'Hamjamiyat'], ['notify', 'Xabarlar']]} />
        <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 13.5 }} className="muted">
          <input type="checkbox" checked={warn} onChange={(e) => setWarn(e.target.checked)} /> Faqat ogohlantirishlar
        </label>
        <div style={{ position: 'relative', marginLeft: 'auto', width: 260 }}>
          <Search size={15} className="dim" style={{ position: 'absolute', left: 11, top: 11 }} />
          <input className="input" placeholder="Hodisa yoki tafsilot" value={q} onChange={(e) => setQ(e.target.value)} style={{ paddingLeft: 32 }} aria-label="Qidirish" />
        </div>
      </div>
      <Glass pad={0} style={{ overflow: 'hidden' }}>
        <table className="t">
          <thead><tr><th>Vaqt</th><th>Bo'lim</th><th>Hodisa</th><th>Tafsilot</th></tr></thead>
          <tbody>
            {rows.map((e) => (
              <tr key={e.id}>
                <td className="muted num" style={{ whiteSpace: 'nowrap' }}>{dt(e.at)}</td>
                <td><Badge tone={srcName[e.source]?.[1] ?? 'dim'}>{srcName[e.source]?.[0] ?? e.source}</Badge></td>
                <td style={{ fontWeight: 500 }}>{e.severity === 'warn' && <Badge tone="warn">Diqqat</Badge>} {e.title}</td>
                <td className="muted" style={{ fontSize: 13 }}>{e.body}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!ev.data && <div style={{ padding: 20 }}><Skeleton h={240} /></div>}
        {ev.data && !rows.length && <Empty text="Hodisa topilmadi" />}
      </Glass>
    </Page>
  );
}
