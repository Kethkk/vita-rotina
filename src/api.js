export async function apiFetch(path, options = {}) {
  const res = await fetch(path, {
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Erro na requisição (${res.status})`);
  }
  return data;
}

export function formatBRL(value) {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(Number(value) || 0);
}

export function formatDateBR(isoDate) {
  if (!isoDate) return '—';
  const [y, m, d] = isoDate.slice(0, 10).split('-');
  if (!y || !m || !d) return isoDate;
  return `${d}/${m}/${y}`;
}

export function formatDaysLeft(days) {
  if (days < 0) return `Acabou há ${Math.abs(days)}d`;
  if (days === 0) return 'Acaba hoje';
  if (days === 1) return 'Acaba amanhã';
  return `Acaba em ${days} dias`;
}

export function formatExpiryDays(days) {
  if (days === null || days === undefined) return '';
  if (days < 0) return `Venceu há ${Math.abs(days)}d`;
  if (days === 0) return 'Vence hoje';
  if (days === 1) return 'Vence amanhã';
  return `Vence em ${days} dias`;
}

export function expiryBadgeClass(expiryStatus) {
  if (expiryStatus === 'vencido' || expiryStatus === 'vence_breve') return 'badge badge-danger';
  if (expiryStatus === 'vence_atencao') return 'badge badge-warn';
  return 'badge badge-neutral';
}

export function formatDateLongBR(isoDate) {
  if (!isoDate) return '';
  const d = new Date(`${isoDate}T12:00:00Z`);
  return new Intl.DateTimeFormat('pt-BR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  }).format(d);
}

export function statusBadgeClass(status) {
  if (status === 'acabou' || status === 'critico') return 'badge badge-danger';
  if (status === 'atencao') return 'badge badge-warn';
  return 'badge badge-ok';
}

export function progressClass(status) {
  if (status === 'acabou' || status === 'critico') return 'progress-fill danger';
  if (status === 'atencao') return 'progress-fill warn';
  return 'progress-fill ok';
}

export function getGreeting(name) {
  const hour = new Date().getHours();
  let base = 'Olá';
  if (hour >= 5 && hour < 12) base = 'Bom dia';
  else if (hour >= 12 && hour < 18) base = 'Boa tarde';
  else base = 'Boa noite';
  return name ? `${base}, ${name}` : base;
}

export function formatTodayLong() {
  return new Intl.DateTimeFormat('pt-BR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(new Date());
}

export function todayISO() {
  const now = new Date();
  const offset = now.getTimezoneOffset() * 60000;
  return new Date(now.getTime() - offset).toISOString().slice(0, 10);
}

export function addDaysISO(dateStr, days) {
  const d = new Date(`${dateStr}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + Math.max(0, Math.round(Number(days) || 0)));
  return d.toISOString().slice(0, 10);
}

export const MEAL_TYPE_LABELS = {
  cafe: 'Café da Manhã',
  almoco: 'Almoço',
  lanche: 'Lanche',
  jantar: 'Jantar',
  ceia: 'Ceia',
};
