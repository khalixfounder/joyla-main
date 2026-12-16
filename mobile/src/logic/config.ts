import { useEffect, useState } from 'react';
import { api } from '../api';
import { RULES } from './rules';

/** Server sozlamalari (demo rejim: "Keldim" va QR istalgan vaqtda — mijozga ko'rsatish uchun) */
export interface ServerConfig { demo: boolean; arriveBeforeMin: number; minLeadMin?: number }
let cache: ServerConfig | null = null;
let pending: Promise<ServerConfig> | null = null;
const load = () => (pending ??= api<ServerConfig>('/booking/config').then((c) => {
  // Server qoidasi (masalan demo: darhol bron) — klient hisob-kitobi ham shunga moslashadi
  if (typeof c.minLeadMin === 'number') RULES.minLeadHours = c.minLeadMin / 60;
  return (cache = c);
}).catch(() => (cache = { demo: false, arriveBeforeMin: 60 })));

export function useServerConfig(): ServerConfig {
  const [c, setC] = useState<ServerConfig>(cache ?? { demo: false, arriveBeforeMin: 60 });
  useEffect(() => { if (!cache) load().then(setC); }, []);
  return c;
}

// Ilova ochilishi bilan bir marta yuklanadi
load();
