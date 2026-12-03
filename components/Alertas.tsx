'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { useAuth } from './Auth';
import { Modal, useToast } from './ui';
import {
  marcarLida,
  notificar,
  useBase,
  useCasos,
  useNotificacoes,
  useUsuarios,
  type Notificacao,
} from '@/lib/dados';
import { PALAVRAS_TEXTO, SLA_ATUACAO, SLA_SUGESTAO, sugestoes, turnoAtual, type Sugestao } from '@/lib/base';
import { fdh } from '@/lib/format';

type Painel = 'sugestoes' | 'atuacao' | 'notificacoes' | 'lembrete' | null;
interface AlertasCtx {
  abrir: (p: Exclude<Painel, null>) => void;
  naoLidas: number;
  qtdSugestoes: number;
  qtdAtuacao: number;
  baseAtrasada: boolean;
}
const Ctx = createContext<AlertasCtx>({ abrir: () => {}, naoLidas: 0, qtdSugestoes: 0, qtdAtuacao: 0, baseAtrasada: false });
export const useAlertas = () => useContext(Ctx);

const ss = {
  get: (k: string) => {
    try {
      return sessionStorage.getItem(k);
    } catch {
      return null;
    }
  },
  set: (k: string) => {
    try {
      sessionStorage.setItem(k, '1');
    } catch {}
  },
};
const ls = {
  get: (k: string) => {
    try {
      return localStorage.getItem(k);
    } catch {
      return null;
    }
  },
  set: (k: string) => {
    try {
      localStorage.setItem(k, '1');
    } catch {}
  },
};

export const mensagemPadrao = (nome: string) =>
  `Administrador(a) ${nome} sinaliza este caso para sua atuação e registro na fila de casos.`;

export function AlertasProvider({ children }: { children: React.ReactNode }) {
  const { admin, importaBase, session, nome } = useAuth();
  const email = session?.user.email ?? null;
  const { casos } = useCasos();
  const { importacao, pendencias } = useBase(true);
  const { minhas, enviadas } = useNotificacoes(email);
  const [painel, setPainel] = useState<Painel>(null);
  const [agora, setAgora] = useState(() => new Date());

  useEffect(() => {
    const t = setInterval(() => setAgora(new Date()), 60_000);
    return () => clearInterval(t);
  }, []);

  const listaSug = useMemo(() => (casos ? sugestoes(pendencias, casos, SLA_SUGESTAO) : []), [pendencias, casos]);
  const listaAtu = useMemo(() => (casos ? sugestoes(pendencias, casos, SLA_ATUACAO) : []), [pendencias, casos]);
  const naoLidas = minhas.filter((n) => !n.lida_em);

  const turno = turnoAtual(agora);
  const baseAtrasada = Boolean(
    importaBase && turno && importacao !== undefined && (!importacao || new Date(importacao.importado_em) < turno.inicioEm),
  );

  // Abre os pop-ups automaticamente, um de cada vez, por ordem de prioridade
  useEffect(() => {
    if (painel || !casos || importacao === undefined) return;
    const novas = naoLidas.filter((n) => !ss.get(`notif-${n.id}`));
    if (novas.length) {
      novas.forEach((n) => ss.set(`notif-${n.id}`));
      return setPainel('notificacoes');
    }
    if (importacao) {
      if (admin && listaAtu.length && !ss.get(`atuacao-${importacao.id}`)) {
        ss.set(`atuacao-${importacao.id}`);
        return setPainel('atuacao');
      }
      if (!admin && listaSug.length && !ss.get(`sugestoes-${importacao.id}`)) {
        ss.set(`sugestoes-${importacao.id}`);
        return setPainel('sugestoes');
      }
    }
    if (baseAtrasada && turno && !ls.get(`lembrete-${turno.chave}`)) {
      ls.set(`lembrete-${turno.chave}`);
      return setPainel('lembrete');
    }
  }, [painel, casos, importacao, naoLidas.length, listaAtu.length, listaSug.length, admin, baseAtrasada, turno?.chave]); // eslint-disable-line react-hooks/exhaustive-deps

  const ctx: AlertasCtx = {
    abrir: setPainel,
    naoLidas: naoLidas.length,
    qtdSugestoes: listaSug.length,
    qtdAtuacao: listaAtu.length,
    baseAtrasada,
  };

  const fechar = () => setPainel(null);
  const rotuloBase = importacao ? `Base do SIGO de ${fdh(importacao.importado_em)}` : 'Nenhuma base importada ainda';

  return (
    <Ctx.Provider value={ctx}>
      {children}

      <Modal aberto={painel === 'sugestoes'} titulo="Casos sugeridos para a Fidelização" onFechar={fechar} largura={760}>
        <p className="mut" style={{ marginTop: 0 }}>
          Solicitações pendentes com <b>{PALAVRAS_TEXTO}</b> no procedimento, a partir do <b>D{SLA_SUGESTAO}</b>, que ainda não
          estão no sistema. {rotuloBase}.
        </p>
        <ListaSugestoes lista={listaSug} onIr={fechar} />
        <div className="rodape-modal">
          <button className="b-lin" onClick={fechar}>
            Ver depois
          </button>
        </div>
      </Modal>

      <Modal aberto={painel === 'atuacao'} titulo="Possíveis casos pendentes de atuação" onFechar={fechar} largura={820}>
        <p className="mut" style={{ marginTop: 0 }}>
          A partir do <b>D{SLA_ATUACAO}</b>, com <b>{PALAVRAS_TEXTO}</b> no procedimento, e ainda <b>fora da Fila de casos</b>.{' '}
          {rotuloBase}.
        </p>
        <ListaSugestoes lista={listaAtu} onIr={fechar} notificar={{ nome, enviadas }} />
        <div className="rodape-modal">
          <button className="b-lin" onClick={fechar}>
            Fechar
          </button>
        </div>
      </Modal>

      <Modal aberto={painel === 'notificacoes'} titulo="Avisos para você" onFechar={fechar} largura={640}>
        <ListaNotificacoes lista={minhas} onIr={fechar} />
      </Modal>

      <Modal aberto={painel === 'lembrete'} titulo="Hora de atualizar a base do SIGO" onFechar={fechar} largura={460}>
        <p style={{ marginTop: 0 }}>
          Ainda não foi importada a base da <b>{turno?.nome}</b>. {importacao ? `A última é de ${fdh(importacao.importado_em)}.` : ''}
        </p>
        <p className="mut pequeno">
          No Power BI (Painel de Solicitações Pendentes – Fidelização), em <b>Visão Usuários</b>, clique na linha{' '}
          <b>18 - Fidelização Médica Credenciamento</b> e exporte a tabela de baixo (⋯ → Exportar dados → .xlsx).
        </p>
        <div className="rodape-modal">
          <button className="b-lin" onClick={fechar}>
            Depois
          </button>
          <Link href="/base" className="b-azul botao" onClick={fechar}>
            Subir a base agora
          </Link>
        </div>
      </Modal>
    </Ctx.Provider>
  );
}

