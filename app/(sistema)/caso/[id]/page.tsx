'use client';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import { atualizarCaso, buscarEventos, excluirCaso, useCasos, usePresenca } from '@/lib/dados';
import { CAMPOS_EDITAVEIS, ETAPAS, type CasoEditavel, type Etapa } from '@/lib/types';
import { brl, fd, fdh } from '@/lib/format';
import { CasoForm, deForm, numeroInvalido, paraForm, type FormCaso } from '@/components/CasoForm';
import { Historico } from '@/components/Historico';
import { Evidencias } from '@/components/Evidencias';
import { Deliberar } from '@/components/Deliberar';
import { Modal, Presentes, useToast } from '@/components/ui';
import { useAuth } from '@/components/Auth';

const ROTULO: Partial<Record<keyof CasoEditavel, string>> = {
  nome: 'Beneficiário', carteira: 'Carteira', idade: 'Idade', filial: 'Filial', uf: 'Estado', plano: 'Plano', contrato: 'Contrato',
  origem: 'Origem', solicitacao: 'Solicitação', especialidade: 'Especialidade', contexto: 'Contexto clínico', custo_sol: 'Custo solicitado',
  base_custo: 'Base do custo', alternativa: 'Alternativa', custo_alt: 'Custo alternativa',
  tratativa: 'Resumo da tratativa', desfecho: 'Desfecho', sugestao: 'Sugestão', deliberacao: 'Deliberação',
};

