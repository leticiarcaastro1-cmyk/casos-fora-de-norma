'use client';
import { useEffect, useMemo } from 'react';
import { useParams } from 'next/navigation';
import { Protegido, useAuth } from '@/components/Auth';
import { AUTORIA } from '@/components/Credito';
import { descricao } from '@/components/Historico';
import { useCasos, useEventos, useEvidencias } from '@/lib/dados';
import { brl, fd, fdh, filialCurta } from '@/lib/format';
import { nomeEtapa, type Caso } from '@/lib/types';

const num = (v: number | null | undefined, casas = 0) =>
  v == null ? '' : Number(v).toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas });
const dataHora = (iso: string | null | undefined) => {
  if (!iso) return '';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
};

function C({ r, v, larg = 1, forte }: { r: string; v: React.ReactNode; larg?: 1 | 2 | 4; forte?: boolean }) {
  if (v == null || v === '') return null;
  return (
    <div className={`imp-c l${larg}`}>
      <div className="imp-r">{r}</div>
      <div className="imp-v">{forte ? <b>{v}</b> : v}</div>
    </div>
  );
}

function Ficha({ caso }: { caso: Caso }) {
  const { nome } = useAuth();
  const eventos = useEventos(caso.id);
  const { evidencias } = useEvidencias(caso.id);
  const agora = useMemo(() => new Date().toISOString(), []);

  const pronto = eventos !== null && evidencias !== null;
  useEffect(() => {
    const dia = new Date().toLocaleDateString('pt-BR').replace(/\//g, '-');
    document.title = `Ficha do caso - ${caso.nome} - ${dia}`;
  }, [caso.nome]);
  useEffect(() => {
    // Abre a janela de impressão uma única vez, quando ficha, histórico e evidências carregaram.
    const w = window as unknown as { __fichaImpressa?: string };
    if (!pronto || w.__fichaImpressa === caso.id) return;
    w.__fichaImpressa = caso.id;
    setTimeout(() => window.print(), 600);
  }, [pronto, caso.id]);

  const cidade = [filialCurta(caso.filial) !== '—' ? filialCurta(caso.filial) : '', caso.uf].filter(Boolean).join(' - ');
  const dif = caso.custo_sol != null && caso.custo_alt != null ? caso.custo_sol - caso.custo_alt : null;
  const situacao =
    caso.etapa === 'deliberado' && caso.data_resolucao
      ? `Deliberado em ${fd(caso.data_resolucao)}`
      : caso.etapa === 'resolvido' && caso.data_resolucao
        ? `Resolvido sem deliberação em ${fd(caso.data_resolucao)}`
        : nomeEtapa(caso.etapa);
  const hist = [...(eventos ?? [])].sort((a, b) => b.created_at.localeCompare(a.created_at));

  return (
    <div className="imp">
      <div className="imp-barra">
        <button className="b-azul" onClick={() => window.print()}>
          Salvar como PDF / Imprimir
        </button>
        <button className="b-lin" onClick={() => (window.history.length > 1 ? window.history.back() : window.close())}>
          Voltar
        </button>
        <span className="mut">Na janela de impressão, escolha “Salvar como PDF”.</span>
      </div>

      <div className="folha">
        <div className="imp-topo">
          <div>
            <div className="imp-sis">Fidelização Médica · Casos Fora de Norma</div>
            <h1>Ficha do caso</h1>
          </div>
          <div className="imp-meta">
            Exportado em {dataHora(agora)}
            <br />
            por {nome || '—'}
          </div>
        </div>

        <div className="imp-faixa">
          <span className={`imp-chip etapa ${caso.etapa}`}>{situacao}</span>
          {caso.pauta && (
            <span className="imp-chip">
              Pauta: <b>{fd(caso.pauta)}</b>
            </span>
          )}
          <span className="imp-chip">
            Incluído em <b>{fd(caso.created_at)}</b>
          </span>
          <span className="imp-chip">
            Última atualização: <b>{dataHora(caso.updated_at)}{caso.updated_by_nome ? ` · ${caso.updated_by_nome}` : ''}</b>
          </span>
        </div>

        <h2>Beneficiário</h2>
        <div className="imp-grade">
          <C r="Nome" v={caso.nome} larg={2} forte />
          <C r="Carteira" v={caso.carteira} />
          <C r="Idade" v={caso.idade != null ? `${caso.idade} anos` : ''} />
          <C r="Filial / Cidade · UF" v={cidade} larg={2} />
          <C r="Plano" v={caso.plano} />
          <C r="Contrato" v={caso.contrato} />
          <C r="Qtd. vidas" v={num(caso.qtd_vidas)} />
          <C r="Sinistralidade" v={caso.sinistralidade != null ? `${num(caso.sinistralidade, 2)}%` : ''} />
        </div>

        <h2>Solicitação</h2>
        <div className="imp-grade">
          <C r="Solicitação" v={caso.solicitacao} larg={2} />
          <C r="Especialidade" v={caso.especialidade} />
          <C r="Origem do pedido" v={caso.origem} />
          <C r="Contexto clínico" v={caso.contexto && <span className="imp-txt">{caso.contexto}</span>} larg={4} />
        </div>
        {(caso.custo_sol != null || caso.custo_alt != null) && (
          <div className="imp-custos">
            <div>
              <div className="imp-r">Custo solicitado{caso.base_custo ? ` · ${caso.base_custo}` : ''}</div>
              <div className="imp-n">{brl(caso.custo_sol)}</div>
            </div>
            <div>
              <div className="imp-r">Alternativa (protocolo)</div>
              <div className="imp-n">{caso.custo_alt != null ? brl(caso.custo_alt) : '—'}</div>
              {caso.alternativa && <div className="imp-pq">{caso.alternativa}</div>}
            </div>
            <div className="eco">
              <div className="imp-r">Diferença</div>
              <div className="imp-n">{dif != null ? brl(dif) : '—'}</div>
            </div>
          </div>
        )}
        {caso.custo_sol == null && caso.custo_alt == null && caso.alternativa && (
          <div className="imp-grade">
            <C r="Alternativa (protocolo)" v={caso.alternativa} larg={4} />
          </div>
        )}

        <h2>Fidelização e decisão</h2>
        <div className="imp-grade">
          <C r="Desfecho / próximo passo" v={caso.desfecho} larg={2} />
          <C r="Sugestão da Fidelização" v={caso.sugestao} larg={2} />
          <C r="Resumo da tratativa" v={caso.tratativa && <span className="imp-txt">{caso.tratativa}</span>} larg={4} />
        </div>
        {caso.deliberacao && (
          <div className="imp-decisao">
            <div className="imp-r">Deliberação</div>
            <div className="imp-txt">{caso.deliberacao}</div>
          </div>
        )}
        {caso.resolucao && (
          <div className="imp-decisao resolvido">
            <div className="imp-r">Como foi resolvido (sem deliberação)</div>
            <div className="imp-txt">{caso.resolucao}</div>
          </div>
        )}
        {!caso.desfecho && !caso.sugestao && !caso.tratativa && !caso.deliberacao && !caso.resolucao && (
          <p className="imp-vazio">Sem registros de tratativa até o momento.</p>
        )}

        <h2>Evidências anexadas</h2>
        {evidencias && evidencias.length ? (
          <ul className="imp-evid">
            {evidencias.map((e) => (
              <li key={e.id}>
                {e.descricao ? `${e.descricao} — ` : ''}
                {e.nome}{' '}
                <span>
                  · {fd(e.created_at)}
                  {e.autor_nome ? ` · ${e.autor_nome}` : ''}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="imp-vazio">{evidencias === null ? 'Carregando…' : 'Nenhuma evidência anexada.'}</p>
        )}

        <h2>Histórico</h2>
        {eventos === null ? (
          <p className="imp-vazio">Carregando…</p>
        ) : hist.length ? (
          <table className="imp-hist">
            <tbody>
              {hist.map((e) => (
                <tr key={e.id}>
                  <td>{fdh(e.created_at)}</td>
                  <td>{e.autor_nome || '—'}</td>
                  <td>
                    {e.tipo === 'nota' ? (
                      <>Nota: {e.texto}</>
                    ) : e.tipo === 'deliberacao' || e.tipo === 'resolucao' ? (
                      <>
                        {descricao(e)}: {e.texto}
                      </>
                    ) : (
                      descricao(e)
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="imp-vazio">Sem registros.</p>
        )}

        <div className="imp-conf">
          Documento interno e confidencial — contém dados de saúde de beneficiário. Não compartilhar fora da operação.
        </div>
        <div className="imp-rod">
          <span>{AUTORIA}</span>
          <span>Fidelização Médica · Casos Fora de Norma</span>
        </div>
      </div>
    </div>
  );
}

function Conteudo() {
  const { id } = useParams<{ id: string }>();
  const { casos, erro } = useCasos();
  const caso = useMemo(() => casos?.find((c) => c.id === id) ?? null, [casos, id]);
  if (erro) return <div className="centro">Erro ao carregar: {erro}</div>;
  if (!casos) return <div className="centro mut">Carregando…</div>;
  if (!caso) return <div className="centro mut">Caso não encontrado.</div>;
  return <Ficha caso={caso} />;
}

export default function ImprimirCaso() {
  return (
    <Protegido>
      <Conteudo />
    </Protegido>
  );
}
