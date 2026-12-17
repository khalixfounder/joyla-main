import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';

/*
 * JoySpace diagrammalari. Rang rollari:
 *  - toifa (identity): SERIES tartibi qat'iy, aylantirilmaydi (validatsiyadan o'tgan: plum, ko'k, aqua, sariq, pushti)
 *  - kattalik: bitta binafsha shkala (och → to'q)
 * Har bir rangli belgi yonida matnli yorliq/qiymat bor — rang yolg'iz ma'no tashimaydi.
 */
export const SERIES = ['#7c2086', '#257de0', '#00b894', '#f2a600', '#ee7fac'];
export const OTHER = '#b9b3c2';
export const seriesColor = (i: number) => SERIES[i] ?? OTHER;

const short = (n: number) => (n >= 1e9 ? `${+(n / 1e9).toFixed(1)} mlrd` : n >= 1e6 ? `${+(n / 1e6).toFixed(1)} mln` : n >= 1e3 ? `${Math.round(n / 1e3)} ming` : String(Math.round(n)));
const pct = (v: number, t: number) => (t ? Math.round((v / t) * 100) : 0);

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [w, setW] = useState(0);
  useLayoutEffect(() => {
    if (!ref.current) return;
    setW(ref.current.clientWidth);
    const ro = new ResizeObserver(([e]) => setW(e.contentRect.width));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

function Tip({ x, y, children, flip }: { x: number; y: number; children: React.ReactNode; flip?: boolean }) {
  return (
    <div className="chart-tip" style={{ left: x, top: y, transform: `translate(${flip ? 'calc(-100% - 12px)' : '12px'}, -50%)` }}>
      {children}
    </div>
  );
}

// ---------- Aylana (donut): ulush ----------
export interface Slice { label: string; value: number; color?: string }
/** 5 tadan ortiq bo'lak "Boshqa"ga yig'iladi */
export function foldSlices(list: Slice[], max = 5): Slice[] {
  const s = list.filter((d) => d.value > 0).sort((a, b) => b.value - a.value);
  if (s.length <= max) return s;
  const rest = s.slice(max - 1).reduce((t, d) => t + d.value, 0);
  return [...s.slice(0, max - 1), { label: 'Boshqa', value: rest, color: OTHER }];
}

export function DonutChart({ data, size = 168, thickness = 22, centerLabel, centerValue, format = (n: number) => n.toLocaleString('ru-RU') }: {
  data: Slice[]; size?: number; thickness?: number; centerLabel?: string; centerValue?: React.ReactNode; format?: (n: number) => string;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const total = data.reduce((s, d) => s + d.value, 0);
  const r = (size - thickness) / 2;
  const C = 2 * Math.PI * r;
  const gap = data.length > 1 ? 2 : 0; // bo'laklar orasida 2px fon oralig'i
  let acc = 0;
  const h = hover != null ? data[hover] : null;
  return (
    <div className="donut">
      <div style={{ position: 'relative', width: size, height: size, flexShrink: 0 }}>
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={data.map((d) => `${d.label} ${pct(d.value, total)}%`).join(', ')}>
          <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#efedf2" strokeWidth={thickness} />
          {total > 0 && data.map((d, i) => {
            const len = (d.value / total) * C;
            const dash = Math.max(0, len - gap);
            const off = -acc;
            acc += len;
            return (
              <circle key={`${d.label}-${i}`} cx={size / 2} cy={size / 2} r={r} fill="none" stroke={d.color ?? seriesColor(i)}
                strokeWidth={hover === i ? thickness + 4 : thickness} strokeDasharray={`${dash} ${C - dash}`} strokeDashoffset={off}
                transform={`rotate(-90 ${size / 2} ${size / 2})`} style={{ transition: 'stroke-width .15s, opacity .15s', opacity: hover == null || hover === i ? 1 : 0.35, cursor: 'default' }}
                onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} />
            );
          })}
        </svg>
        <div style={{ position: 'absolute', inset: thickness + 4, display: 'grid', placeItems: 'center', textAlign: 'center', pointerEvents: 'none' }}>
          <div>
            <div className="num" style={{ fontSize: size > 150 ? 22 : 18, fontWeight: 600, letterSpacing: '-0.02em', lineHeight: 1.1 }}>
              {h ? `${pct(h.value, total)}%` : centerValue ?? format(total)}
            </div>
            <div className="muted" style={{ fontSize: 11.5, marginTop: 3, maxWidth: size - thickness * 2 - 16, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{h ? h.label : centerLabel ?? 'jami'}</div>
          </div>
        </div>
      </div>
      <div className="donut-legend">
        {data.map((d, i) => (
          <div key={`${d.label}-${i}`} className="legend-row" onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} data-on={hover === i || undefined}>
            <span className="sw" style={{ background: d.color ?? seriesColor(i) }} />
            <span className="lbl">{d.label}</span>
            <span className="num val">{format(d.value)}</span>
            <span className="num pc">{pct(d.value, total)}%</span>
          </div>
        ))}
        {!data.length && <span className="muted" style={{ fontSize: 13 }}>Ma'lumot yo'q</span>}
      </div>
    </div>
  );
}

// ---------- Chiziqli grafik (vaqt bo'yicha) ----------
function niceTop(max: number) {
  const raw = max / 4 || 1;
  const p = Math.pow(10, Math.floor(Math.log10(raw)));
  const step = Math.max(1, [1, 2, 2.5, 5, 10].map((m) => m * p).find((s) => s >= raw) ?? p * 10); // sonlar butun — kasr qadam takroriy yozuv beradi
  return { step, top: Math.ceil(max / step) * step || step * 4 };
}

export function LineChart({ data, height = 240, format = String, color = SERIES[0], unit }: {
  data: { label: string; value: number; sub?: string }[]; height?: number; format?: (n: number) => string; color?: string; unit?: string;
}) {
  const [ref, w] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const padL = 56, padR = 22, padT = 12, padB = 26;
  const W = Math.max(0, w), H = height;
  const iw = W - padL - padR, ih = H - padT - padB;
  const { step, top } = niceTop(Math.max(0, ...data.map((d) => d.value)));
  const ticks = Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step);
  const x = (i: number) => padL + (data.length < 2 ? iw / 2 : (i * iw) / (data.length - 1));
  const y = (v: number) => padT + ih - (v / top) * ih;
  const pts = data.map((d, i) => [x(i), y(d.value)] as const);
  const line = pts.map(([px, py], i) => `${i ? 'L' : 'M'}${px.toFixed(1)},${py.toFixed(1)}`).join(' ');
  const area = pts.length ? `${line} L${pts[pts.length - 1][0]},${padT + ih} L${pts[0][0]},${padT + ih} Z` : '';
  const every = Math.ceil(data.length / Math.max(2, Math.floor(iw / 56)));
  const gid = useRef(`g${Math.random().toString(36).slice(2, 8)}`).current;

  const onMove = (e: React.MouseEvent) => {
    const r = (e.currentTarget as SVGElement).getBoundingClientRect();
    const mx = e.clientX - r.left;
    const i = Math.round(((mx - padL) / (iw || 1)) * (data.length - 1));
    setHover(Math.max(0, Math.min(data.length - 1, i)));
  };

  return (
    <div ref={ref} style={{ position: 'relative', width: '100%', height: H }}>
      {W > 0 && (
        <svg width={W} height={H} onMouseMove={onMove} onMouseLeave={() => setHover(null)} role="img" aria-label={`Grafik: ${data.length} nuqta`}>
          <defs>
            <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor={color} stopOpacity={0.14} />
              <stop offset="1" stopColor={color} stopOpacity={0} />
            </linearGradient>
          </defs>
          {ticks.map((t, ti) => (
            <g key={ti}>
              <line x1={padL} x2={W - padR} y1={y(t)} y2={y(t)} stroke={t ? '#efedf2' : '#d6d2dc'} />
              <text x={padL - 8} y={y(t)} dy="0.32em" textAnchor="end" className="axis">{short(t)}</text>
            </g>
          ))}
          {data.map((d, i) => ((i % every === 0 && data.length - 1 - i >= Math.ceil(every / 2)) || i === data.length - 1) && (
            <text key={i} x={x(i)} y={H - 6} textAnchor="middle" className="axis">{d.label}</text>
          ))}
          <path d={area} fill={`url(#${gid})`} />
          <path d={line} fill="none" stroke={color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
          {hover != null && pts[hover] && (
            <g>
              <line x1={pts[hover][0]} x2={pts[hover][0]} y1={padT} y2={padT + ih} stroke="#b9b3c2" strokeDasharray="3 3" />
              <circle cx={pts[hover][0]} cy={pts[hover][1]} r={5} fill={color} stroke="#fff" strokeWidth={2} />
            </g>
          )}
          {hover == null && pts.length > 0 && <circle cx={pts[pts.length - 1][0]} cy={pts[pts.length - 1][1]} r={4} fill={color} stroke="#fff" strokeWidth={2} />}
        </svg>
      )}
      {hover != null && pts[hover] && (
        <Tip x={pts[hover][0]} y={pts[hover][1]} flip={pts[hover][0] > W * 0.7}>
          <div className="muted" style={{ fontSize: 11.5 }}>{data[hover].label}</div>
          <div className="num" style={{ fontWeight: 600 }}>{format(data[hover].value)}{unit ? ` ${unit}` : ''}</div>
          {data[hover].sub && <div className="muted" style={{ fontSize: 11.5 }}>{data[hover].sub}</div>}
        </Tip>
      )}
    </div>
  );
}

// ---------- Ustunli grafik (vertikal, kunlik soni) ----------
export function ColumnChart({ data, height = 200, format = String, color = SERIES[1] }: { data: { label: string; value: number }[]; height?: number; format?: (n: number) => string; color?: string }) {
  const [hover, setHover] = useState<number | null>(null);
  const { top } = niceTop(Math.max(0, ...data.map((d) => d.value)));
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 6, minWidth: 0 }}>
      <div style={{ height, display: 'flex', alignItems: 'flex-end', gap: 2, borderBottom: '1px solid var(--line-2)', position: 'relative', minWidth: 0 }} onMouseLeave={() => setHover(null)}>
        {data.map((d, i) => (
          <div key={i} onMouseEnter={() => setHover(i)} style={{ flex: '1 1 0', minWidth: 0, height: '100%', display: 'flex', alignItems: 'flex-end', position: 'relative' }}>
            <div style={{ width: '100%', maxWidth: 28, margin: '0 auto', height: `${(d.value / top) * 100}%`, minHeight: d.value ? 3 : 0, background: color, borderRadius: '4px 4px 0 0', opacity: hover == null || hover === i ? 1 : 0.45, transition: 'opacity .12s' }} />
            {hover === i && (
              <div className="chart-tip" style={{ left: '50%', bottom: `calc(${(d.value / top) * 100}% + 8px)`, transform: 'translateX(-50%)' }}>
                <div className="muted" style={{ fontSize: 11.5 }}>{d.label}</div>
                <div className="num" style={{ fontWeight: 600 }}>{format(d.value)}</div>
              </div>
            )}
          </div>
        ))}
      </div>
      <div style={{ display: 'flex', gap: 2, minWidth: 0 }}>
        {data.map((d, i) => <span key={i} className="axis-html" style={{ flex: '1 1 0', minWidth: 0, overflow: 'visible', whiteSpace: 'nowrap', textAlign: 'center', visibility: data.length <= 7 || i % Math.ceil(data.length / 7) === 0 ? 'visible' : 'hidden' }}>{d.label}</span>)}
      </div>
    </div>
  );
}

