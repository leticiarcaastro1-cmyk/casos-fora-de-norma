'use client';
import { CAMPOS_EDITAVEIS, CAMPOS_NUMERICOS, ETAPAS, UFS, type Caso, type CasoEditavel } from '@/lib/types';

export type FormCaso = Record<keyof CasoEditavel, string>;

export const formVazio = (pauta: string): FormCaso => {
  const f = {} as FormCaso;
  CAMPOS_EDITAVEIS.forEach((k) => (f[k] = ''));
  f.etapa = 'nova';
  f.pauta = pauta;
  return f;
};

export const paraForm = (c: Caso): FormCaso => {
  const f = {} as FormCaso;
  CAMPOS_EDITAVEIS.forEach((k) => {
    const v = c[k];
    f[k] =
      v == null
        ? ''
        : k === 'qtd_vidas'
          ? Number(v).toLocaleString('pt-BR')
          : k === 'custo_sol' || k === 'custo_alt' || k === 'sinistralidade'
          ? Number(v).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
          : String(v);
  });
  return f;
};

const ehNum = (k: string) => (CAMPOS_NUMERICOS as readonly string[]).includes(k);

/** Aceita "13.380,36", "13380,36", "13380.36" e "R$ 13.380,36". */
export function parseNum(v: string, inteiro = false): number | null {
  const t = v.trim().replace(/^R\$\s*/i, '').replace(/\s*%$/, '');
  if (!t) return null;
  if (inteiro) return /^[0-9.\s]+$/.test(t) ? Number(t.replace(/[.\s]/g, '')) : NaN; // "5.509" = 5509
  const s = t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : t;
  return Number(s);
}
const INTEIROS = ['idade', 'qtd_vidas'];

/** Converte o formulário para gravar. Com `base`, devolve só o que mudou. */
export function deForm(f: FormCaso, base?: FormCaso): Partial<CasoEditavel> {
  const out: Record<string, unknown> = {};
  CAMPOS_EDITAVEIS.forEach((k) => {
    if (base && f[k].trim() === base[k].trim()) return;
    const v = f[k].trim();
    if (ehNum(k)) {
      const n = parseNum(v, INTEIROS.includes(k));
      out[k] = n == null || Number.isNaN(n) ? null : n;
    } else if (k === 'pauta') out[k] = v || null;
    else out[k] = v || null;
  });
  if ('etapa' in out && !out.etapa) out.etapa = 'nova';
  return out as Partial<CasoEditavel>;
}

/** Aceita "13.380,36" e "13380.36"; avisa se não for número. */
export function numeroInvalido(f: FormCaso) {
  for (const k of CAMPOS_NUMERICOS) {
    const n = parseNum(f[k], INTEIROS.includes(k));
    if (n != null && Number.isNaN(n)) return k;
  }
  return null;
}

