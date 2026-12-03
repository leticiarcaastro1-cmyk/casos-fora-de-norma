'use client';
import { useEffect, useState } from 'react';
import { Modal, useToast } from './ui';
import { atualizarCaso } from '@/lib/dados';
import type { Caso } from '@/lib/types';

/**
 * Pede o registro antes de encerrar um caso:
 * - "deliberar": move para "Deliberado" (deliberação obrigatória);
 * - "resolver": move para "Resolvido sem deliberação" (como foi resolvido, obrigatório).
 */
export function Deliberar({
  caso,
  desfechos,
  onFechar,
  onFeito,
  modo = 'deliberar',
}: {
  caso: Caso | null;
  desfechos: string[];
  onFechar: () => void;
  onFeito?: (c: Caso) => void;
  modo?: 'deliberar' | 'resolver';
}) {
  const toast = useToast();
  const resolver = modo === 'resolver';
  const [deliberacao, setDeliberacao] = useState('');
  const [desfecho, setDesfecho] = useState('');
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    if (caso) {
      setDeliberacao((resolver ? caso.resolucao : caso.deliberacao) ?? '');
      setDesfecho(caso.desfecho ?? '');
    }
  }, [caso?.id, modo]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <Modal aberto={!!caso} titulo={caso ? `${resolver ? 'Resolvido sem deliberação' : 'Deliberar'} · ${caso.nome}` : ''} onFechar={onFechar}>
      {caso && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!deliberacao.trim()) return;
            setSalvando(true);
            try {
              const c = await atualizarCaso(
                caso.id,
                resolver
                  ? { etapa: 'resolvido', resolucao: deliberacao.trim(), desfecho: desfecho.trim() || null }
                  : { etapa: 'deliberado', deliberacao: deliberacao.trim(), desfecho: desfecho.trim() || null },
              );
              toast(resolver ? 'Caso resolvido sem deliberação.' : 'Caso deliberado.');
              onFeito?.(c);
              onFechar();
            } catch (er: any) {
              toast(er.message, 'erro');
            } finally {
              setSalvando(false);
            }
          }}
        >
          <p className="mut" style={{ marginTop: 0 }}>
            {caso.solicitacao}
          </p>
          <datalist id="desfechos-mod">
            {desfechos.map((d) => (
              <option key={d} value={d} />
            ))}
          </datalist>
          <label className="campo">
            Desfecho
            <input
              list="desfechos-mod"
              value={desfecho}
              onChange={(e) => setDesfecho(e.target.value)}
              placeholder="Ex.: Liberalidade, Cancelar contrato, Junta médica"
            />
          </label>
          <label className="campo">
            {resolver ? 'Como foi resolvido (obrigatório)' : 'Deliberação (obrigatória)'}
            <textarea
              placeholder={resolver ? 'Ex.: Médico aceitou a alternativa do protocolo após contato do GNMED' : undefined} rows={4} value={deliberacao} onChange={(e) => setDeliberacao(e.target.value)} required autoFocus />
          </label>
          <div className="rodape-modal">
            <button type="button" className="b-lin" onClick={onFechar}>
              Cancelar
            </button>
            <button className={resolver ? 'b-verde' : 'b-lar'} disabled={salvando || !deliberacao.trim()}>
              {salvando ? 'Salvando…' : resolver ? 'Registrar resolução' : 'Registrar deliberação'}
            </button>
          </div>
        </form>
      )}
    </Modal>
  );
}
