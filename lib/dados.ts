'use client';
import { useEffect, useRef, useState } from 'react';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { sb } from './supabase';
import type { Caso, CasoEditavel, Evento, Evidencia, Sessao } from './types';
import type { Pendencia } from './base';

/* ------------------------------------------------------------------ */
/* Aviso local: o que esta aba grava aparece na hora, mesmo antes do   */
/* tempo real devolver. O tempo real cuida das outras pessoas.         */
/* ------------------------------------------------------------------ */
type Mudanca =
  | { tabela: 'casos'; tipo: 'upsert'; row: Caso }
  | { tabela: 'casos'; tipo: 'delete'; id: string }
  | { tabela: 'eventos'; tipo: 'upsert'; row: Evento }
  | { tabela: 'eventos'; tipo: 'delete'; id: string }
  | { tabela: 'sessao'; tipo: 'upsert'; row: Sessao };
const ouvintes = new Set<(m: Mudanca) => void>();
const avisar = (m: Mudanca) => ouvintes.forEach((f) => f(m));

let seq = 0;
const nomeCanal = (base: string) => `${base}-${Date.now().toString(36)}-${++seq}`;

/* ------------------------------------------------------------------ */
/* Estado da conexão ao vivo (para o indicador do topo)                */
/* ------------------------------------------------------------------ */
type StatusConexao = 'conectando' | 'ao-vivo' | 'reconectando';
let statusAtual: StatusConexao = 'conectando';
const ouvintesStatus = new Set<(s: StatusConexao) => void>();
function setStatus(s: StatusConexao) {
  statusAtual = s;
  ouvintesStatus.forEach((f) => f(s));
}
export function useConexao() {
  const [s, setS] = useState<StatusConexao>(statusAtual);
  useEffect(() => {
    ouvintesStatus.add(setS);
    return () => {
      ouvintesStatus.delete(setS);
    };
  }, []);
  return s;
}

function aplicar<T extends { id: string }>(lista: T[] | null, row: T): T[] | null {
  if (!lista) return lista;
  const i = lista.findIndex((x) => x.id === row.id);
  if (i < 0) return [...lista, row];
  const n = lista.slice();
  n[i] = { ...n[i], ...row };
  return n;
}

/* ------------------------------------------------------------------ */
/* Casos (todos), ao vivo                                              */
/* ------------------------------------------------------------------ */
export function useCasos() {
  const [casos, setCasos] = useState<Caso[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    let vivo = true;
    const c = sb();
    const carregar = async () => {
      const { data, error } = await c.from('casos').select('*').order('updated_at', { ascending: false });
      if (!vivo) return;
      if (error) setErro(error.message);
      else {
        setErro(null);
        setCasos((data ?? []) as Caso[]);
      }
    };
    const ch = c
      .channel(nomeCanal('casos'))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'casos' }, (p: any) => {
        if (!vivo) return;
        if (p.eventType === 'DELETE') {
          const id = p.old?.id;
          if (id) setCasos((l) => (l ? l.filter((x) => x.id !== id) : l));
        } else if (p.new?.id) {
          setCasos((l) => aplicar(l, p.new as Caso));
        }
      })
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          setStatus('ao-vivo');
          carregar(); // recarrega ao (re)conectar para não perder nada
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
          if (vivo) setStatus('reconectando');
        }
      });
    carregar();
    const local = (m: Mudanca) => {
      if (m.tabela !== 'casos') return;
      if (m.tipo === 'delete') setCasos((l) => (l ? l.filter((x) => x.id !== m.id) : l));
      else setCasos((l) => aplicar(l, m.row));
    };
    ouvintes.add(local);
    const aoVoltar = () => document.visibilityState === 'visible' && carregar();
    document.addEventListener('visibilitychange', aoVoltar);
    return () => {
      vivo = false;
      ouvintes.delete(local);
      document.removeEventListener('visibilitychange', aoVoltar);
      c.removeChannel(ch);
    };
  }, []);

  return { casos, erro };
}

