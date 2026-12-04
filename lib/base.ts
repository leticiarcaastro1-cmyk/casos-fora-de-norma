/*
 * Base de solicitações pendentes (exportação do Power BI "Análise de SLA, por Beneficiário")
 * e regras de sugestão de casos para a Fidelização.
 */
import type { Caso } from './types';

export interface Pendencia {
  id?: string;
  carteira: string;
  beneficiario: string;
  procedimento: string;
  cod_proc: string | null;
  cod_autorizacao: string | null;
  data_canais: string | null;
  data_fim: string | null;
  sla_total: number | null;
  sla_sigo: number | null;
  status_sla: string | null;
  uf: string | null;
  operadora: string | null;
  tipo_rede: string | null;
  divisao: string | null;
  operador: string | null;
  pendencia_especial: string | null;
  posto: string | null;
  medico_solicitante: string | null;
  cidade_prestador: string | null;
}

/* ---------------- Regras ---------------- */
/** Palavras procuradas na coluna Procedimento (sem acento, minúsculas; pega singular e plural). */
export const PALAVRAS = ['imunobiologic', 'tumor', 'quimioterap', 'antineoplasic', 'oncologic'];
export const PALAVRAS_TEXTO = 'imunobiológica, tumores, quimioterapia, antineoplásica ou oncológica';
export const SLA_SUGESTAO = 9; // gerentes: a partir do D9
export const SLA_ATUACAO = 12; // administradoras: a partir do D12

export const semAcento = (s: string | null | undefined) =>
  String(s ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();

export const temPalavra = (procedimento: string) => {
  const p = semAcento(procedimento);
  return PALAVRAS.some((k) => p.includes(k));
};

const normCarteira = (c: string | null | undefined) => String(c ?? '').trim().toUpperCase();

export interface Sugestao {
  carteira: string;
  beneficiario: string;
  sla: number; // maior SLA total entre as autorizações
  itens: Pendencia[]; // autorizações que se encaixam na regra
}

/** Agrupa por beneficiário (carteira) e devolve quem bate a regra e ainda NÃO está no sistema. */
export function sugestoes(pendencias: Pendencia[], casos: Caso[], minimo: number): Sugestao[] {
  const noSistema = new Set(casos.map((c) => normCarteira(c.carteira)).filter(Boolean));
  const grupos = new Map<string, Sugestao>();
  for (const p of pendencias) {
    if (p.sla_total == null || p.sla_total < minimo || !temPalavra(p.procedimento)) continue;
    const k = normCarteira(p.carteira);
    if (!k || noSistema.has(k)) continue;
    const g = grupos.get(k) ?? { carteira: k, beneficiario: p.beneficiario, sla: 0, itens: [] };
    g.itens.push(p);
    g.sla = Math.max(g.sla, p.sla_total);
    grupos.set(k, g);
  }
  return [...grupos.values()].sort((a, b) => b.sla - a.sla || a.beneficiario.localeCompare(b.beneficiario));
}

const unicos = (l: (string | null | undefined)[]) => [...new Set(l.map((x) => (x ?? '').trim()).filter(Boolean))];

/** Campos do Novo caso preenchidos a partir da base. */
export function preenchimento(s: Sugestao) {
  const p0 = s.itens[0];
  const procs = unicos(s.itens.map((i) => (i.cod_proc ? `${i.procedimento} (${i.cod_proc})` : i.procedimento)));
  const auts = unicos(s.itens.map((i) => i.cod_autorizacao));
  const medicos = unicos(s.itens.map((i) => i.medico_solicitante));
  const chaveData = (d: string) => d.split('/').reverse().join(''); // dd/mm/aaaa → aaaammdd
  const entrada = unicos(s.itens.map((i) => (i.data_canais || '').slice(0, 10))).sort(
    (x, y) => chaveData(x).localeCompare(chaveData(y)),
  )[0];
  const origem = [
    medicos.length ? `Médico solicitante: ${medicos.join(', ')}` : '',
    auts.length ? `Autorização SIGO: ${auts.join(', ')}` : '',
    entrada ? `Entrada canais digitais: ${entrada}` : '',
    `SLA total na base: ${s.sla} D${p0.status_sla ? ` (${p0.status_sla})` : ''}`,
  ]
    .filter(Boolean)
    .join(' · ');
  return {
    nome: s.beneficiario,
    carteira: s.carteira,
    filial: [p0.cidade_prestador, p0.uf].filter(Boolean).join(' - '),
    uf: p0.uf ?? '',
    plano: p0.divisao ?? '',
    solicitacao: procs.join(' + '),
    origem,
  };
}

/* ---------------- Leitura do arquivo ---------------- */
const norm = (s: unknown) =>
  semAcento(String(s ?? ''))
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

/** Nome da coluna no arquivo (normalizado) → campo da pendência. */
const COLUNAS: [keyof Pendencia, (h: string) => boolean][] = [
  ['data_canais', (h) => h.startsWith('data canais')],
  ['data_fim', (h) => h.startsWith('data fim')],
  ['cod_autorizacao', (h) => h.startsWith('cod autoriza') || h === 'cd autorizacao senha'],
  ['operador', (h) => h.startsWith('operador')],
  ['carteira', (h) => h.startsWith('carteir')],
  ['beneficiario', (h) => h === 'beneficiario' || h === 'nm beneficiario'],
  ['divisao', (h) => h.startsWith('divisao')],
  ['cod_proc', (h) => h === 'cod proc' || h === 'cd procedimento' || h === 'cod procedimento'],
  ['procedimento', (h) => h === 'procedimento' || h === 'nm procedimento'],
  ['sla_sigo', (h) => h === 'sla sigo'],
  ['sla_total', (h) => h === 'sla total'],
  ['status_sla', (h) => h.startsWith('status sla')],
  ['tipo_rede', (h) => h === 'tipo rede'],
  ['uf', (h) => h === 'uf'],
  ['operadora', (h) => h === 'operadora'],
  ['pendencia_especial', (h) => h.startsWith('pendencia especial')],
  ['posto', (h) => h === 'posto'],
  ['medico_solicitante', (h) => h === 'medico solicitante'],
  ['cidade_prestador', (h) => h === 'cidade prestador'],
];
const OBRIGATORIAS: (keyof Pendencia)[] = ['carteira', 'beneficiario', 'procedimento', 'sla_total'];
const NOMES: Record<string, string> = {
  carteira: 'Carteirinha',
  beneficiario: 'Beneficiário',
  procedimento: 'Procedimento',
  sla_total: 'SLA, Total',
};

const pad = (n: number) => String(n).padStart(2, '0');
function texto(v: unknown): string {
  if (v == null) return '';
  if (v instanceof Date) {
    // datas do Excel chegam como horário "de parede" em UTC
    return `${pad(v.getUTCDate())}/${pad(v.getUTCMonth() + 1)}/${v.getUTCFullYear()} ${pad(v.getUTCHours())}:${pad(v.getUTCMinutes())}`;
  }
  return String(v).trim();
}
/** "17 D", "09 D", 17 → 17 */
function dias(v: unknown): number | null {
  if (typeof v === 'number') return Math.round(v);
  const m = String(v ?? '').match(/-?\d+/);
  return m ? parseInt(m[0], 10) : null;
}

function parseCsv(txt: string): unknown[][] {
  const sep = (txt.split('\n')[0].match(/;/g) || []).length > (txt.split('\n')[0].match(/,/g) || []).length ? ';' : ',';
  const linhas: unknown[][] = [];
  let campo = '', linha: string[] = [], aspas = false;
  for (let i = 0; i < txt.length; i++) {
    const c = txt[i];
    if (aspas) {
      if (c === '"' && txt[i + 1] === '"') { campo += '"'; i++; }
      else if (c === '"') aspas = false;
      else campo += c;
    } else if (c === '"') aspas = true;
    else if (c === sep) { linha.push(campo); campo = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && txt[i + 1] === '\n') i++;
      linha.push(campo); linhas.push(linha); linha = []; campo = '';
    } else campo += c;
  }
  if (campo || linha.length) { linha.push(campo); linhas.push(linha); }
  return linhas;
}

