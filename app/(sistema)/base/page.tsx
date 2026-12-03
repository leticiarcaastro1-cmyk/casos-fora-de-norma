'use client';
import { useMemo, useRef, useState } from 'react';
import { importarBase, useBase, useCasos, useNotificacoes } from '@/lib/dados';
import { lerArquivo, PALAVRAS_TEXTO, SLA_ATUACAO, SLA_SUGESTAO, sugestoes, temPalavra, turnoAtual, type Leitura } from '@/lib/base';
import { fdh } from '@/lib/format';
import { useAuth } from '@/components/Auth';
import { ListaSugestoes, useAlertas } from '@/components/Alertas';
import { useToast } from '@/components/ui';

export default function BaseSigo() {
  const { admin, importaBase, nome, session } = useAuth();
  const { enviadas } = useNotificacoes(session?.user.email);
  const { importacao, pendencias, recarregar } = useBase(true);
  const { casos } = useCasos();
  const alertas = useAlertas();
  const toast = useToast();
  const input = useRef<HTMLInputElement>(null);
  const [lendo, setLendo] = useState(false);
  const [previa, setPrevia] = useState<{ arquivo: string; leitura: Leitura } | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [aba, setAba] = useState<'atuacao' | 'sugestoes'>('atuacao');

  const listaSug = useMemo(() => (casos ? sugestoes(pendencias, casos, SLA_SUGESTAO) : []), [pendencias, casos]);
  const listaAtu = useMemo(() => (casos ? sugestoes(pendencias, casos, SLA_ATUACAO) : []), [pendencias, casos]);

  if (!admin && !importaBase) return <div className="aviso">Esta área é para quem atualiza a base do SIGO.</div>;

  const turno = turnoAtual();
  const benef = new Set(pendencias.map((p) => p.carteira)).size;
  const comPalavra = pendencias.filter((p) => temPalavra(p.procedimento)).length;

  async function escolher(f: File | undefined) {
    if (!f) return;
    setLendo(true);
    setPrevia(null);
    try {
      const leitura = await lerArquivo(f);
      if (leitura.colunasFaltando.length)
        toast(`O arquivo não tem as colunas: ${leitura.colunasFaltando.join(', ')}. Confira se exportou a tabela certa.`, 'erro');
      else if (!leitura.linhas.length) toast('Nenhuma linha válida encontrada no arquivo.', 'erro');
      else setPrevia({ arquivo: f.name, leitura });
    } catch {
      toast('Não foi possível ler o arquivo. Exporte de novo do Power BI em .xlsx.', 'erro');
    } finally {
      setLendo(false);
      if (input.current) input.current.value = '';
    }
  }

  async function confirmar() {
    if (!previa) return;
    setEnviando(true);
    try {
      const r = await importarBase(previa.arquivo, previa.leitura.linhas);
      toast(`Base atualizada: ${r.linhas} solicitações.`);
      setPrevia(null);
      recarregar();
    } catch (er: any) {
      toast(er.message, 'erro');
    } finally {
      setEnviando(false);
    }
  }

  const prevSla = previa ? previa.leitura.linhas.filter((l) => (l.sla_total ?? 0) >= SLA_SUGESTAO && temPalavra(l.procedimento)) : [];

  return (
    <div className="acessos">
      <h1 className="h-pagina">Base de solicitações pendentes (SIGO)</h1>
      <p className="mut" style={{ marginTop: -6 }}>
        A base alimenta as sugestões de casos para a Fidelização. Atualize 3 vezes ao dia: manhã, tarde e noite.
      </p>

      <section className="card" style={{ marginBottom: 14 }}>
        <div className="card-cab">
          <h2>Base atual</h2>
          {alertas.baseAtrasada && <span className="chip etapa-nova">Falta a base da {turno?.nome}</span>}
        </div>
        {importacao === undefined ? (
          <p className="mut">Carregando…</p>
        ) : !importacao ? (
          <p className="mut">Nenhuma base importada ainda.</p>
        ) : (
          <div className="cifras-base">
            <div>
              <span className="mut">Importada em</span>
              <b>{fdh(importacao.importado_em)}</b>
              <span className="mut pequeno">por {importacao.importado_por || '—'}</span>
            </div>
            <div>
              <span className="mut">Solicitações</span>
              <b>{importacao.linhas}</b>
              <span className="mut pequeno">{benef} beneficiários</span>
            </div>
            <div>
              <span className="mut">Com palavra-chave</span>
              <b>{comPalavra}</b>
              <span className="mut pequeno">no procedimento</span>
            </div>
            <div>
              <span className="mut">Sugestões D{SLA_SUGESTAO}+</span>
              <b>{listaSug.length}</b>
              <span className="mut pequeno">fora do sistema</span>
            </div>
            <div>
              <span className="mut">Atuação D{SLA_ATUACAO}+</span>
              <b>{listaAtu.length}</b>
              <span className="mut pequeno">fora do sistema</span>
            </div>
          </div>
        )}
      </section>

      <section className="card" style={{ marginBottom: 14 }}>
        <div className="card-cab">
          <h2>Subir nova base</h2>
        </div>
        <ol className="passos-base">
          <li>
            No Power BI <b>Painel de Solicitações Pendentes – Fidelização</b>, página <b>Visão Usuários</b>.
          </li>
          <li>
            Clique na linha <b>18 - FIDELIZAÇÃO MÉDICA CREDENCIAMENTO</b>.
          </li>
          <li>
            Na tabela <b>Análise de SLA, por Beneficiário</b>: <b>⋯ → Exportar dados → .xlsx</b>.
          </li>
          <li>Selecione o arquivo abaixo, confira a prévia e confirme.</li>
        </ol>
        <input
          ref={input}
          type="file"
          accept=".xlsx,.csv"
          hidden
          onChange={(e) => escolher(e.target.files?.[0])}
        />
        {!previa ? (
          <button className="b-azul" onClick={() => input.current?.click()} disabled={lendo}>
            {lendo ? 'Lendo arquivo…' : 'Selecionar arquivo exportado'}
          </button>
        ) : (
          <div className="anexar-box">
            <div>
              <b>{previa.arquivo}</b>
            </div>
            <div className="pequeno">
              {previa.leitura.linhas.length} solicitações · {new Set(previa.leitura.linhas.map((l) => l.carteira)).size}{' '}
              beneficiários · {prevSla.length} autorizações com palavra-chave e D{SLA_SUGESTAO}+
              {previa.leitura.ignoradas > 0 && (
                <span className="mut"> · {previa.leitura.ignoradas} linha(s) de total/filtro ignorada(s)</span>
              )}
            </div>
            <p className="mut pequeno" style={{ margin: 0 }}>
              Ao confirmar, esta base substitui a anterior para todos. Importado por {nome}.
            </p>
            <div className="anexar-acoes">
              <button className="b-lin mini" onClick={() => setPrevia(null)} disabled={enviando}>
                Cancelar
              </button>
              <button className="b-azul mini" onClick={confirmar} disabled={enviando}>
                {enviando ? 'Importando…' : 'Confirmar importação'}
              </button>
            </div>
          </div>
        )}
      </section>

      <section className="card">
        <div className="card-cab">
          <h2>O que a base está sugerindo</h2>
          <span className="mut pequeno">Procedimento com {PALAVRAS_TEXTO}</span>
        </div>
        <div className="tabs-base">
          <button className={aba === 'atuacao' ? 'on' : ''} onClick={() => setAba('atuacao')}>
            Pendentes de atuação · D{SLA_ATUACAO}+ ({listaAtu.length})
          </button>
          <button className={aba === 'sugestoes' ? 'on' : ''} onClick={() => setAba('sugestoes')}>
            Sugestões · D{SLA_SUGESTAO}+ ({listaSug.length})
          </button>
        </div>
        <ListaSugestoes
          lista={aba === 'atuacao' ? listaAtu : listaSug}
          notificar={admin ? { nome, enviadas } : undefined}
        />
      </section>
    </div>
  );
}
