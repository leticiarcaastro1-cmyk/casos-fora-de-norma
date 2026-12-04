'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { atualizarCaso, useCasos } from '@/lib/dados';
import { ETAPAS, UFS, encerrado, type Caso, type Etapa } from '@/lib/types';
import { brl, fd, fdc, filialCurta, normaliza, relativo } from '@/lib/format';
import { Deliberar } from '@/components/Deliberar';
import { useToast } from '@/components/ui';

const LIMITE_DELIBERADOS = 12;

export default function Fila() {
  const { casos, erro } = useCasos();
  const router = useRouter();
  const toast = useToast();
  const [busca, setBusca] = useState('');
  const [pauta, setPauta] = useState('');
  const [uf, setUf] = useState('');
  const [arrastando, setArrastando] = useState<string | null>(null);
  const [sobre, setSobre] = useState<Etapa | null>(null);
  const [deliberar, setDeliberar] = useState<Caso | null>(null);
  const [resolver, setResolver] = useState<Caso | null>(null);
  const [verTodos, setVerTodos] = useState<Record<string, boolean>>({});

  const pautas = useMemo(
    () => [...new Set((casos ?? []).map((c) => c.pauta).filter(Boolean) as string[])].sort().reverse(),
    [casos],
  );
  const ufsUsadas = useMemo(() => new Set((casos ?? []).map((c) => c.uf).filter(Boolean) as string[]), [casos]);
  const semUf = useMemo(() => (casos ?? []).filter((c) => !c.uf).length, [casos]);
  const desfechos = useMemo(
    () => [...new Set((casos ?? []).map((c) => c.desfecho).filter(Boolean) as string[])].sort(),
    [casos],
  );

  const filtrados = useMemo(() => {
    const q = normaliza(busca.trim());
    return (casos ?? []).filter(
      (c) =>
        (!pauta || c.pauta === pauta) &&
        (!uf || (uf === '-' ? !c.uf : c.uf === uf)) &&
        (!q ||
          normaliza(
            [c.nome, c.carteira, c.filial, c.uf, c.especialidade, c.solicitacao, c.desfecho, c.plano, c.contrato, c.origem].join(' '),
          ).includes(q)),
    );
  }, [casos, busca, pauta, uf]);

  const porEtapa = useMemo(() => {
    const m: Record<Etapa, Caso[]> = { nova: [], tratativa: [], aguardando: [], pauta: [], deliberado: [], resolvido: [] };
    filtrados.forEach((c) => (m[c.etapa] ?? m.nova).push(c));
    (Object.keys(m) as Etapa[]).forEach((k) =>
      m[k].sort((a, b) =>
        encerrado(k)
          ? (b.data_resolucao ?? '').localeCompare(a.data_resolucao ?? '') || b.updated_at.localeCompare(a.updated_at)
          : (a.pauta ?? '9999').localeCompare(b.pauta ?? '9999') || a.nome.localeCompare(b.nome),
      ),
    );
    return m;
  }, [filtrados]);

  const ativos = filtrados.filter((c) => !encerrado(c.etapa));
  const custoAberto = ativos.reduce((s, c) => s + (Number(c.custo_sol) || 0), 0);
  const semCusto = ativos.filter((c) => c.custo_sol == null).length;

  async function mover(c: Caso, para: Etapa) {
    if (c.etapa === para) return;
    if (para === 'deliberado') {
      setDeliberar(c);
      return;
    }
    if (para === 'resolvido') {
      setResolver(c);
      return;
    }
    try {
      await atualizarCaso(c.id, { etapa: para });
      toast(`${c.nome.split(' ')[0]} → ${ETAPAS.find((e) => e.id === para)!.nome}`);
    } catch (er: any) {
      toast(er.message, 'erro');
    }
  }

  function exportar() {
    const cols: [keyof Caso, string][] = [
      ['pauta', 'Data da pauta'], ['etapa', 'Etapa'], ['nome', 'Beneficiário'], ['carteira', 'Carteira'],
      ['idade', 'Idade'], ['filial', 'Filial'], ['uf', 'Estado'], ['plano', 'Plano'], ['contrato', 'Contrato'],
      ['qtd_vidas', 'Qtd. vidas'], ['sinistralidade', 'Sinistralidade (%)'],
      ['origem', 'Origem do pedido'], ['solicitacao', 'Solicitação'], ['especialidade', 'Especialidade'], ['contexto', 'Contexto clínico'],
      ['custo_sol', 'Custo solicitado (R$)'], ['base_custo', 'Base do custo'], ['alternativa', 'Alternativa'],
      ['custo_alt', 'Custo alternativa (R$)'], ['tratativa', 'Resumo da tratativa'], ['desfecho', 'Desfecho'],
      ['sugestao', 'Sugestão Fid'], ['deliberacao', 'Deliberação'], ['resolucao', 'Como foi resolvido (sem deliberação)'],
      ['data_resolucao', 'Data de encerramento'],
      ['updated_by_nome', 'Última alteração por'], ['updated_at', 'Última alteração em'],
    ];
    const cel = (k: keyof Caso, c: Caso) => {
      let v: unknown = c[k];
      if (v == null) return '';
      if (k === 'pauta' || k === 'data_resolucao') v = fd(String(v));
      else if (k === 'updated_at') v = new Date(String(v)).toLocaleString('pt-BR');
      else if (k === 'etapa') v = ETAPAS.find((e) => e.id === v)?.nome ?? v;
      else if (typeof v === 'number') v = String(v).replace('.', ',');
      const s = String(v).replace(/\r?\n/g, ' ');
      return /[;"]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const csv =
      '﻿' + cols.map((c) => c[1]).join(';') + '\n' + filtrados.map((c) => cols.map(([k]) => cel(k, c)).join(';')).join('\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `casos-fora-de-norma${pauta ? '-' + pauta : ''}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }

  if (erro) return <div className="aviso erro">Não foi possível carregar os casos: {erro}</div>;

  return (
    <>
      <div className="barra">
        <input
          className="busca"
          placeholder="Buscar beneficiário, carteira, filial, medicamento…"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
        />
        <label className="mut">
          Pauta{' '}
          <select value={pauta} onChange={(e) => setPauta(e.target.value)}>
            <option value="">Todas</option>
            {pautas.map((p) => (
              <option key={p} value={p}>
                {fd(p)}
              </option>
            ))}
          </select>
        </label>
        <label className="mut">
          Estado{' '}
          <select value={uf} onChange={(e) => setUf(e.target.value)}>
            <option value="">Todos</option>
            {UFS.filter((u) => ufsUsadas.has(u)).map((u) => (
              <option key={u} value={u}>
                {u}
              </option>
            ))}
            {semUf > 0 && <option value="-">Sem estado</option>}
          </select>
        </label>
        <span className="sp" />
        <span className="resumo">
          <b>{ativos.length}</b> em aberto · <b>{brl(custoAberto)}</b> solicitados
          {semCusto > 0 && <span className="mut"> ({semCusto} sem custo)</span>}
        </span>
        <button className="b-lin" onClick={exportar} disabled={!filtrados.length}>
          Baixar planilha
        </button>
      </div>

      {!casos ? (
        <div className="centro mut">Carregando casos…</div>
      ) : (
        <div className="kanban">
          {ETAPAS.map((et) => {
            let lista = porEtapa[et.id];
            const total = lista.length;
            if (encerrado(et.id) && !verTodos[et.id]) lista = lista.slice(0, LIMITE_DELIBERADOS);
            return (
              <section
                key={et.id}
                className={`coluna col-${et.id}${sobre === et.id ? ' sobre' : ''}`}
                onDragOver={(e) => {
                  if (!arrastando) return;
                  e.preventDefault();
                  setSobre(et.id);
                }}
                onDragLeave={() => setSobre((s) => (s === et.id ? null : s))}
                onDrop={(e) => {
                  e.preventDefault();
                  setSobre(null);
                  const c = casos.find((x) => x.id === arrastando);
                  setArrastando(null);
                  if (c) mover(c, et.id);
                }}
              >
                <header>
                  <h2>{et.nome}</h2>
                  <span className="cont">{total}</span>
                </header>
                <p className="dica">{et.dica}</p>
                <div className="cards">
                  {lista.map((c) => (
                    <article
                      key={c.id}
                      className={`card-caso${arrastando === c.id ? ' arrastando' : ''}`}
                      draggable
                      onDragStart={(e) => {
                        setArrastando(c.id);
                        e.dataTransfer.effectAllowed = 'move';
                        e.dataTransfer.setData('text/plain', c.id);
                      }}
                      onDragEnd={() => {
                        setArrastando(null);
                        setSobre(null);
                      }}
                      onClick={() => router.push(`/caso/${c.id}`)}
                    >
                      <div className="cc-top">
                        <b>{c.nome}</b>
                        {c.pauta && <span className="tag-pauta">pauta {fdc(c.pauta)}</span>}
                      </div>
                      <div className="mut">
                        {[
                          c.idade != null ? `${c.idade} anos` : '',
                          [filialCurta(c.filial), c.uf].filter((x) => x && x !== '—').join(' - ') || '—',
                          c.especialidade ?? '',
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </div>
                      <div className="cc-sol">{c.solicitacao || <span className="mut">Sem solicitação</span>}</div>
                      <div className="cc-linha">
                        <span className="num">{brl(c.custo_sol)}</span>
                        {c.desfecho && <span className="chip">{c.desfecho}</span>}
                      </div>
                      {et.id === 'deliberado' && c.deliberacao && <div className="cc-delib">{c.deliberacao}</div>}
                      {et.id === 'resolvido' && c.resolucao && <div className="cc-delib resolvido">{c.resolucao}</div>}
                      <div className="cc-rodape">
                        <span className="mut">
                          {relativo(c.updated_at)}
                          {c.updated_by_nome && c.updated_by_nome !== 'Sistema' ? ` · ${c.updated_by_nome.split(' ')[0]}` : ''}
                        </span>
                        <select
                          className="mover"
                          value={c.etapa}
                          aria-label="Mover para"
                          onClick={(e) => e.stopPropagation()}
                          onChange={(e) => mover(c, e.target.value as Etapa)}
                        >
                          {ETAPAS.map((x) => (
                            <option key={x.id} value={x.id}>
                              {x.id === c.etapa ? x.nome : `→ ${x.nome}`}
                            </option>
                          ))}
                        </select>
                      </div>
                    </article>
                  ))}
                  {!lista.length && <p className="vazio">Nenhum caso</p>}
                  {encerrado(et.id) && total > LIMITE_DELIBERADOS && (
                    <button className="b-lin mini" onClick={() => setVerTodos((v) => ({ ...v, [et.id]: !v[et.id] }))}>
                      {verTodos[et.id] ? 'Mostrar só os recentes' : `Ver todos os ${total}`}
                    </button>
                  )}
                </div>
              </section>
            );
          })}
        </div>
      )}
      {casos && !casos.length && (
        <div className="aviso">
          Nenhum caso cadastrado ainda. <Link href="/caso/novo">Incluir o primeiro caso</Link>.
        </div>
      )}
      <Deliberar caso={deliberar} desfechos={desfechos} onFechar={() => setDeliberar(null)} />
      <Deliberar caso={resolver} desfechos={desfechos} onFechar={() => setResolver(null)} modo="resolver" />
    </>
  );
}