// ---------- Issiqlik xaritasi: hafta kuni × soat ----------
const RAMP = ['#f4f2f6', '#ecd9ee', '#d6aedb', '#b97cc1', '#9a4ba4', '#7c2086', '#560f60'];
export function Heatmap({ rows, cols, values, format = (n: number) => `${n} ta bron` }: { rows: string[]; cols: string[]; values: number[][]; format?: (n: number) => string }) {
  const [hover, setHover] = useState<[number, number] | null>(null);
  const max = Math.max(1, ...values.flat());
  const col = (v: number) => (v <= 0 ? RAMP[0] : RAMP[Math.min(RAMP.length - 1, 1 + Math.floor((v / max) * (RAMP.length - 1.01)))]);
  return (
    <div style={{ overflowX: 'auto' }}>
      <div style={{ display: 'grid', gridTemplateColumns: `44px repeat(${cols.length}, minmax(18px, 1fr))`, gap: 3, minWidth: 44 + cols.length * 21 }} onMouseLeave={() => setHover(null)}>
        <span />
        {cols.map((c, i) => <span key={c} className="axis-html" style={{ textAlign: 'center', visibility: i % 2 === 0 ? 'visible' : 'hidden' }}>{c}</span>)}
        {rows.map((r, ri) => (
          <React.Fragment key={r}>
            <span className="axis-html" style={{ alignSelf: 'center' }}>{r}</span>
            {cols.map((c, ci) => {
              const v = values[ri]?.[ci] ?? 0;
              const on = hover?.[0] === ri && hover?.[1] === ci;
              return (
                <div key={c} onMouseEnter={() => setHover([ri, ci])} title={`${r}, ${c}:00 — ${format(v)}`}
                  style={{ height: 22, borderRadius: 4, background: col(v), outline: on ? '2px solid var(--text)' : undefined, outlineOffset: 1 }} />
              );
            })}
          </React.Fragment>
        ))}
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 12, fontSize: 12 }} className="muted">
        {hover ? <span><b style={{ color: 'var(--text)' }}>{rows[hover[0]]}, {cols[hover[1]]}:00</b> — {format(values[hover[0]][hover[1]])}</span> : <span>Katakka olib boring</span>}
        <span style={{ marginLeft: 'auto', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          kam {RAMP.map((c) => <span key={c} style={{ width: 14, height: 10, borderRadius: 2, background: c }} />)} ko'p
        </span>
      </div>
    </div>
  );
}

