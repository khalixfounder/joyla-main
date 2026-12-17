import { Eye, EyeOff } from 'lucide-react';
import { useState } from 'react';
import { api, session, API } from '../api';
import { Button } from '../ui';

export function Login({ onDone }: { onDone: () => void }) {
  const [phone, setPhone] = useState('+998 ');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [step, setStep] = useState<'phone' | 'password' | 'newpass'>('phone');
  const [next, setNext] = useState('');
  const [temp, setTemp] = useState<string | null>(null);
  const phoneOk = phone.replace(/\D/g, '').length === 12;

  const check = async () => {
    setBusy(true);
    setErr(null);
    try {
      const r = await api<{ method: 'password' | 'otp' }>('/auth/check', { method: 'POST', body: { phone } });
      if (r.method === 'password') setStep('password');
      else setErr('Bu raqam administratorga tegishli emas. Mijoz yoki hamkor ilovasi orqali kiring.');
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const submit = async () => {
    if (step === 'phone') return check();
    setBusy(true);
    setErr(null);
    try {
      if (step === 'newpass' && temp) {
        const res = await fetch(API + '/auth/password', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + temp }, body: JSON.stringify({ current: password, next }) });
        if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || 'Xatolik');
        session.set(temp);
        return onDone();
      }
      const r = await api<{ token: string; user?: { mustChangePassword?: boolean } }>('/auth/login', { method: 'POST', body: { phone, password } });
      if (r.user?.mustChangePassword) { setTemp(r.token); setNext(''); setStep('newpass'); return; }
      session.set(r.token);
      onDone();
    } catch (e) {
      setErr((e as Error).message);
      if (step !== 'newpass') setPassword('');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={{ height: '100%', display: 'grid', placeItems: 'center', padding: 24 }}>
      <div style={{ width: 380 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 28 }}>
          <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="JoySpace" width={36} height={36} style={{ borderRadius: 10 }} />
          <div style={{ lineHeight: 1.2 }}>
            <div style={{ fontWeight: 600, fontSize: 16 }}>JoySpace</div>
            <div className="muted" style={{ fontSize: 12.5 }}>Boshqaruv paneli</div>
          </div>
        </div>
        <form className="glass" style={{ padding: 28 }} onSubmit={(e) => (e.preventDefault(), submit())}>
          <h1 style={{ fontSize: 20, fontWeight: 600 }}>Administrator sifatida kirish</h1>
          <p className="muted" style={{ marginTop: 6, marginBottom: 22, fontSize: 13.5 }}>{step === 'phone' ? 'Telefon raqamingizni kiriting.' : step === 'newpass' ? 'Yangi shaxsiy parol qo\'ying.' : 'Parolingizni kiriting.'}</p>
          <label style={{ display: 'grid', gap: 6, marginBottom: 14 }}>
            <span style={{ fontSize: 13, fontWeight: 500 }}>Telefon raqami</span>
            <span style={{ position: 'relative' }}>
              <input className="input num" value={phone} onChange={(e) => { setPhone(e.target.value); if (step === 'password') { setStep('phone'); setPassword(''); } }} inputMode="tel" autoComplete="username" autoFocus style={{ height: 42, fontSize: 15, width: '100%' }} />
              {step === 'password' && <button type="button" onClick={() => { setStep("phone"); setPassword(""); setErr(null); }} style={{ position: "absolute", right: 10, top: 11, fontSize: 13, background: "none", border: 0, color: "var(--plum)", cursor: "pointer", fontWeight: 500 }}>O'zgartirish</button>}
            </span>
          </label>
          {step !== 'phone' && <label style={{ display: 'grid', gap: 6 }}>
            <span style={{ fontSize: 13, fontWeight: 500 }}>Parol</span>
            <span style={{ position: 'relative' }}>
              <input className="input" type={show ? 'text' : 'password'} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" autoFocus style={{ height: 42, fontSize: 15, paddingRight: 44 }} />
              <button type="button" onClick={() => setShow(!show)} aria-label={show ? 'Parolni yashirish' : 'Parolni ko\'rsatish'} className="icon-btn" style={{ position: 'absolute', right: 6, top: 6 }}>
                {show ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </span>
          </label>}
          {step === 'newpass' && <label style={{ display: 'grid', gap: 6, marginTop: 14 }}>
            <span style={{ fontSize: 13, fontWeight: 500 }}>Yangi parol (kamida 6 belgi)</span>
            <input className="input" type={show ? 'text' : 'password'} value={next} onChange={(e) => setNext(e.target.value)} autoComplete="new-password" autoFocus style={{ height: 42, fontSize: 15 }} />
          </label>}
          {err && <div role="alert" style={{ color: 'var(--bad)', fontSize: 13.5, marginTop: 12 }}>{err}</div>}
          <div style={{ marginTop: 20, display: 'grid' }}>
            <Button type="submit" loading={busy} disabled={!phoneOk || (step === 'password' && password.length < 1) || (step === 'newpass' && next.length < 6)}>{step === 'phone' ? 'Davom etish' : step === 'newpass' ? 'Saqlash va kirish' : 'Kirish'}</Button>
          </div>
        </form>
      </div>
    </div>
  );
}
