import { AnimatePresence, motion } from 'motion/react';
import type { LucideIcon } from 'lucide-react';
import { Loader2, X } from 'lucide-react';
import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';

export const ease = [0.22, 1, 0.36, 1] as const;

// Harakat tejamkor: sahifa bir marta yumshoq paydo bo'ladi, bo'limlar alohida "uchmaydi"
export const stagger = { hidden: {}, show: {} };
export const rise = { hidden: { opacity: 1 }, show: { opacity: 1 } };

export function Page({ children }: { children: React.ReactNode }) {
  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.18 }} style={{ display: 'grid', gap: 16 }}>
      {children}
    </motion.div>
  );
}

/** Sahifa sarlavhasi: nom, ixtiyoriy izoh, o'ngda amallar. (kicker/accent eski API uchun qoldirilgan) */
export function PageHeader({ title, accent, sub, right }: { kicker?: string; title: string; accent?: string; sub?: React.ReactNode; right?: React.ReactNode }) {
  return (
    <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 16, padding: '4px 0', flexWrap: 'wrap' }}>
      <div style={{ minWidth: 0 }}>
        <h1 style={{ fontSize: 26, fontWeight: 700, letterSpacing: '-0.02em', lineHeight: 1.2 }}>{accent ? `${title} ${accent}` : title}</h1>
        {sub && <div className="muted" style={{ fontSize: 13.5, marginTop: 4 }}>{sub}</div>}
      </div>
      {right && <div className="page-head-right">{right}</div>}
    </div>
  );
}

// ---------- Panel ----------
export function Glass({ children, style, className = '', pad = 20, onClick }: { children: React.ReactNode; style?: React.CSSProperties; className?: string; pad?: number; onClick?: () => void }) {
  return (
    <div onClick={onClick} className={`glass ${className}`} style={{ padding: pad, cursor: onClick ? 'pointer' : undefined, ...style }}>
      {children}
    </div>
  );
}
export const Panel = Glass;

export function PanelHead({ title, sub, right }: { title: string; sub?: React.ReactNode; right?: React.ReactNode }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, padding: '16px 20px', borderBottom: '1px solid var(--line)', flexWrap: 'wrap' }}>
      <div>
        <div style={{ fontWeight: 600, fontSize: 15 }}>{title}</div>
        {sub && <div className="muted" style={{ fontSize: 12.5, marginTop: 2 }}>{sub}</div>}
      </div>
      {right}
    </div>
  );
}

// ---------- Raqam (konsolda raqam darhol to'g'ri ko'rinishi kerak) ----------
export function Counter({ value, format = (n: number) => Math.round(n).toLocaleString('ru-RU') }: { value: number; format?: (n: number) => string }) {
  return <span className="num">{format(value)}</span>;
}

export function Kpi({ label, value, format, hint }: { icon?: LucideIcon; label: string; value: number; format?: (n: number) => string; hint?: React.ReactNode; tone?: string }) {
  return (
    <Glass>
      <div className="muted" style={{ fontSize: 12.5 }}>{label}</div>
      <div style={{ fontSize: 24, fontWeight: 600, letterSpacing: '-0.01em', marginTop: 6 }}>
        <Counter value={value} format={format} />
      </div>
      {hint && <div className="dim" style={{ fontSize: 12.5, marginTop: 4 }}>{hint}</div>}
    </Glass>
  );
}

// ---------- Sparkline ----------
export function Sparkline({ data, width = 120, height = 32, color = 'var(--plum)' }: { data: number[]; width?: number; height?: number; color?: string }) {
  if (data.length < 2) return <svg width={width} height={height} />;
  const max = Math.max(1, ...data);
  const pts = data.map((v, i) => [(i * width) / (data.length - 1), height - 2 - (v / max) * (height - 4)]);
  const d = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
  const last = pts[pts.length - 1];
  return (
    <svg width={width} height={height} style={{ display: 'block', overflow: 'visible' }} aria-hidden>
      <path d={`${d} L${width},${height} L0,${height} Z`} fill={color} opacity={0.07} />
      <path d={d} fill="none" stroke={color} strokeWidth={1.5} strokeLinejoin="round" />
      <circle cx={last[0]} cy={last[1]} r={2.5} fill={color} />
    </svg>
  );
}