/* ------------------------------------------------------------------ */
/* Histórico de um caso, ao vivo                                       */
/* ------------------------------------------------------------------ */
export function useEventos(casoId: string | null | undefined) {
  const [eventos, setEventos] = useState<Evento[] | null>(null);

  useEffect(() => {
    if (!casoId) {
      setEventos(null);
      return;
    }
    let vivo = true;
    setEventos(null);
    const c = sb();
    const carregar = async () => {
      const { data } = await c
        .from('eventos')
        .select('*')
        .eq('caso_id', casoId)
        .order('created_at', { ascending: false });
      if (vivo) setEventos((data ?? []) as Evento[]);
    };
    const ch = c
      .channel(nomeCanal('eventos'))
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'eventos', filter: `caso_id=eq.${casoId}` },
        (p: any) => {
          if (!vivo) return;
          if (p.eventType === 'DELETE') {
            const id = p.old?.id;
            if (id) setEventos((l) => (l ? l.filter((x) => x.id !== id) : l));
          } else if (p.new?.id && p.new.caso_id === casoId)
            setEventos((l) => ordenarEventos(aplicar(l, p.new as Evento)));
        },
      )
      .subscribe((s) => s === 'SUBSCRIBED' && vivo && carregar());
    carregar();
    const local = (m: Mudanca) => {
      if (m.tabela !== 'eventos') return;
      if (m.tipo === 'delete') setEventos((l) => (l ? l.filter((x) => x.id !== m.id) : l));
      else if (m.row.caso_id === casoId) setEventos((l) => ordenarEventos(aplicar(l, m.row)));
    };
    ouvintes.add(local);
    return () => {
      vivo = false;
      ouvintes.delete(local);
      c.removeChannel(ch);
    };
  }, [casoId]);

  return eventos;
}
const ordenarEventos = (l: Evento[] | null) =>
  l ? l.slice().sort((a, b) => b.created_at.localeCompare(a.created_at)) : l;

/* ------------------------------------------------------------------ */
/* Sessão da reunião de pauta, ao vivo                                 */
/* ------------------------------------------------------------------ */
export function useSessao() {
  const [sessao, setSessao] = useState<Sessao | null>(null);
  useEffect(() => {
    let vivo = true;
    const c = sb();
    const carregar = async () => {
      const { data } = await c.from('pauta_sessao').select('*').eq('id', 1).maybeSingle();
      if (vivo && data) setSessao(data as Sessao);
    };
    const ch = c
      .channel(nomeCanal('sessao'))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'pauta_sessao' }, (p: any) => {
        if (vivo && p.new?.id) setSessao(p.new as Sessao);
      })
      .subscribe((s) => s === 'SUBSCRIBED' && carregar());
    carregar();
    const local = (m: Mudanca) => m.tabela === 'sessao' && setSessao(m.row);
    ouvintes.add(local);
    return () => {
      vivo = false;
      ouvintes.delete(local);
      c.removeChannel(ch);
    };
  }, []);
  return sessao;
}

/* ------------------------------------------------------------------ */
/* Presença: quem está com a mesma tela aberta agora                   */
/* ------------------------------------------------------------------ */
export interface Presente {
  id: string;
  nome: string;
  caso?: string | null;
}
export function usePresenca(sala: string | null, eu: Presente | null) {
  const [presentes, setPresentes] = useState<Presente[]>([]);
  const canal = useRef<RealtimeChannel | null>(null);
  const euRef = useRef(eu);
  euRef.current = eu;

  useEffect(() => {
    if (!sala || !eu?.id) return;
    const c = sb();
    const ch = c.channel(`presenca:${sala}`, { config: { presence: { key: eu.id } } });
    ch.on('presence', { event: 'sync' }, () => {
      const st = ch.presenceState() as Record<string, any[]>;
      const lista: Presente[] = [];
      for (const [id, metas] of Object.entries(st)) {
        const m = metas[metas.length - 1] || {};
        lista.push({ id, nome: String(m.nome || 'Alguém'), caso: m.caso ?? null });
      }
      setPresentes(lista);
    }).subscribe(async (s) => {
      if (s === 'SUBSCRIBED' && euRef.current) await ch.track(euRef.current);
    });
    canal.current = ch;
    return () => {
      canal.current = null;
      c.removeChannel(ch);
    };
  }, [sala, eu?.id]);

  // atualiza o que eu estou vendo (ex.: caso aberto na reunião) sem reconectar
  const chaveEu = eu ? `${eu.nome}|${eu.caso ?? ''}` : '';
  useEffect(() => {
    if (canal.current && euRef.current) canal.current.track(euRef.current).catch(() => {});
  }, [chaveEu]);

  return presentes;
}