/* ---------------- Lista de sugestões (com notificação opcional) ---------------- */
export function ListaSugestoes({
  lista,
  onIr,
  notificar: notif,
}: {
  lista: Sugestao[];
  onIr?: () => void;
  notificar?: { nome: string; enviadas: Notificacao[] };
}) {
  const [aberto, setAberto] = useState<string | null>(null);
  const usuarios = useUsuarios(Boolean(notif));
  const nomeDe = (email: string) => usuarios.find((u) => u.email === email)?.nome || email.split('@')[0];
  if (!lista.length) return <p className="mut">Nenhum caso nesta regra agora.</p>;
  return (
    <ul className="lista-sug">
      {lista.map((s) => {
        const procs = [...new Set(s.itens.map((i) => i.procedimento))];
        const avisos = notif?.enviadas.filter((n) => n.carteira === s.carteira) ?? [];
        return (
          <li key={s.carteira}>
            <div className="sug-linha">
              <span className={`sla ${s.sla >= SLA_ATUACAO ? 'alto' : ''}`}>D{s.sla}</span>
              <div className="sug-info">
                <b>{s.beneficiario}</b>
                <span className="mut pequeno">
                  {s.carteira}
                  {s.itens[0].uf ? ` · ${s.itens[0].uf}` : ''}
                  {s.itens[0].operadora ? ` · ${s.itens[0].operadora}` : ''}
                  {s.itens.length > 1 ? ` · ${s.itens.length} autorizações` : ''}
                </span>
                <span className="pequeno">{procs.join(' · ')}</span>
                {avisos.length > 0 && (
                  <span className="pequeno avisado">
                    Notificado: {avisos.map((a) => `${nomeDe(a.para_email)} (${fdh(a.criado_em)})`).join(', ')}
                  </span>
                )}
              </div>
              <div className="sug-acoes">
                <Link href={`/caso/novo?carteira=${encodeURIComponent(s.carteira)}`} className="b-azul mini botao" onClick={onIr}>
                  Adicionar caso
                </Link>
                {notif && (
                  <button className="b-lin mini" onClick={() => setAberto(aberto === s.carteira ? null : s.carteira)}>
                    Notificar usuário
                  </button>
                )}
              </div>
            </div>
            {notif && aberto === s.carteira && (
              <FormNotificar s={s} nome={notif.nome} onEnviado={() => setAberto(null)} />
            )}
          </li>
        );
      })}
    </ul>
  );
}