export interface Leitura {
  linhas: Pendencia[];
  ignoradas: number;
  colunasFaltando: string[];
}

/* Leitor de .xlsx próprio: aceita a exportação do Power BI (células sem referência, texto em linha). */
const NS_MAIN = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const colIdx = (ref: string) => {
  const m = ref.match(/^[A-Z]+/);
  if (!m) return -1;
  let n = 0;
  for (const ch of m[0]) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
};
async function lerXlsx(arquivo: File): Promise<unknown[][]> {
  const { unzipSync, strFromU8 } = await import('fflate');
  const z = unzipSync(new Uint8Array(await arquivo.arrayBuffer()));
  const xml = (nome: string) => {
    const k = Object.keys(z).find((x) => x.replace(/^\//, '').toLowerCase() === nome.toLowerCase());
    return k ? new DOMParser().parseFromString(strFromU8(z[k]).replace(/^\uFEFF/, ''), 'application/xml') : null;
  };
  const textoDe = (el: Element) =>
    Array.from(el.getElementsByTagNameNS(NS_MAIN, 't'))
      .map((t) => t.textContent ?? '')
      .join('');
  const ss = xml('xl/sharedStrings.xml');
  const compart = ss ? Array.from(ss.getElementsByTagNameNS(NS_MAIN, 'si')).map(textoDe) : [];
  // primeira planilha do arquivo
  let caminho = 'xl/worksheets/sheet1.xml';
  const wb = xml('xl/workbook.xml');
  const rels = xml('xl/_rels/workbook.xml.rels');
  const primeira = wb?.getElementsByTagNameNS(NS_MAIN, 'sheet')[0];
  const rid = primeira?.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id');
  if (rid && rels) {
    const rel = Array.from(rels.getElementsByTagName('Relationship')).find((r) => r.getAttribute('Id') === rid);
    const alvo = rel?.getAttribute('Target');
    if (alvo) caminho = alvo.startsWith('/') ? alvo.slice(1) : 'xl/' + alvo.replace(/^\.\//, '');
  }
  const sh = xml(caminho);
  if (!sh) throw new Error('planilha não encontrada');
  const linhas: unknown[][] = [];
  for (const row of Array.from(sh.getElementsByTagNameNS(NS_MAIN, 'row'))) {
    const vals: unknown[] = [];
    let pos = 0;
    for (const c of Array.from(row.getElementsByTagNameNS(NS_MAIN, 'c'))) {
      const ref = c.getAttribute('r');
      if (ref && colIdx(ref) >= 0) pos = colIdx(ref);
      const t = c.getAttribute('t');
      const v = c.getElementsByTagNameNS(NS_MAIN, 'v')[0]?.textContent ?? '';
      let val: unknown = '';
      if (t === 'inlineStr') val = textoDe(c);
      else if (t === 's') val = compart[parseInt(v, 10)] ?? '';
      else if (t === 'str' || t === 'b' || t === 'e') val = v;
      else if (v !== '') val = Number(v);
      vals[pos++] = val;
    }
    linhas.push(vals);
  }
  return linhas;
}

/** Número de série do Excel (ex.: 46350.65) → "24/11/2026 15:44" */
function dataExcel(v: unknown): string {
  if (typeof v !== 'number' || !isFinite(v) || v < 20000 || v > 80000) return texto(v);
  return texto(new Date(Math.round((v - 25569) * 86400000)));
}

export async function lerArquivo(arquivo: File): Promise<Leitura> {
  let tabela: unknown[][];
  if (/\.csv$/i.test(arquivo.name)) {
    tabela = parseCsv((await arquivo.text()).replace(/^\uFEFF/, ''));
  } else {
    tabela = await lerXlsx(arquivo);
  }
  // acha a linha de cabeçalho (a primeira que tem "Carteirinha" e "Procedimento")
  const iCab = tabela.findIndex((r) => {
    const hs = r.map(norm);
    return hs.some((h) => h.startsWith('carteir')) && hs.includes('procedimento');
  });
  if (iCab < 0) return { linhas: [], ignoradas: 0, colunasFaltando: OBRIGATORIAS.map((k) => NOMES[k]) };
  const cab = tabela[iCab].map(norm);
  const idx: Partial<Record<keyof Pendencia, number>> = {};
  for (const [campo, teste] of COLUNAS) {
    const i = cab.findIndex((h) => teste(h));
    if (i >= 0 && idx[campo] == null) idx[campo] = i;
  }
  const faltando = OBRIGATORIAS.filter((k) => idx[k] == null).map((k) => NOMES[k]);
  if (faltando.length) return { linhas: [], ignoradas: 0, colunasFaltando: faltando };

  const pega = (r: unknown[], k: keyof Pendencia) => (idx[k] == null ? '' : texto(r[idx[k]!]));
  const linhas: Pendencia[] = [];
  let ignoradas = 0;
  for (const r of tabela.slice(iCab + 1)) {
    const carteira = pega(r, 'carteira').toUpperCase();
    const beneficiario = pega(r, 'beneficiario');
    const procedimento = pega(r, 'procedimento');
    if (!carteira || !beneficiario || !procedimento) {
      ignoradas++; // linha "Total", "Filtros aplicados", vazias
      continue;
    }
    linhas.push({
      carteira,
      beneficiario,
      procedimento,
      cod_proc: pega(r, 'cod_proc') || null,
      cod_autorizacao: pega(r, 'cod_autorizacao') || null,
      data_canais: (idx.data_canais == null ? '' : dataExcel(r[idx.data_canais])) || null,
      data_fim: (idx.data_fim == null ? '' : dataExcel(r[idx.data_fim])) || null,
      sla_total: idx.sla_total == null ? null : dias(r[idx.sla_total]),
      sla_sigo: idx.sla_sigo == null ? null : dias(r[idx.sla_sigo]),
      status_sla: pega(r, 'status_sla') || null,
      uf: pega(r, 'uf') || null,
      operadora: pega(r, 'operadora') || null,
      tipo_rede: pega(r, 'tipo_rede') || null,
      divisao: pega(r, 'divisao') || null,
      operador: pega(r, 'operador') || null,
      pendencia_especial: pega(r, 'pendencia_especial') || null,
      posto: pega(r, 'posto') || null,
      medico_solicitante: pega(r, 'medico_solicitante') || null,
      cidade_prestador: pega(r, 'cidade_prestador') || null,
    });
  }
  return { linhas, ignoradas, colunasFaltando: [] };
}

/* ---------------- Lembrete de atualização (manhã, tarde, noite) ---------------- */
export const TURNOS = [
  { nome: 'manhã', inicio: 6 },
  { nome: 'tarde', inicio: 12 },
  { nome: 'noite', inicio: 18 },
];
/** Turno atual e o horário em que começou; antes das 6h não há turno. */
export function turnoAtual(agora = new Date()) {
  const h = agora.getHours();
  const t = [...TURNOS].reverse().find((x) => h >= x.inicio);
  if (!t) return null;
  const inicio = new Date(agora);
  inicio.setHours(t.inicio, 0, 0, 0);
  return { ...t, inicioEm: inicio, chave: `${inicio.toDateString()}-${t.nome}` };
}