/* ------------------------------------------------------------------ */
/* Ações (gravam no banco; o histórico é registrado pelo próprio banco) */
/* ------------------------------------------------------------------ */
const msg = (e: any) => {
  const m = String(e?.message || e || 'Erro desconhecido');
  if (/row-level security|permission denied/i.test(m))
    return 'Sem permissão: seu e-mail não está autorizado no sistema.';
  if (/Failed to fetch|NetworkError/i.test(m)) return 'Sem conexão com a internet. Tente de novo.';
  return m;
};

export async function atualizarCaso(id: string, patch: Partial<CasoEditavel>): Promise<Caso> {
  const { data, error } = await sb().from('casos').update(patch).eq('id', id).select().single();
  if (error) throw new Error(msg(error));
  avisar({ tabela: 'casos', tipo: 'upsert', row: data as Caso });
  return data as Caso;
}

export async function criarCaso(dados: Partial<CasoEditavel>): Promise<Caso> {
  const { data, error } = await sb().from('casos').insert(dados).select().single();
  if (error) throw new Error(msg(error));
  avisar({ tabela: 'casos', tipo: 'upsert', row: data as Caso });
  return data as Caso;
}

export async function excluirCaso(id: string) {
  const { error } = await sb().from('casos').delete().eq('id', id);
  if (error) throw new Error(msg(error));
  avisar({ tabela: 'casos', tipo: 'delete', id });
}

export async function registrarNota(casoId: string, texto: string): Promise<Evento> {
  const { data, error } = await sb()
    .from('eventos')
    .insert({ caso_id: casoId, tipo: 'nota', texto })
    .select()
    .single();
  if (error) throw new Error(msg(error));
  avisar({ tabela: 'eventos', tipo: 'upsert', row: data as Evento });
  return data as Evento;
}

export async function apagarNota(id: string) {
  const { error } = await sb().from('eventos').delete().eq('id', id);
  if (error) throw new Error(msg(error));
  avisar({ tabela: 'eventos', tipo: 'delete', id });
}

export async function atualizarSessao(patch: Partial<Sessao>): Promise<Sessao> {
  const { data, error } = await sb().from('pauta_sessao').update(patch).eq('id', 1).select().single();
  if (error) throw new Error(msg(error));
  avisar({ tabela: 'sessao', tipo: 'upsert', row: data as Sessao });
  return data as Sessao;
}

/** Recarrega o histórico após uma ação que gera eventos no banco (gatilhos). */
export async function buscarEventos(casoId: string) {
  const { data } = await sb()
    .from('eventos')
    .select('*')
    .eq('caso_id', casoId)
    .order('created_at', { ascending: false })
    .limit(5);
  (data ?? []).forEach((row) => avisar({ tabela: 'eventos', tipo: 'upsert', row: row as Evento }));
}

/* ------------------------------------------------------------------ */
/* Pedidos de acesso (só administradoras enxergam), ao vivo            */
/* ------------------------------------------------------------------ */
export interface Solicitacao {
  id: string;
  nome: string;
  email: string;
  motivo: string | null;
  status: 'pendente' | 'aprovado' | 'recusado';
  criado_em: string;
}
export function useSolicitacoes(ativo: boolean) {
  const [lista, setLista] = useState<Solicitacao[]>([]);
  const [versao, setVersao] = useState(0);
  useEffect(() => {
    if (!ativo) {
      setLista([]);
      return;
    }
    let vivo = true;
    const c = sb();
    const carregar = async () => {
      const { data } = await c
        .from('solicitacoes_acesso')
        .select('id,nome,email,motivo,status,criado_em')
        .eq('status', 'pendente')
        .order('criado_em', { ascending: true });
      if (vivo) setLista((data ?? []) as Solicitacao[]);
    };
    const ch = c
      .channel(nomeCanal('solicitacoes'))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'solicitacoes_acesso' }, () => vivo && carregar())
      .subscribe((s) => s === 'SUBSCRIBED' && vivo && carregar());
    carregar();
    return () => {
      vivo = false;
      c.removeChannel(ch);
    };
  }, [ativo, versao]);
  return { pendentes: lista, recarregar: () => setVersao((v) => v + 1) };
}

