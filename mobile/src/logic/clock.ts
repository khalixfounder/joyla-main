// Ilova vaqti. Demo rejimda vaqtni oldinga surish mumkin (davr yangilanishi, eslatmalarni sinash uchun).
let offsetMs = 0;

export const setClockOffset = (ms: number) => {
  offsetMs = ms;
};
export const clockOffset = () => offsetMs;
export const nowMs = () => Date.now() + offsetMs;
export const now = () => new Date(nowMs());

export const HOUR = 3600_000;
export const DAY = 86400_000;
export const MINUTE_MS = 60_000;
