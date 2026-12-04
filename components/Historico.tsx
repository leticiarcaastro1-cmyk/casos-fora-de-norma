'use client';
import { useState } from 'react';
import { apagarNota, registrarNota, useEventos } from '@/lib/dados';
import { fd, fdh } from '@/lib/format';
import { nomeEtapa, type Evento } from '@/lib/types';
import { useAuth } from './Auth';
import { useToast } from './ui';

export function descricao(e: Evento) {
  switch (e.tipo) {
    case 'criacao':
      return 'Caso incluído no sistema';
    case 'etapa':
      return `Moveu de ${nomeEtapa(e.de)} para ${nomeEtapa(e.para)}`;
    case 'pauta':
      return e.para ? `Levou para a pauta de ${fd(e.para)}${e.de ? ` (era ${fd(e.de)})` : ''}` : 'Retirou da pauta';
    case 'deliberacao':
      return 'Registrou deliberação';
    case 'resolucao':
      return 'Resolveu sem deliberação';
    case 'edicao':
      return e.texto ?? 'Editou o caso';
    case 'evidencia':
      return e.texto ?? 'Evidência';
    default:
      return 'Tratativa';
  }
}

export function Historico({ casoId, limite, compacto }: { casoId: string; limite?: number; compacto?: boolean }) {
  const eventos = useEventos(casoId);
  const { session } = useAuth();
  const toast = useToast();
  const [texto, setTexto] = useState('');
  const [salvando, setSalvando] = useState(false);
  const [confirmar, setConfirmar] = useState<string | null>(null);

  const enviar = async () => {
    const t = texto.trim();
    if (!t) return;
    setSalvando(true);
    try {
      await registrarNota(casoId, t);
      setTexto('');
    } catch (er: any) {
      toast(er.message, 'erro');
    } finally {
      setSalvando(false);
    }
  };

  const lista = eventos ? (limite ? eventos.slice(0, limite) : eventos) : null;

  return (
    <div className={`historico${compacto ? ' compacto' : ''}`}>
      {!compacto && (
        <div className="nova-nota">
          <textarea
            rows={3}
            placeholder="Registrar tratativa: ligação, consulta, contato com médico, retorno do beneficiário…"
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) enviar();
            }}
          />
          <div className="nn-acoes">
            <span className="mut pequeno">Ctrl + Enter para registrar</span>
            <button className="b-azul" onClick={enviar} disabled={salvando || !texto.trim()}>
              {salvando ? 'Registrando…' : 'Registrar tratativa'}
            </button>
          </div>
        </div>
      )}
      {!lista ? (
        <p className="mut">Carregando histórico…</p>
      ) : !lista.length ? (
        <p className="mut">Nenhum registro ainda.</p>
      ) : (
        <ol className="linha-tempo">
          {lista.map((e) => (
            <li key={e.id} className={`ev ev-${e.tipo}`}>
              <div className="ev-cab">
                <b>{e.autor_nome || 'Sistema'}</b>
                <span className="mut">{fdh(e.created_at)}</span>
              </div>
              {e.tipo === 'nota' || e.tipo === 'deliberacao' || e.tipo === 'resolucao' ? (
                <>
                  {e.tipo === 'deliberacao' && <div className="ev-rot">Deliberação</div>}
                  {e.tipo === 'resolucao' && <div className="ev-rot">Resolvido sem deliberação</div>}
                  <div className="ev-texto">{e.texto}</div>
                </>
              ) : (
                <div className="ev-sis">{descricao(e)}</div>
              )}
              {!compacto && e.tipo === 'nota' && e.autor_id === session?.user?.id && (
                <button
                  className={`link-apagar${confirmar === e.id ? ' confirmar' : ''}`}
                  onBlur={() => setConfirmar((c) => (c === e.id ? null : c))}
                  onClick={async () => {
                    if (confirmar !== e.id) return setConfirmar(e.id);
                    try {
                      await apagarNota(e.id);
                    } catch (er: any) {
                      toast(er.message, 'erro');
                    }
                  }}
                >
                  {confirmar === e.id ? 'clique de novo para apagar' : 'apagar'}
                </button>
              )}
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