export async function decidirSolicitacao(id: string, status: 'aprovado' | 'recusado') {
  const { error } = await sb().from('solicitacoes_acesso').update({ status }).eq('id', id);
  if (error) throw new Error(msg(error));
}

/* ------------------------------------------------------------------ */
/* Evidências anexadas (arquivos numa pasta privada do Supabase)       */
/* ------------------------------------------------------------------ */
export const LIMITE_EVIDENCIA = 25 * 1024 * 1024;

export function useEvidencias(casoId: string | null | undefined) {
  const [lista, setLista] = useState<Evidencia[] | null>(null);
  const [versao, setVersao] = useState(0);
  useEffect(() => {
    if (!casoId) {
      setLista(null);
      return;
    }
    let vivo = true;
    setLista(null);
    const c = sb();
    const carregar = async () => {
      const { data } = await c
        .from('evidencias')
        .select('*')
        .eq('caso_id', casoId)
        .order('created_at', { ascending: false });
      if (vivo) setLista((data ?? []) as Evidencia[]);
    };
    const ch = c
      .channel(nomeCanal('evidencias'))
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'evidencias', filter: `caso_id=eq.${casoId}` },
        () => vivo && carregar(),
      )
      .subscribe((s) => s === 'SUBSCRIBED' && vivo && carregar());
    carregar();
    return () => {
      vivo = false;
      c.removeChannel(ch);
    };
  }, [casoId, versao]);
  return { evidencias: lista, recarregar: () => setVersao((v) => v + 1) };
}

const nomeSeguro = (n: string) =>
  n
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z0-9._-]+/g, '_')
    .replace(/_+/g, '_')
    .slice(-120) || 'arquivo';

export async function anexarEvidencia(casoId: string, arquivo: File, descricao: string) {
  if (arquivo.size > LIMITE_EVIDENCIA) throw new Error(`"${arquivo.name}" passa de 25 MB.`);
  const id = typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : String(Date.now());
  const caminho = `${casoId}/${id}-${nomeSeguro(arquivo.name)}`;
  const c = sb();
  const up = await c.storage.from('evidencias').upload(caminho, arquivo, {
    contentType: arquivo.type || 'application/octet-stream',
    upsert: false,
  });
  if (up.error) throw new Error(msg(up.error));
  const { error } = await c.from('evidencias').insert({
    caso_id: casoId,
    caminho,
    nome: arquivo.name,
    descricao: descricao.trim() || null,
    tipo: arquivo.type || null,
    tamanho: arquivo.size,
  });
  if (error) {
    await c.storage.from('evidencias').remove([caminho]);
    throw new Error(msg(error));
  }
}

/** Link temporário (5 min) para abrir ou baixar o arquivo. */
export async function linkEvidencia(caminho: string, baixar?: string) {
  const { data, error } = await sb()
    .storage.from('evidencias')
    .createSignedUrl(caminho, 300, baixar ? { download: baixar } : undefined);
  if (error || !data?.signedUrl) throw new Error(msg(error || 'Não foi possível abrir o arquivo.'));
  return data.signedUrl;
}

export async function removerEvidencia(ev: Evidencia) {
  const c = sb();
  const { data, error } = await c.from('evidencias').delete().eq('id', ev.id).select('id');
  if (error) throw new Error(msg(error));
  if (!data?.length) throw new Error('Só quem anexou (ou uma administradora) pode remover esta evidência.');
  await c.storage.from('evidencias').remove([ev.caminho]);
}

/* ------------------------------------------------------------------ */
/* Base de solicitações pendentes (SIGO) e notificações                */
/* ------------------------------------------------------------------ */

export interface Importacao {
  id: string;
  importado_em: string;
  importado_por: string | null;
  arquivo: string | null;
  linhas: number;
}