// ---------- Voronka (konversiya) ----------
export function Funnel({ steps }: { steps: { label: string; value: number; hint?: string }[] }) {
  const first = steps[0]?.value || 1;
  return (
    <div style={{ display: 'grid', gap: 12 }}>
      {steps.map((s, i) => {
        const prev = i ? steps[i - 1].value : s.value;
        return (
          <div key={s.label} style={{ display: 'grid', gap: 6 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, fontSize: 13 }}>
              <span><b style={{ fontWeight: 500 }}>{s.label}</b>{s.hint && <span className="muted"> · {s.hint}</span>}</span>
              <span className="num"><b style={{ fontWeight: 600 }}>{s.value}</b>{i > 0 && <span className="muted"> · {pct(s.value, prev)}% oldingidan</span>}</span>
            </div>
            <div style={{ height: 26, background: '#f4f2f6', borderRadius: 4, overflow: 'hidden' }}>
              <div style={{ width: `${Math.max(s.value ? 2 : 0, pct(s.value, first))}%`, height: '100%', background: SERIES[0], opacity: 1 - i * 0.16, borderRadius: 4, display: 'flex', alignItems: 'center', justifyContent: 'flex-end', paddingRight: 8, color: '#fff', fontSize: 12, fontWeight: 600 }}>
                {pct(s.value, first) >= 12 ? `${pct(s.value, first)}%` : ''}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ---------- Gorizontal reyting ustunlari ----------
export function RankBars({ data, format = String, color = SERIES[0] }: { data: { label: string; value: number; sub?: string }[]; format?: (n: number) => string; color?: string }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  return (
    <div style={{ display: 'grid', gap: 12 }}>
      {data.map((d, i) => (
        <div key={`${d.label}-${i}`} style={{ display: 'grid', gridTemplateColumns: '20px minmax(0, 1fr) auto', gap: 10, alignItems: 'center' }}>
          <span className="dim num" style={{ fontSize: 12 }}>{i + 1}</span>
          <div style={{ minWidth: 0 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, fontSize: 13, marginBottom: 5 }}>
              <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', fontWeight: 500 }}>{d.label}{d.sub && <span className="muted" style={{ fontWeight: 400 }}> · {d.sub}</span>}</span>
            </div>
            <div style={{ height: 8, background: '#f4f2f6', borderRadius: 4 }}>
              <div style={{ width: `${(d.value / max) * 100}%`, height: '100%', background: color, borderRadius: 4 }} />
            </div>
          </div>
          <span className="num" style={{ fontWeight: 600, fontSize: 13, minWidth: 36, textAlign: 'right' }}>{format(d.value)}</span>
        </div>
      ))}
    </div>
  );
}

// ---------- Kichik halqa (bitta ulush ko'rsatkichi) ----------
export function Ring({ value, size = 56, color = SERIES[0] }: { value: number; size?: number; color?: string }) {
  const t = 6, r = (size - t) / 2, C = 2 * Math.PI * r;
  const [v, setV] = useState(0);
  useEffect(() => { const id = requestAnimationFrame(() => setV(Math.max(0, Math.min(100, value)))); return () => cancelAnimationFrame(id); }, [value]);
  return (
    <svg width={size} height={size} aria-hidden>
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#efedf2" strokeWidth={t} />
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth={t} strokeLinecap="round" strokeDasharray={`${(v / 100) * C} ${C}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} style={{ transition: 'stroke-dasharray .6s cubic-bezier(.22,1,.36,1)' }} />
      <text x="50%" y="50%" dy="0.35em" textAnchor="middle" style={{ fontSize: 12.5, fontWeight: 600, fill: 'var(--text)' }}>{Math.round(value)}%</text>
    </svg>
  );
}

export function RingStat({ label, value, foot, color }: { label: string; value: number; foot?: React.ReactNode; color?: string }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '16px 20px' }}>
      <Ring value={value} color={color} />
      <div style={{ minWidth: 0 }}>
        <div style={{ fontWeight: 500, fontSize: 13.5 }}>{label}</div>
        {foot && <div className="muted" style={{ fontSize: 12.5, marginTop: 2 }}>{foot}</div>}
      </div>
    </div>
  );
}