function FormNotificar({ s, nome, onEnviado }: { s: Sugestao; nome: string; onEnviado: () => void }) {
  const usuarios = useUsuarios(true);
  const { session } = useAuth();
  const toast = useToast();
  const [para, setPara] = useState('');
  const [msgExtra, setMsgExtra] = useState('');
  const [enviando, setEnviando] = useState(false);
  const padrao = mensagemPadrao(nome);
  const eu = (session?.user.email || '').toLowerCase();
  return (
    <form
      className="form-notif"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!para) return;
        setEnviando(true);
        try {
          await notificar({
            para_email: para,
            carteira: s.carteira,
            beneficiario: s.beneficiario,
            procedimento: [...new Set(s.itens.map((i) => i.procedimento))].join(' · '),
            sla_total: s.sla,
            mensagem_padrao: padrao,
            mensagem: msgExtra,
          });
          toast('Notificação enviada.');
          onEnviado();
        } catch (er: any) {
          toast(er.message, 'erro');
        } finally {
          setEnviando(false);
        }
      }}
    >
      <label className="campo">
        Enviar para
        <select value={para} onChange={(e) => setPara(e.target.value)} required>
          <option value="">Escolha o usuário…</option>
          {usuarios
            .filter((u) => u.email !== eu)
            .map((u) => (
              <option key={u.email} value={u.email}>
                {u.nome || u.email}
              </option>
            ))}
        </select>
      </label>
      <div className="msg-padrao">{padrao}</div>
      <label className="campo">
        Mensagem (opcional)
        <textarea rows={2} maxLength={1000} value={msgExtra} onChange={(e) => setMsgExtra(e.target.value)} />
      </label>
      <div className="rodape-modal">
        <button className="b-azul mini" disabled={!para || enviando}>
          {enviando ? 'Enviando…' : 'Enviar notificação'}
        </button>
      </div>
    </form>
  );
}

/* ---------------- Notificações recebidas ---------------- */
function ListaNotificacoes({ lista, onIr }: { lista: Notificacao[]; onIr: () => void }) {
  const toast = useToast();
  const router = useRouter();
  const naoLidas = lista.filter((n) => !n.lida_em);
  const lidas = lista.filter((n) => n.lida_em).slice(0, 10);
  const marcar = async (ids: string[]) => {
    try {
      await marcarLida(ids);
    } catch (er: any) {
      toast(er.message, 'erro');
    }
  };
  const Item = ({ n }: { n: Notificacao }) => (
    <li className={n.lida_em ? 'lida' : ''}>
      <div className="mut pequeno">{fdh(n.criado_em)}</div>
      <p style={{ margin: '2px 0' }}>{n.mensagem_padrao}</p>
      {n.mensagem && <p className="msg-extra">“{n.mensagem}”</p>}
      <div className="pequeno">
        <b>{n.beneficiario}</b> · {n.carteira}
        {n.sla_total != null ? ` · D${n.sla_total}` : ''}
        {n.procedimento ? ` · ${n.procedimento}` : ''}
      </div>
      <div className="acoes-notif">
        {n.carteira && (
          <button
            className="b-azul mini"
            onClick={() => {
              if (!n.lida_em) marcar([n.id]);
              onIr();
              router.push(`/caso/novo?carteira=${encodeURIComponent(n.carteira!)}`);
            }}
          >
            Adicionar caso
          </button>
        )}
        {!n.lida_em && (
          <button className="b-lin mini" onClick={() => marcar([n.id])}>
            Marcar como lida
          </button>
        )}
      </div>
    </li>
  );
  return (
    <>
      {!lista.length && <p className="mut">Nenhum aviso.</p>}
      {naoLidas.length > 0 && (
        <ul className="lista-notif">
          {naoLidas.map((n) => (
            <Item key={n.id} n={n} />
          ))}
        </ul>
      )}
      {lidas.length > 0 && (
        <>
          <h3 className="mut pequeno" style={{ margin: '12px 0 6px' }}>
            Lidos recentemente
          </h3>
          <ul className="lista-notif">
            {lidas.map((n) => (
              <Item key={n.id} n={n} />
            ))}
          </ul>
        </>
      )}
      <div className="rodape-modal">
        {naoLidas.length > 1 && (
          <button className="b-lin" onClick={() => marcar(naoLidas.map((n) => n.id))}>
            Marcar todas como lidas
          </button>
        )}
        <button className="b-lin" onClick={onIr}>
          Fechar
        </button>
      </div>
    </>
  );
}