/** Última base importada e suas linhas, ao vivo (recarrega quando alguém sobe uma nova). */
export function useBase(ativo = true) {
  const [importacao, setImportacao] = useState<Importacao | null | undefined>(undefined);
  const [pendencias, setPendencias] = useState<Pendencia[]>([]);
  const [versao, setVersao] = useState(0);
  useEffect(() => {
    if (!ativo) return;
    let vivo = true;
    const c = sb();
    const carregar = async () => {
      const { data: imp } = await c
        .from('importacoes_base')
        .select('*')
        .order('importado_em', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (!vivo) return;
      if (!imp) {
        setImportacao(null);
        setPendencias([]);
        return;
      }
      const todas: Pendencia[] = [];
      for (let de = 0; de < 20000; de += 1000) {
        const { data } = await c
          .from('pendencias')
          .select('*')
          .eq('importacao_id', imp.id)
          .range(de, de + 999);
        todas.push(...((data ?? []) as Pendencia[]));
        if (!data || data.length < 1000) break;
      }
      if (!vivo) return;
      setImportacao(imp as Importacao);
      setPendencias(todas);
    };
    const ch = c
      .channel(nomeCanal('base'))
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'importacoes_base' }, () => {
        if (vivo) setTimeout(carregar, 1500); // espera as linhas terminarem de gravar
      })
      .subscribe((s) => s === 'SUBSCRIBED' && vivo && carregar());
    carregar();
    return () => {
      vivo = false;
      c.removeChannel(ch);
    };
  }, [ativo, versao]);
  return { importacao, pendencias, recarregar: () => setVersao((v) => v + 1) };
}

export async function importarBase(arquivo: string, linhas: Pendencia[]) {
  const { data, error } = await sb().rpc('importar_pendencias', { p_arquivo: arquivo, p_linhas: linhas });
  if (error) {
    if (/SEM_PERMISSAO_IMPORTAR/.test(error.message)) throw new Error('Seu usuário não tem permissão para subir a base.');
    if (/BASE_VAZIA/.test(error.message)) throw new Error('O arquivo não tem linhas válidas.');
    throw new Error(msg(error));
  }
  return data as { id: string; linhas: number };
}

export interface Usuario {
  email: string;
  nome: string | null;
  admin: boolean;
  importa_base?: boolean;
}
export function useUsuarios(ativo = true) {
  const [lista, setLista] = useState<Usuario[]>([]);
  useEffect(() => {
    if (!ativo) return;
    let vivo = true;
    sb()
      .from('emails_autorizados')
      .select('email,nome,admin')
      .order('nome')
      .then(({ data }) => vivo && setLista((data ?? []) as Usuario[]));
    return () => {
      vivo = false;
    };
  }, [ativo]);
  return lista;
}

export interface Notificacao {
  id: string;
  para_email: string;
  de_nome: string | null;
  carteira: string | null;
  beneficiario: string | null;
  procedimento: string | null;
  sla_total: number | null;
  mensagem_padrao: string;
  mensagem: string | null;
  lida_em: string | null;
  criado_em: string;
}

/** Notificações recebidas por mim (e, para administradoras, todas as enviadas, para saber quem já foi avisado). */
export function useNotificacoes(email: string | null | undefined) {
  const [todas, setTodas] = useState<Notificacao[]>([]);
  const [versao, setVersao] = useState(0);
  useEffect(() => {
    if (!email) return;
    let vivo = true;
    const c = sb();
    const carregar = async () => {
      const { data } = await c
        .from('notificacoes')
        .select('*')
        .order('criado_em', { ascending: false })
        .limit(300);
      if (vivo) setTodas((data ?? []) as Notificacao[]);
    };
    const ch = c
      .channel(nomeCanal('notificacoes'))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'notificacoes' }, () => vivo && carregar())
      .subscribe((s) => s === 'SUBSCRIBED' && vivo && carregar());
    carregar();
    return () => {
      vivo = false;
      c.removeChannel(ch);
    };
  }, [email, versao]);
  const eu = (email || '').toLowerCase();
  return {
    minhas: todas.filter((n) => n.para_email === eu),
    enviadas: todas,
    recarregar: () => setVersao((v) => v + 1),
  };
}

export async function notificar(n: {
  para_email: string;
  carteira: string;
  beneficiario: string;
  procedimento: string;
  sla_total: number;
  mensagem_padrao: string;
  mensagem?: string;
}) {
  const { error } = await sb()
    .from('notificacoes')
    .insert({ ...n, mensagem: n.mensagem?.trim() || null });
  if (error) {
    if (/DESTINATARIO_SEM_ACESSO/.test(error.message)) throw new Error('Essa pessoa não tem acesso ao sistema.');
    throw new Error(msg(error));
  }
}

export async function marcarLida(ids: string[]) {
  if (!ids.length) return;
  const { error } = await sb().from('notificacoes').update({ lida_em: new Date().toISOString() }).in('id', ids);
  if (error) throw new Error(msg(error));
}
