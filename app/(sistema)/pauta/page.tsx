'use client';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { atualizarCaso, atualizarSessao, buscarEventos, useCasos, usePresenca, useSessao } from '@/lib/dados';
import { brl, fd, filialCurta, hoje } from '@/lib/format';
import { encerrado, nomeEtapa, type Caso } from '@/lib/types';
import { Historico } from '@/components/Historico';
import { Evidencias } from '@/components/Evidencias';
import { Modal, Presentes, useToast } from '@/components/ui';
import { useAuth } from '@/components/Auth';

function pautaPadrao(pautas: string[]) {
  const h = hoje();
  const futuras = pautas.filter((p) => p >= h).sort();
  return futuras[0] ?? pautas[0] ?? '';
}

export default function ReuniaoPauta() {
  const { casos } = useCasos();
  const sessao = useSessao();
  const { session, nome } = useAuth();
  const toast = useToast();
  const uid = session?.user.id ?? '';

  const [pauta, setPauta] = useState('');
  const [sel, setSel] = useState<string | null>(null);
  const [seguir, setSeguir] = useState(true);
  const [assumir, setAssumir] = useState(false);

  const pautas = useMemo(
    () => [...new Set((casos ?? []).map((c) => c.pauta).filter(Boolean) as string[])].sort().reverse(),
    [casos],
  );
  const desfechos = useMemo(
    () => [...new Set((casos ?? []).map((c) => c.desfecho).filter(Boolean) as string[])].sort(),
    [casos],
  );

  const ativa = Boolean(sessao?.ativa);
  const souCondutor = ativa && sessao?.condutor_id === uid;
  const sigo = ativa && !souCondutor && seguir;

  useEffect(() => {
    if (pauta || !pautas.length || !sessao) return;
    setPauta(sessao.ativa && sessao.pauta ? sessao.pauta : pautaPadrao(pautas));
  }, [pautas, sessao, pauta]);

  useEffect(() => {
    if (sigo && sessao?.pauta && sessao.pauta !== pauta) setPauta(sessao.pauta);
  }, [sigo, sessao?.pauta]); // eslint-disable-line react-hooks/exhaustive-deps

  const lista = useMemo(
    () =>
      (casos ?? [])
        .filter((c) => c.pauta === pauta)
        .sort(
          (a, b) =>
            Number(encerrado(a.etapa)) - Number(encerrado(b.etapa)) || a.nome.localeCompare(b.nome),
        ),
    [casos, pauta],
  );
  const deliberados = lista.filter((c) => encerrado(c.etapa)).length;

  const atualId = sigo
    ? sessao?.caso_id ?? null
    : sel && lista.some((c) => c.id === sel)
      ? sel
      : lista.find((c) => !encerrado(c.etapa))?.id ?? lista[0]?.id ?? null;
  const atual = (casos ?? []).find((c) => c.id === atualId) ?? null;

  const presentes = usePresenca(
    'reuniao-pauta',
    uid ? { id: uid, nome, caso: atualId } : null,
  );

  async function selecionar(id: string) {
    setSel(id);
    if (sigo) setSeguir(false);
    if (souCondutor) {
      try {
        await atualizarSessao({ caso_id: id, pauta });
      } catch (er: any) {
        toast(er.message, 'erro');
      }
    }
  }

  async function conduzir() {
    try {
      await atualizarSessao({ ativa: true, pauta, caso_id: atualId, condutor_id: uid, condutor_nome: nome });
      setAssumir(false);
      toast('Você está conduzindo a reunião. Quem abrir esta tela acompanha você.');
    } catch (er: any) {
      toast(er.message, 'erro');
    }
  }

  async function encerrar() {
    try {
      await atualizarSessao({ ativa: false, caso_id: null, condutor_id: null, condutor_nome: null });
      toast('Reunião encerrada.');
    } catch (er: any) {
      toast(er.message, 'erro');
    }
  }

  function proximoDepois(id: string, listaAtual: Caso[]) {
    const i = listaAtual.findIndex((c) => c.id === id);
    const depois = [...listaAtual.slice(i + 1), ...listaAtual.slice(0, i)];
    return depois.find((c) => !encerrado(c.etapa) && c.id !== id) ?? null;
  }

  async function avancar(idAtual: string) {
    const prox = proximoDepois(idAtual, lista);
    if (prox) await selecionar(prox.id);
    else toast('Todos os casos desta pauta foram concluídos.');
  }

  if (!casos || !sessao) return <div className="centro mut">Carregando pauta…</div>;

  const outros = presentes.filter((p) => p.id !== uid);

  return (
    <div className="reuniao">
      <div className="reuniao-barra">
        <label className="mut">
          Pauta{' '}
          <select
            value={pauta}
            disabled={sigo}
            onChange={async (e) => {
              setPauta(e.target.value);
              setSel(null);
              if (souCondutor) await atualizarSessao({ pauta: e.target.value, caso_id: null }).catch(() => {});
            }}
          >
            {!pautas.length && <option value="">Sem pautas</option>}
            {pautas.map((p) => (
              <option key={p} value={p}>
                {fd(p)}
              </option>
            ))}
          </select>
        </label>
        <div className="progresso" title={`${deliberados} de ${lista.length} concluídos (deliberados ou resolvidos)`}>
          <div style={{ width: `${lista.length ? (deliberados / lista.length) * 100 : 0}%` }} />
        </div>
        <span className="mut">
          <b>{deliberados}</b> de <b>{lista.length}</b> concluídos
        </span>
        <span className="sp" />
        <Presentes lista={outros} rotulo="Na reunião:" />
        {!ativa && (
          <button className="b-lar" onClick={conduzir} disabled={!pauta}>
            Conduzir reunião
          </button>
        )}
        {souCondutor && (
          <>
            <span className="selo condutor">Você está conduzindo</span>
            <button className="b-lin" onClick={encerrar}>
              Encerrar reunião
            </button>
          </>
        )}
        {ativa && !souCondutor && (
          <>
            <span className="selo">
              Conduzida por <b>{sessao.condutor_nome || 'alguém'}</b>
            </span>
            {seguir ? (
              <button className="b-lin" onClick={() => setSeguir(false)}>
                Navegar sozinho
              </button>
            ) : (
              <button className="b-azul" onClick={() => setSeguir(true)}>
                Acompanhar condutor
              </button>
            )}
            <button className="b-lin" onClick={() => setAssumir(true)}>
              Assumir condução
            </button>
          </>
        )}
      </div>

      <div className="reuniao-grid">
        <aside className="card lista-pauta">
          <h2>Casos da pauta {pauta ? fd(pauta) : ''}</h2>
          {!lista.length && <p className="mut">Nenhum caso nesta pauta.</p>}
          <ol>
            {lista.map((c) => {
              const vendo = outros.filter((p) => p.caso === c.id);
              return (
                <li key={c.id}>
                  <button className={`item-pauta${c.id === atualId ? ' atual' : ''}`} onClick={() => selecionar(c.id)}>
                    <span className={`bolinha ${encerrado(c.etapa) ? 'ok' : 'pend'}`} />
                    <span className="ip-txt">
                      <b>{c.nome}</b>
                      <span className="mut">{c.solicitacao}</span>
                    </span>
                    {vendo.length > 0 && (
                      <span className="ip-vendo" title={vendo.map((p) => p.nome).join(', ')}>
                        {vendo.length}
                      </span>
                    )}
                  </button>
                </li>
              );
            })}
          </ol>
        </aside>

        {atual ? (
          <section className="card caso-pauta">
            <div className="cp-cab">
              <div>
                <h1>{atual.nome}</h1>
                <p className="mut">
                  {[atual.idade != null ? `${atual.idade} anos` : null, filialCurta(atual.filial), atual.plano]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              </div>
              <div className="cp-acoes">
                <span className={`chip etapa-${atual.etapa}`}>{nomeEtapa(atual.etapa)}</span>
                <Link href={`/caso/${atual.id}`} className="b-lin botao" target="_blank">
                  Abrir ficha completa
                </Link>
              </div>
            </div>

            <div className="cp-solic">
              <span className="mut">Solicitação</span>
              <p>{atual.solicitacao || '—'}</p>
            </div>
            <div className="cp-cifras">
              <div>
                <span className="mut">Custo solicitado</span>
                <b>{brl(atual.custo_sol)}</b>
                <span className="mut pequeno">{atual.base_custo}</span>
              </div>
              <div>
                <span className="mut">Alternativa</span>
                <b>{brl(atual.custo_alt)}</b>
                <span className="mut pequeno">{atual.alternativa}</span>
              </div>
            </div>
            <dl className="cp-dados">
              <dt>Contexto clínico</dt>
              <dd>{atual.contexto || '—'}</dd>
              <dt>Origem do pedido</dt>
              <dd>{atual.origem || '—'}</dd>
              <dt>Contrato</dt>
              <dd>{atual.contrato || '—'}</dd>
              <dt>Vidas · Sinistralidade</dt>
              <dd>
                {atual.qtd_vidas != null ? `${Number(atual.qtd_vidas).toLocaleString('pt-BR')} vidas` : '— vidas'}
                {' · '}
                {atual.sinistralidade != null
                  ? `${Number(atual.sinistralidade).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`
                  : 'sinistralidade não informada'}
              </dd>
              <dt>Tratativa da Fidelização</dt>
              <dd>{atual.tratativa || '—'}</dd>
              {atual.sugestao && (
                <>
                  <dt>Sugestão da Fidelização</dt>
                  <dd>{atual.sugestao}</dd>
                </>
              )}
            </dl>

            <div className="cp-evid">
              <h3>Evidências</h3>
              <Evidencias casoId={atual.id} compacto />
            </div>

            <PainelDeliberacao
              caso={atual}
              desfechos={desfechos}
              podeAvancar={!sigo}
              onDeliberado={() => avancar(atual.id)}
            />

            <div className="cp-hist">
              <h3>Últimos registros</h3>
              <Historico casoId={atual.id} limite={4} compacto />
            </div>
          </section>
        ) : (
          <section className="card caso-pauta vazio-pauta">
            <p className="mut">
              {sigo ? 'Aguardando o condutor escolher um caso…' : 'Escolha um caso na lista ao lado.'}
            </p>
          </section>
        )}
      </div>

      <Modal aberto={assumir} titulo="Assumir a condução" onFechar={() => setAssumir(false)} largura={440}>
        <p>
          <b>{sessao.condutor_nome || 'Outra pessoa'}</b> está conduzindo. Se você assumir, todos que acompanham
          passam a seguir você.
        </p>
        <div className="rodape-modal">
          <button className="b-lin" onClick={() => setAssumir(false)}>
            Cancelar
          </button>
          <button className="b-lar" onClick={conduzir}>
            Assumir
          </button>
        </div>
      </Modal>
    </div>
  );
}

function PainelDeliberacao({
  caso,
  desfechos,
  podeAvancar,
  onDeliberado,
}: {
  caso: Caso;
  desfechos: string[];
  podeAvancar: boolean;
  onDeliberado: () => void;
}) {
  const toast = useToast();
  const [desfecho, setDesfecho] = useState(caso.desfecho ?? '');
  const [deliberacao, setDeliberacao] = useState(caso.deliberacao ?? '');
  const [base, setBase] = useState({ d: caso.desfecho ?? '', t: caso.deliberacao ?? '' });
  const [novaPauta, setNovaPauta] = useState('');
  const [salvando, setSalvando] = useState(false);

  const sujo = desfecho !== base.d || deliberacao !== base.t;

  // troca de caso: recarrega; mudança remota: atualiza se eu não estiver digitando
  useEffect(() => {
    setDesfecho(caso.desfecho ?? '');
    setDeliberacao(caso.deliberacao ?? '');
    setBase({ d: caso.desfecho ?? '', t: caso.deliberacao ?? '' });
    setNovaPauta('');
  }, [caso.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (sujo) return;
    setDesfecho(caso.desfecho ?? '');
    setDeliberacao(caso.deliberacao ?? '');
    setBase({ d: caso.desfecho ?? '', t: caso.deliberacao ?? '' });
  }, [caso.desfecho, caso.deliberacao]); // eslint-disable-line react-hooks/exhaustive-deps

  async function gravar(extra: Partial<Caso>, ok: string) {
    setSalvando(true);
    try {
      const c = await atualizarCaso(caso.id, {
        desfecho: desfecho.trim() || null,
        deliberacao: deliberacao.trim() || null,
        ...(extra as object),
      });
      setBase({ d: c.desfecho ?? '', t: c.deliberacao ?? '' });
      buscarEventos(caso.id);
      toast(ok);
      return true;
    } catch (er: any) {
      toast(er.message, 'erro');
      return false;
    } finally {
      setSalvando(false);
    }
  }

  return (
    <div className="painel-delib">
      <h3>Deliberação</h3>
      <datalist id="desfechos-pauta">
        {desfechos.map((d) => (
          <option key={d} value={d} />
        ))}
      </datalist>
      {caso.etapa === 'resolvido' && (
        <div className="delib-box resolvido">
          <b>Resolvido sem deliberação{caso.data_resolucao ? ` em ${fd(caso.data_resolucao)}` : ''}</b>
          {caso.resolucao && <p>{caso.resolucao}</p>}
        </div>
      )}
      <div className="pd-grid">
        <label className="campo">
          Desfecho / próximo passo
          <input list="desfechos-pauta" value={desfecho} onChange={(e) => setDesfecho(e.target.value)} />
        </label>
        <label className="campo w">
          Deliberação
          <textarea rows={3} value={deliberacao} onChange={(e) => setDeliberacao(e.target.value)} />
        </label>
      </div>
      <div className="pd-acoes">
        <button
          className="b-lar"
          disabled={salvando || !deliberacao.trim()}
          onClick={async () => {
            if (await gravar({ etapa: 'deliberado' }, 'Deliberação registrada.')) if (podeAvancar) onDeliberado();
          }}
        >
          {caso.etapa === 'deliberado' ? 'Atualizar deliberação' : 'Deliberar e ir para o próximo'}
        </button>
        <button
          className="b-lin"
          disabled={salvando || !sujo}
          onClick={() =>
            gravar(
              caso.etapa === 'nova' || caso.etapa === 'tratativa' || caso.etapa === 'aguardando' ? { etapa: 'pauta' } : {},
              'Salvo. O caso continua pendente.',
            )
          }
        >
          Salvar e manter pendente
        </button>
        {encerrado(caso.etapa) && (
          <button className="b-lin" disabled={salvando} onClick={() => gravar({ etapa: 'tratativa' }, 'Caso reaberto.')}>
            Reabrir
          </button>
        )}
        <span className="sp" />
        <label className="mut mover-pauta">
          Levar para a pauta de
          <input type="date" value={novaPauta} onChange={(e) => setNovaPauta(e.target.value)} />
        </label>
        <button
          className="b-lin"
          disabled={salvando || !novaPauta || novaPauta === caso.pauta}
          onClick={async () => {
            if (
              await gravar(
                { pauta: novaPauta, ...(encerrado(caso.etapa) ? { etapa: 'pauta' as const } : {}) },
                `Caso levado para a pauta de ${fd(novaPauta)}.`,
              )
            )
              if (podeAvancar) onDeliberado();
          }}
        >
          Levar
        </button>
      </div>
      {sujo && <p className="mut pequeno">Alterações ainda não salvas.</p>}
    </div>
  );
}