export interface KpiItem { icon?: LucideIcon; label: string; value: React.ReactNode; delta?: { text: string; good?: boolean }; foot?: React.ReactNode; spark?: number[]; onClick?: () => void }
/** Asosiy ko'rsatkichlar: bitta yaxlit chiziq, katakchalar ingichka chiziq bilan ajratilgan */
export function KpiStrip({ items }: { items: KpiItem[] }) {
  return (
    <div className="glass kpi-strip" style={{ display: 'grid', gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))`, overflow: 'hidden' }}>
      {items.map((k) => (
        <button key={k.label} onClick={k.onClick} disabled={!k.onClick} className="kpi-cell" style={{ cursor: k.onClick ? 'pointer' : 'default' }}>
          <span className="kpi-label">{k.icon && <span className="kpi-icon"><k.icon size={16} strokeWidth={2} /></span>}<span className="muted" style={{ fontSize: 13 }}>{k.label}</span></span>
          <span style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 8 }}>
            <span className="num" style={{ fontSize: 26, fontWeight: 600, letterSpacing: '-0.02em', lineHeight: 1.1, whiteSpace: 'nowrap' }}>{k.value}</span>
            {k.spark && <Sparkline data={k.spark} width={64} height={26} />}
          </span>
          <span style={{ fontSize: 12.5, display: 'flex', gap: 8, alignItems: 'center', minHeight: 18 }}>
            {k.delta && <span style={{ color: k.delta.good === false ? 'var(--bad)' : k.delta.good ? 'var(--ok)' : 'var(--muted)', fontWeight: 500 }}>{k.delta.text}</span>}
            {k.foot && <span className="dim">{k.foot}</span>}
          </span>
        </button>
      ))}
    </div>
  );
}

// ---------- Tugma ----------
export function Button({
  children, onClick, kind = 'primary', icon: Icon, loading, disabled, small, type = 'button',
}: { children?: React.ReactNode; onClick?: () => void; kind?: 'primary' | 'ghost' | 'danger' | 'gold'; icon?: LucideIcon; loading?: boolean; disabled?: boolean; small?: boolean; type?: 'button' | 'submit' }) {
  return (
    <button type={type} onClick={onClick} disabled={disabled || loading} className={`btn btn-${kind}${small ? ' btn-sm' : ''}`}>
      {loading ? <Loader2 size={15} className="spin" /> : Icon && <Icon size={15} />}
      {children}
    </button>
  );
}

// ---------- Segment ----------
export function Segmented<K extends string>({ items, value, onChange }: { items: [K, React.ReactNode][]; value: K; onChange: (k: K) => void }) {
  return (
    <div className="seg" role="group">
      {items.map(([k, l]) => (
        <button key={k} type="button" aria-pressed={value === k} onClick={() => onChange(k)}>{l}</button>
      ))}
    </div>
  );
}

// ---------- Belgi ----------
const tones: Record<string, [string, string]> = {
  ok: ['var(--ok)', '#e7f4ec'],
  warn: ['var(--warn)', '#fbf0de'],
  bad: ['var(--bad)', '#fbe9e7'],
  plum: ['var(--plum)', 'var(--plum-soft)'],
  gold: ['var(--gold)', 'var(--gold-soft)'],
  dim: ['var(--muted)', '#efedf2'],
};
export function Badge({ children, tone = 'dim', dot }: { children: React.ReactNode; tone?: keyof typeof tones | string; dot?: boolean }) {
  const [c, bg] = tones[tone] ?? tones.dim;
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '1px 8px', borderRadius: 6, fontSize: 12, fontWeight: 500, color: c, background: bg, whiteSpace: 'nowrap', lineHeight: '20px' }}>
      {dot && <span style={{ width: 6, height: 6, borderRadius: 3, background: c }} />}
      {children}
    </span>
  );
}

export const bookingTone: Record<string, [string, string]> = {
  hold: ['To\'lov kutilmoqda', 'warn'],
  pending: ['Tasdiq kutilmoqda', 'warn'],
  confirmed: ['Tasdiqlangan', 'plum'],
  checked_in: ['Ichkarida', 'ok'],
  completed: ['Yakunlangan', 'dim'],
  no_show: ['Kelmadi', 'bad'],
  cancelled: ['Bekor qilingan', 'dim'],
  rejected: ['Rad etilgan', 'bad'],
  expired: ['Muddati o\'tgan', 'dim'],
};
export const txTone: Record<string, [string, string]> = {
  success: ['Muvaffaqiyatli', 'ok'],
  awaiting_otp: ['SMS kutilmoqda', 'warn'],
  failed: ['Rad etildi', 'bad'],
  refunded: ['Qaytarildi', 'gold'],
  expired: ['Muddati o\'tdi', 'dim'],
  processing: ['Jarayonda', 'warn'],
  paid: ['O\'tkazildi', 'ok'],
};

// ---------- Grafik: kunlik ustunlar ----------
function niceStep(max: number) {
  const raw = max / 4;
  const p = Math.pow(10, Math.floor(Math.log10(raw || 1)));
  return [1, 2, 2.5, 5, 10].map((m) => m * p).find((s) => s >= raw) ?? p * 10;
}
const short = (n: number) => (n >= 1e6 ? `${+(n / 1e6).toFixed(1)} mln` : n >= 1e3 ? `${Math.round(n / 1e3)} ming` : String(n));

export function AreaChart({ data, height = 220, format = String }: { data: { label: string; value: number }[]; height?: number; format?: (n: number) => string }) {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(1, ...data.map((d) => d.value));
  const step = niceStep(max);
  const top = Math.ceil(max / step) * step || 1;
  const ticks = Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step);
  const H = height - 24;
  return (
    <div style={{ display: 'grid', gridTemplateColumns: '52px 1fr', gap: 10 }}>
      <div style={{ position: 'relative', height: H }}>
        {ticks.map((t) => (
          <span key={t} className="dim num" style={{ position: 'absolute', right: 0, bottom: `${(t / top) * 100}%`, transform: 'translateY(50%)', fontSize: 11, whiteSpace: 'nowrap' }}>{short(t)}</span>
        ))}
      </div>
      <div>
        <div style={{ position: 'relative', height: H, display: 'flex', alignItems: 'flex-end', gap: 4 }} onMouseLeave={() => setHover(null)}>
          {ticks.map((t) => (
            <div key={t} style={{ position: 'absolute', left: 0, right: 0, bottom: `${(t / top) * 100}%`, borderTop: t ? '1px dashed var(--line)' : '1px solid var(--line-2)' }} />
          ))}
          {data.map((d, i) => (
            <div key={i} onMouseEnter={() => setHover(i)} style={{ flex: 1, height: '100%', display: 'flex', alignItems: 'flex-end', position: 'relative', zIndex: 1 }}>
              <div style={{ width: '100%', height: `${(d.value / top) * 100}%`, minHeight: d.value ? 2 : 0, background: hover === i ? 'var(--plum-deep)' : 'var(--plum)', borderRadius: '2px 2px 0 0', opacity: hover === null || hover === i ? 1 : 0.5, transition: 'opacity .12s' }} />
              {hover === i && (
                <div className="glass" style={{ position: 'absolute', bottom: `calc(${(d.value / top) * 100}% + 8px)`, left: '50%', transform: 'translateX(-50%)', padding: '6px 10px', fontSize: 12.5, whiteSpace: 'nowrap', pointerEvents: 'none', boxShadow: '0 4px 14px rgba(23,20,27,.1)' }}>
                  <div className="muted" style={{ fontSize: 11.5 }}>{d.label}</div>
                  <b className="num">{format(d.value)}</b>
                </div>
              )}
            </div>
          ))}
        </div>
        <div style={{ display: 'flex', gap: 4, marginTop: 6 }}>
          {data.map((d, i) => (
            <span key={i} className="dim" style={{ flex: 1, textAlign: 'center', fontSize: 11, visibility: i % 2 === 0 || data.length < 8 ? 'visible' : 'hidden' }}>{d.label}</span>
          ))}
        </div>
      </div>
    </div>
  );
}

// ---------- Grafik: gorizontal ustunlar ----------
export function Bars({ data }: { data: { label: string; value: number }[]; height?: number }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  return (
    <div style={{ display: 'grid', gap: 10, alignContent: 'start' }}>
      {data.map((d, i) => (
        <div key={`${d.label}-${i}`} style={{ display: 'grid', gridTemplateColumns: 'minmax(90px, 170px) 1fr 40px', gap: 12, alignItems: 'center', fontSize: 13 }}>
          <span className="muted" style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{d.label}</span>
          <div style={{ height: 8, background: '#efedf2', borderRadius: 2 }}>
            <div style={{ width: `${(d.value / max) * 100}%`, height: '100%', background: 'var(--plum)', borderRadius: 2 }} />
          </div>
          <span className="num" style={{ textAlign: 'right', fontWeight: 500 }}>{d.value}</span>
        </div>
      ))}
    </div>
  );
}

// ---------- Grafik: ulush (100% chiziq — halqadan aniqroq o'qiladi) ----------
const shareColors = ['#7c2086', '#b3874a', '#3f5f9e', '#13804b', '#c26a2c', '#6c6675'];
export function Donut({ data, center }: { data: { label: string; value: number }[]; size?: number; center?: React.ReactNode }) {
  const total = data.reduce((s, d) => s + d.value, 0) || 1;
  return (
    <div style={{ display: 'grid', gap: 14, width: '100%' }}>
      {center && <div>{center}</div>}
      <div style={{ display: 'flex', height: 10, borderRadius: 3, overflow: 'hidden', background: '#efedf2', gap: 2 }}>
        {data.map((d, i) => <div key={`${d.label}-${i}`} title={`${d.label}: ${Math.round((d.value / total) * 100)}%`} style={{ width: `${(d.value / total) * 100}%`, background: shareColors[i % shareColors.length] }} />)}
      </div>
      <div style={{ display: 'grid', gap: 8 }}>
        {data.map((d, i) => (
          <div key={`${d.label}-${i}`} style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 13 }}>
            <span style={{ width: 8, height: 8, borderRadius: 2, background: shareColors[i % shareColors.length] }} />
            <span style={{ flex: 1 }} className="muted">{d.label}</span>
            <span className="num" style={{ fontWeight: 500 }}>{Math.round((d.value / total) * 100)}%</span>
          </div>
        ))}
      </div>
    </div>
  );
}

// ---------- Modal ----------
/** Ochiq oyna/panel Esc tugmasi bilan yopiladi */
function useEscape(open: boolean, onClose: () => void) {
  useEffect(() => {
    if (!open) return;
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [open, onClose]);
}

export function Modal({ open, onClose, title, children, width = 520 }: { open: boolean; onClose: () => void; title: string; children: React.ReactNode; width?: number }) {
  useEscape(open, onClose);
  return (
    <AnimatePresence>
      {open && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }} onClick={onClose}
          style={{ position: 'fixed', inset: 0, zIndex: 50, background: 'rgba(23,20,27,0.32)', display: 'grid', placeItems: 'center', padding: 24 }}>
          <motion.div role="dialog" aria-label={title} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 6 }} transition={{ duration: 0.18, ease }}
            onClick={(e) => e.stopPropagation()} className="glass" style={{ width: '100%', maxWidth: width, maxHeight: 'calc(100vh - 48px)', overflowY: 'auto', padding: 24, boxShadow: '0 20px 50px rgba(23,20,27,0.18)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18 }}>
              <h3 style={{ fontSize: 17, fontWeight: 600 }}>{title}</h3>
              <button onClick={onClose} aria-label="Yopish" className="icon-btn"><X size={16} /></button>
            </div>
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

// ---------- O'ng panel (yozuv tafsiloti) ----------
export function Drawer({ open, onClose, title, sub, children, width = 560 }: { open: boolean; onClose: () => void; title: React.ReactNode; sub?: React.ReactNode; children: React.ReactNode; width?: number }) {
  useEscape(open, onClose);
  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div key="bg" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.15 }} onClick={onClose} style={{ position: 'fixed', inset: 0, zIndex: 40, background: 'rgba(23,20,27,0.18)' }} />
          <motion.aside key="panel" role="dialog" initial={{ x: 40, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: 40, opacity: 0 }} transition={{ duration: 0.2, ease }}
            style={{ position: 'fixed', top: 0, right: 0, bottom: 0, width, maxWidth: '100vw', zIndex: 41, background: 'var(--surface)', borderLeft: '1px solid var(--line)', boxShadow: '-12px 0 40px rgba(23,20,27,0.1)', display: 'flex', flexDirection: 'column' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, padding: '18px 22px', borderBottom: '1px solid var(--line)' }}>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 17, fontWeight: 600 }}>{title}</div>
                {sub && <div className="muted" style={{ fontSize: 13, marginTop: 2 }}>{sub}</div>}
              </div>
              <button onClick={onClose} aria-label="Yopish" className="icon-btn"><X size={16} /></button>
            </div>
            <div style={{ flex: 1, overflowY: 'auto', padding: 22, display: 'grid', gap: 22, alignContent: 'start' }}>{children}</div>
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}

export function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label style={{ display: 'grid', gap: 6, marginBottom: 14 }}>
      <span style={{ fontSize: 13, fontWeight: 500 }}>{label}</span>
      {children}
    </label>
  );
}

/** Kalit — qiymat ro'yxati (tafsilot panellari uchun) */
export function Facts({ rows }: { rows: [React.ReactNode, React.ReactNode][] }) {
  return (
    <dl style={{ display: 'grid', gridTemplateColumns: '150px 1fr', rowGap: 10, columnGap: 16, fontSize: 13.5, margin: 0 }}>
      {rows.map(([k, v], i) => (
        <React.Fragment key={i}>
          <dt className="muted">{k}</dt>
          <dd style={{ margin: 0 }}>{v}</dd>
        </React.Fragment>
      ))}
    </dl>
  );
}

// ---------- Toast ----------
type ToastT = { id: number; text: string; tone: 'ok' | 'bad' | 'info' };
const ToastCtx = createContext<(text: string, tone?: ToastT['tone']) => void>(() => {});
export const useToast = () => useContext(ToastCtx);
export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [list, setList] = useState<ToastT[]>([]);
  const push = useMemo(() => (text: string, tone: ToastT['tone'] = 'ok') => {
    const id = Date.now() + Math.random();
    setList((l) => [...l.slice(-3), { id, text, tone }]);
    setTimeout(() => setList((l) => l.filter((t) => t.id !== id)), 3800);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div aria-live="polite" style={{ position: 'fixed', right: 20, bottom: 20, zIndex: 60, display: 'grid', gap: 8 }}>
        <AnimatePresence>
          {list.map((t) => (
            <motion.div key={t.id} layout initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }}
              style={{ padding: '10px 14px', minWidth: 260, maxWidth: 380, display: 'flex', gap: 10, alignItems: 'center', background: 'var(--text)', color: '#fff', borderRadius: 8, fontSize: 13.5, boxShadow: '0 8px 24px rgba(23,20,27,0.2)' }}>
              <span style={{ width: 7, height: 7, borderRadius: 4, flexShrink: 0, background: t.tone === 'bad' ? '#ff8a80' : t.tone === 'ok' ? '#6fd49b' : '#d9b3dd' }} />
              <span>{t.text}</span>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </ToastCtx.Provider>
  );
}

export function Skeleton({ h = 120 }: { h?: number }) {
  return <div className="shimmer" style={{ height: h }} />;
}

export function ErrorNote({ text }: { text: string }) {
  return (
    <Glass style={{ borderColor: '#ecc9c6', background: '#fdf6f5' }}>
      <b style={{ color: 'var(--bad)' }}>Ma'lumot yuklanmadi</b>
      <div className="muted" style={{ marginTop: 4, fontSize: 13.5 }}>{text}</div>
    </Glass>
  );
}

export function Empty({ text }: { text: string }) {
  return <div className="muted" style={{ padding: 32, textAlign: 'center', fontSize: 13.5 }}>{text}</div>;
}
