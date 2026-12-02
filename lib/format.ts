export const brl = (v: number | null | undefined) =>
  v == null || Number.isNaN(Number(v))
    ? '—'
    : 'R$ ' + Number(v).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** 2026-11-24 → 24/11/2026 */
export const fd = (d: string | null | undefined) =>
  d ? d.slice(0, 10).split('-').reverse().join('/') : '';

/** 2026-11-24 → 24/11 */
export const fdc = (d: string | null | undefined) => (d ? fd(d).slice(0, 5) : '');

export const fdh = (iso: string | null | undefined) => {
  if (!iso) return '';
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? ''
    : d.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
};

/** "há 5 min", "há 2 h", "ontem", "24/11" */
export const relativo = (iso: string | null | undefined) => {
  if (!iso) return '';
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return '';
  const s = Math.max(0, (Date.now() - t) / 1000);
  if (s < 60) return 'agora';
  if (s < 3600) return `há ${Math.floor(s / 60)} min`;
  if (s < 86400) return `há ${Math.floor(s / 3600)} h`;
  if (s < 172800) return 'ontem';
  return fdc(new Date(t).toISOString());
};

/** Data local de hoje em AAAA-MM-DD (sem o bug de fuso do toISOString). */
export const hoje = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export const filialCurta = (f: string | null | undefined) => {
  const raw = String(f || '');
  const m = raw.match(/\(\s*Filial\s+([^)]+)\)/i);
  if (m) return m[1].trim();
  return raw.split(/[(/]/)[0].replace(/\s*-\s*[A-Z]{2}\s*$/, '').trim() || '—';
};

export const iniciais = (nome: string | null | undefined) =>
  String(nome || '?')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join('');

export const normaliza = (s: string) =>
  s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
