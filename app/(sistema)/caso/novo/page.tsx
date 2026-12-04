'use client';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useMemo, useState } from 'react';
import { criarCaso, useBase, useCasos } from '@/lib/dados';
import { preenchimento, SLA_SUGESTAO, sugestoes, temPalavra, type Sugestao } from '@/lib/base';
import { CasoForm, deForm, formVazio, numeroInvalido, type FormCaso } from '@/components/CasoForm';
import { useToast } from '@/components/ui';

export default function NovoCasoPagina() {
  return (
    <Suspense fallback={<div className="centro mut">Carregando…</div>}>
      <NovoCaso />
    </Suspense>
  );
}

function NovoCaso() {
  const router = useRouter();
  const params = useSearchParams();
  const carteiraParam = (params.get('carteira') || '').trim().toUpperCase();
  const { pendencias } = useBase(true);
  const [daBase, setDaBase] = useState<string | null>(null);
  const [verSug, setVerSug] = useState(false);
  const toast = useToast();
  const { casos } = useCasos();
  const [form, setForm] = useState<FormCaso>(() => formVazio(''));
  const [salvando, setSalvando] = useState(false);

  const desfechos = useMemo(
    () => [...new Set((casos ?? []).map((c) => c.desfecho).filter(Boolean) as string[])].sort(),
    [casos],
  );
  const especialidades = useMemo(
    () => [...new Set((casos ?? []).map((c) => c.especialidade?.trim()).filter(Boolean) as string[])].sort(),
    [casos],
  );

  const listaSug = useMemo(() => (casos ? sugestoes(pendencias, casos, SLA_SUGESTAO) : []), [pendencias, casos]);

  function usar(sug: Sugestao) {
    const p = preenchimento(sug);
    setForm((f) => ({ ...f, ...p }));
    setDaBase(sug.carteira);
    setVerSug(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  // veio de "Adicionar caso" (pop-up ou notificação): preenche com os dados da base
  useEffect(() => {
    if (!carteiraParam || daBase === carteiraParam || !pendencias.length) return;
    const itens = pendencias.filter((p) => p.carteira === carteiraParam);
    if (!itens.length) return;
    const relevantes = itens.filter((p) => temPalavra(p.procedimento));
    const usados = relevantes.length ? relevantes : itens;
    usar({
      carteira: carteiraParam,
      beneficiario: usados[0].beneficiario,
      sla: Math.max(...usados.map((i) => i.sla_total ?? 0)),
      itens: usados,
    });
  }, [carteiraParam, pendencias.length]); // eslint-disable-line react-hooks/exhaustive-deps

  const parecidos = useMemo(() => {
    const cart = form.carteira.trim().toLowerCase();
    const nome = form.nome.trim().toLowerCase();
    if (!casos || (cart.length < 6 && nome.length < 8)) return [];
    return casos.filter(
      (c) =>
        (cart.length >= 6 && (c.carteira ?? '').toLowerCase() === cart) ||
        (nome.length >= 8 && c.nome.toLowerCase() === nome),
    );
  }, [casos, form.carteira, form.nome]);

  return (
    <div className="ficha">
      <div className="ficha-topo">
        <Link href="/" className="voltar">
          ← Fila de casos
        </Link>
      </div>
      <h1 className="h-pagina">Novo caso</h1>
      {listaSug.length > 0 && (
        <section className="card sug-novo" style={{ marginBottom: 14 }}>
          <div className="card-cab">
            <h2>Casos sugeridos da base do SIGO ({listaSug.length})</h2>
            <button className="b-lin mini" type="button" onClick={() => setVerSug((v) => !v)}>
              {verSug ? 'Esconder' : 'Ver sugestões'}
            </button>
          </div>
          {verSug && (
            <ul className="lista-sug">
              {listaSug.map((sg) => (
                <li key={sg.carteira}>
                  <div className="sug-linha">
                    <span className="sla">D{sg.sla}</span>
                    <div className="sug-info">
                      <b>{sg.beneficiario}</b>
                      <span className="mut pequeno">
                        {sg.carteira} · {[...new Set(sg.itens.map((i) => i.procedimento))].join(' · ')}
                      </span>
                    </div>
                    <div className="sug-acoes">
                      <button type="button" className="b-azul mini" onClick={() => usar(sg)}>
                        Usar este caso
                      </button>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
      <section className="card">
        {daBase && (
          <div className="aviso" style={{ marginTop: 0 }}>
            Preenchido com os dados da base do SIGO (nome, carteira, cidade, plano, solicitação e origem). Complete o
            restante e confira antes de incluir.
          </div>
        )}
        {parecidos.length > 0 && (
          <div className="aviso alerta">
            Já existe caso para este beneficiário:{' '}
            {parecidos.map((c, i) => (
              <span key={c.id}>
                {i > 0 && ', '}
                <Link href={`/caso/${c.id}`}>{c.nome}</Link>
              </span>
            ))}
            . Confira para não duplicar.
          </div>
        )}
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const inv = numeroInvalido(form);
            if (inv) return toast('Há um valor numérico inválido (idade ou custos).', 'erro');
            if (!form.especialidade.trim()) return toast('Preencha a especialidade (campo obrigatório).', 'erro');
            setSalvando(true);
            try {
              const dados = deForm(form);
              if (dados.etapa === 'deliberado' && !dados.deliberacao) {
                setSalvando(false);
                return toast('Para incluir já deliberado, preencha a deliberação.', 'erro');
              }
              if (dados.etapa === 'resolvido' && !dados.resolucao) {
                setSalvando(false);
                return toast('Para incluir já resolvido, preencha como foi resolvido.', 'erro');
              }
              const c = await criarCaso(dados);
              toast('Caso incluído.');
              router.replace(`/caso/${c.id}`);
            } catch (er: any) {
              toast(er.message, 'erro');
              setSalvando(false);
            }
          }}
        >
          <CasoForm valores={form} onChange={(k, v) => setForm((f) => ({ ...f, [k]: v }))} desfechos={desfechos} especialidades={especialidades} />
          <div className="salvar-barra ativa">
            <span className="mut">O caso aparece na hora para toda a equipe.</span>
            <div className="acoes">
              <Link href="/" className="b-lin botao">
                Cancelar
              </Link>
              <button className="b-azul" disabled={salvando}>
                {salvando ? 'Incluindo…' : 'Incluir caso'}
              </button>
            </div>
          </div>
        </form>
      </section>
    </div>
  );
}