type Campo = { k: keyof CasoEditavel; rot: string; tipo?: 'texto' | 'area' | 'data' | 'num' | 'etapa' | 'uf'; largo?: boolean; ph?: string };
export const GRUPOS: { titulo: string; campos: Campo[] }[] = [
  {
    titulo: 'Beneficiário',
    campos: [
      { k: 'nome', rot: 'Beneficiário' },
      { k: 'carteira', rot: 'Carteira' },
      { k: 'idade', rot: 'Idade', tipo: 'num' },
      { k: 'filial', rot: 'Filial / Cidade' },
      { k: 'uf', rot: 'Estado (UF)', tipo: 'uf' },
      { k: 'plano', rot: 'Plano' },
      { k: 'contrato', rot: 'Contrato (empresa/individual)' },
      { k: 'qtd_vidas', rot: 'Qtd. vidas', tipo: 'num', ph: 'ex.: 1.087' },
      { k: 'sinistralidade', rot: 'Sinistralidade (%)', tipo: 'num', ph: 'ex.: 66,88' },
    ],
  },
  {
    titulo: 'Solicitação',
    campos: [
      { k: 'origem', rot: 'Origem do pedido', largo: true },
      { k: 'solicitacao', rot: 'Solicitação', largo: true },
      { k: 'especialidade', rot: 'Especialidade (obrigatória)', ph: 'Ex.: Dermatologia' },
      { k: 'contexto', rot: 'Contexto clínico', tipo: 'area', largo: true },
      { k: 'custo_sol', rot: 'Custo solicitado (R$)', tipo: 'num', ph: 'ex.: 13.380,36' },
      { k: 'base_custo', rot: 'Base do custo', ph: 'Mensal / Indução / Manutenção' },
      { k: 'alternativa', rot: 'Alternativa (protocolo)' },
      { k: 'custo_alt', rot: 'Custo alternativa (R$)', tipo: 'num' },
    ],
  },
  {
    titulo: 'Fidelização e decisão',
    campos: [
      { k: 'etapa', rot: 'Etapa', tipo: 'etapa' },
      { k: 'pauta', rot: 'Data da pauta', tipo: 'data' },
      { k: 'tratativa', rot: 'Resumo da tratativa', tipo: 'area', largo: true },
      { k: 'desfecho', rot: 'Desfecho / próximo passo', ph: 'Ex.: Aguardar consulta' },
      { k: 'sugestao', rot: 'Sugestão da Fidelização' },
      { k: 'deliberacao', rot: 'Deliberação', tipo: 'area', largo: true },
      { k: 'resolucao', rot: 'Como foi resolvido (sem deliberação)', tipo: 'area', largo: true },
    ],
  },
];

export function CasoForm({
  valores,
  onChange,
  desfechos,
  sujos,
  ocultar = [],
  especialidades = [],
}: {
  valores: FormCaso;
  onChange: (k: keyof CasoEditavel, v: string) => void;
  desfechos: string[];
  sujos?: Set<string>;
  ocultar?: (keyof CasoEditavel)[];
  especialidades?: string[];
}) {
  return (
    <div className="form-caso">
      <datalist id="desfechos">
        {desfechos.map((d) => (
          <option key={d} value={d} />
        ))}
      </datalist>
      <datalist id="especialidades">
        {especialidades.map((d) => (
          <option key={d} value={d} />
        ))}
      </datalist>
      {GRUPOS.map((g) => (
        <fieldset key={g.titulo}>
          <legend>{g.titulo}</legend>
          <div className="fg">
            {g.campos
              .filter((c) => !ocultar.includes(c.k))
              .filter((c) => c.k !== 'resolucao' || valores.etapa === 'resolvido' || !!valores.resolucao)
              .map((c) => {
                const cls = `campo${c.largo ? ' w' : ''}${sujos?.has(c.k) ? ' sujo' : ''}`;
                const v = valores[c.k];
                const set = (x: string) => onChange(c.k, x);
                return (
                  <label key={c.k} className={cls}>
                    {c.rot}
                    {c.tipo === 'area' ? (
                      <textarea rows={c.k === 'contexto' ? 3 : 2} value={v} onChange={(e) => set(e.target.value)} />
                    ) : c.tipo === 'etapa' ? (
                      <select value={v} onChange={(e) => set(e.target.value)}>
                        {ETAPAS.map((e) => (
                          <option key={e.id} value={e.id}>
                            {e.nome}
                          </option>
                        ))}
                      </select>
                    ) : c.tipo === 'uf' ? (
                      <select value={v} onChange={(e) => set(e.target.value)}>
                        <option value="">—</option>
                        {UFS.map((u) => (
                          <option key={u} value={u}>
                            {u}
                          </option>
                        ))}
                      </select>
                    ) : c.tipo === 'data' ? (
                      <input type="date" value={v} onChange={(e) => set(e.target.value)} />
                    ) : (
                      <input
                        value={v}
                        inputMode={c.tipo === 'num' ? 'decimal' : undefined}
                        placeholder={c.ph}
                        list={c.k === 'desfecho' ? 'desfechos' : c.k === 'especialidade' ? 'especialidades' : undefined}
                        required={c.k === 'nome' || c.k === 'especialidade'}
                        onChange={(e) => set(e.target.value)}
                      />
                    )}
                  </label>
                );
              })}
          </div>
        </fieldset>
      ))}
    </div>
  );
}