export default function Ficha() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const toast = useToast();
  const { session, nome } = useAuth();
  const { casos } = useCasos();
  const caso = casos?.find((c) => c.id === id) ?? null;

  const [form, setForm] = useState<FormCaso | null>(null);
  const [base, setBase] = useState<FormCaso | null>(null);
  const [conflitos, setConflitos] = useState<{ campos: string[]; quem: string } | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [deliberar, setDeliberar] = useState(false);
  const [resolver, setResolver] = useState(false);
  const [excluir, setExcluir] = useState(false);
  const ultimaVersao = useRef<string | null>(null);

  const presentes = usePresenca(id ? `caso:${id}` : null, session ? { id: session.user.id, nome } : null);
  const outros = presentes.filter((p) => p.id !== session?.user.id);

  const desfechos = useMemo(
    () => [...new Set((casos ?? []).map((c) => c.desfecho).filter(Boolean) as string[])].sort(),
    [casos],
  );
  const especialidades = useMemo(
    () => [...new Set((casos ?? []).map((c) => c.especialidade?.trim()).filter(Boolean) as string[])].sort(),
    [casos],
  );

  const sujos = useMemo(() => {
    const s = new Set<string>();
    if (form && base) CAMPOS_EDITAVEIS.forEach((k) => form[k].trim() !== base[k].trim() && s.add(k));
    return s;
  }, [form, base]);

  // sincroniza com o banco: campos que eu não mexi atualizam sozinhos
  useEffect(() => {
    if (!caso) return;
    if (ultimaVersao.current === caso.updated_at) return;
    ultimaVersao.current = caso.updated_at;
    const novo = paraForm(caso);
    if (!form || !base) {
      setForm(novo);
      setBase(novo);
      return;
    }
    const f = { ...form };
    const b = { ...base };
    const choque: string[] = [];
    CAMPOS_EDITAVEIS.forEach((k) => {
      const meu = form[k].trim() !== base[k].trim();
      if (!meu) {
        f[k] = novo[k];
        b[k] = novo[k];
      } else if (novo[k].trim() !== base[k].trim() && novo[k].trim() !== form[k].trim()) {
        choque.push(ROTULO[k] ?? k);
      }
    });
    setForm(f);
    setBase(b);
    if (choque.length && caso.updated_by !== session?.user.id)
      setConflitos({ campos: choque, quem: caso.updated_by_nome || 'Outra pessoa' });
  }, [caso?.updated_at]); // eslint-disable-line react-hooks/exhaustive-deps

  // avisa antes de sair com alterações não salvas
  useEffect(() => {
    const h = (e: BeforeUnloadEvent) => {
      if (sujos.size) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', h);
    return () => window.removeEventListener('beforeunload', h);
  }, [sujos.size]);

  if (!casos) return <div className="centro mut">Carregando caso…</div>;
  if (!caso)
    return (
      <div className="aviso">
        Caso não encontrado. Ele pode ter sido excluído por outra pessoa. <Link href="/">Voltar para a fila</Link>
      </div>
    );
  if (!form || !base) return <div className="centro mut">Carregando caso…</div>;

  async function salvar() {
    if (!form || !base || !caso) return;
    const inv = numeroInvalido(form);
    if (inv) {
      toast(`Valor inválido em ${ROTULO[inv as keyof CasoEditavel] ?? inv}.`, 'erro');
      return;
    }
    if (!form.nome.trim()) {
      toast('O nome do beneficiário é obrigatório.', 'erro');
      return;
    }
    if (!form.especialidade.trim()) {
      toast('Preencha a especialidade (campo obrigatório).', 'erro');
      return;
    }
    const patch = deForm(form, base);
    if (!Object.keys(patch).length) return;
    setSalvando(true);
    try {
      const c = await atualizarCaso(caso.id, patch);
      ultimaVersao.current = c.updated_at;
      const novo = paraForm(c);
      setForm(novo);
      setBase(novo);
      setConflitos(null);
      buscarEventos(caso.id);
      toast('Alterações salvas.');
    } catch (er: any) {
      toast(er.message, 'erro');
    } finally {
      setSalvando(false);
    }
  }

  async function mudarEtapa(e: Etapa) {
    if (!caso || e === caso.etapa) return;
    if (e === 'deliberado') return setDeliberar(true);
    if (e === 'resolvido') return setResolver(true);
    try {
      await atualizarCaso(caso.id, { etapa: e });
      buscarEventos(caso.id);
    } catch (er: any) {
      toast(er.message, 'erro');
    }
  }

  async function mudarPauta(p: string) {
    if (!caso || (p || null) === caso.pauta) return;
    try {
      await atualizarCaso(caso.id, { pauta: p || null });
      buscarEventos(caso.id);
      toast(p ? `Caso na pauta de ${fd(p)}.` : 'Caso retirado da pauta.');
    } catch (er: any) {
      toast(er.message, 'erro');
    }
  }

  const dif = caso.custo_sol != null && caso.custo_alt != null ? caso.custo_sol - caso.custo_alt : null;

  return (
    <div className="ficha">
      <div className="ficha-topo">
        <Link href="/" className="voltar">
          ← Fila de casos
        </Link>
        <div className="ficha-topo-dir">
          <Presentes lista={outros} rotulo="Também com esta ficha aberta:" />
          <a className="botao b-lin mini" href={`/imprimir/caso/${caso.id}`} target="_blank" rel="noopener">
            Exportar PDF
          </a>
        </div>
      </div>

      <div className="ficha-cab">
        <div>
          <h1>{caso.nome}</h1>
          <p className="mut">
            {[caso.idade != null ? `${caso.idade} anos` : null, caso.carteira, caso.filial].filter(Boolean).join(' · ')}
          </p>
        </div>
        <div className="ficha-cifras">
          <div>
            <span className="mut">Solicitado</span>
            <b>{brl(caso.custo_sol)}</b>
            <span className="mut pequeno">{caso.base_custo}</span>
          </div>
          <div>
            <span className="mut">Alternativa</span>
            <b>{brl(caso.custo_alt)}</b>
          </div>
          <div>
            <span className="mut">Diferença</span>
            <b>{brl(dif)}</b>
          </div>
        </div>
      </div>

      <div className="etapas" role="group" aria-label="Etapa do caso">
        {ETAPAS.map((e, i) => {
          const idx = ETAPAS.findIndex((x) => x.id === caso.etapa);
          // Resolvido sem deliberação não passa necessariamente por pauta/deliberação
          const pulou = caso.etapa === 'resolvido' && (e.id === 'pauta' || e.id === 'deliberado');
          return (
            <button
              key={e.id}
              className={`etapa${e.id === caso.etapa ? ' atual' : i < idx && !pulou ? ' feita' : ''}`}
              onClick={() => mudarEtapa(e.id)}
              title={e.dica}
            >
              {e.nome}
            </button>
          );
        })}
        <label className="pauta-campo">
          Pauta
          <input type="date" value={caso.pauta ?? ''} onChange={(e) => mudarPauta(e.target.value)} />
        </label>
      </div>
      {caso.etapa === 'deliberado' && (
        <div className="delib-box">
          <b>Deliberado{caso.data_resolucao ? ` em ${fd(caso.data_resolucao)}` : ''}</b>
          {caso.desfecho && <span className="chip">{caso.desfecho}</span>}
          <p>{caso.deliberacao}</p>
        </div>
      )}
      {caso.etapa === 'resolvido' && (
        <div className="delib-box resolvido">
          <b>Resolvido sem deliberação{caso.data_resolucao ? ` em ${fd(caso.data_resolucao)}` : ''}</b>
          {caso.desfecho && <span className="chip">{caso.desfecho}</span>}
          {caso.resolucao && <p>{caso.resolucao}</p>}
        </div>
      )}

      <div className="ficha-grid">
        <section className="card">
          <div className="card-cab">
            <h2>Dados do caso</h2>
            <span className="mut pequeno">
              Última alteração {fdh(caso.updated_at)}
              {caso.updated_by_nome ? ` · ${caso.updated_by_nome}` : ''}
            </span>
          </div>
          {conflitos && (
            <div className="aviso alerta">
              <b>{conflitos.quem}</b> alterou agora: {conflitos.campos.join(', ')}. Se você salvar, a sua versão destes
              campos substitui a dela.{' '}
              <button
                className="b-lin mini"
                onClick={() => {
                  const n = paraForm(caso);
                  setForm(n);
                  setBase(n);
                  setConflitos(null);
                }}
              >
                Descartar as minhas e ver a versão atual
              </button>
            </div>
          )}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              salvar();
            }}
          >
            <CasoForm
              valores={form}
              onChange={(k, v) => setForm((f) => (f ? { ...f, [k]: v } : f))}
              desfechos={desfechos}
              especialidades={especialidades}
              sujos={sujos}
              ocultar={['etapa', 'pauta']}
            />
            <div className={`salvar-barra${sujos.size ? ' ativa' : ''}`}>
              <span className="mut">
                {sujos.size ? `${sujos.size} campo(s) alterado(s) ainda não salvo(s)` : 'Tudo salvo'}
              </span>
              <div className="acoes">
                {sujos.size > 0 && (
                  <button type="button" className="b-lin" onClick={() => setForm(base)}>
                    Desfazer
                  </button>
                )}
                <button className="b-azul" disabled={!sujos.size || salvando}>
                  {salvando ? 'Salvando…' : 'Salvar alterações'}
                </button>
              </div>
            </div>
          </form>
          <div className="zona-perigo">
            <button className="b-lin perigo" onClick={() => setExcluir(true)}>
              Excluir caso
            </button>
          </div>
        </section>

        <div className="coluna-dir">
          <section className="card">
            <div className="card-cab">
              <h2>Evidências</h2>
            </div>
            <Evidencias casoId={caso.id} />
          </section>
          <section className="card">
            <div className="card-cab">
              <h2>Histórico de tratativas</h2>
            </div>
            <Historico casoId={caso.id} />
          </section>
        </div>
      </div>

      <Deliberar
        caso={deliberar ? caso : null}
        desfechos={desfechos}
        onFechar={() => setDeliberar(false)}
        onFeito={() => buscarEventos(caso.id)}
      />
      <Deliberar
        caso={resolver ? caso : null}
        desfechos={desfechos}
        modo="resolver"
        onFechar={() => setResolver(false)}
        onFeito={() => buscarEventos(caso.id)}
      />
      <Modal aberto={excluir} titulo="Excluir caso" onFechar={() => setExcluir(false)} largura={440}>
        <p>
          Excluir o caso de <b>{caso.nome}</b> e todo o histórico dele, para todos? Não dá para desfazer.
        </p>
        <div className="rodape-modal">
          <button className="b-lin" onClick={() => setExcluir(false)}>
            Cancelar
          </button>
          <button
            className="b-ver"
            onClick={async () => {
              try {
                await excluirCaso(caso.id);
                toast('Caso excluído.');
                router.push('/');
              } catch (er: any) {
                toast(er.message, 'erro');
              }
            }}
          >
            Excluir
          </button>
        </div>
      </Modal>
    </div>
  );
}
