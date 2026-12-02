'use client';
import { useEffect, useState } from 'react';
import { Modal, useToast } from './ui';
import { atualizarCaso } from '@/lib/dados';
import type { Caso } from '@/lib/types';

/** Pede a deliberação antes de mover um caso para "Deliberado". */
export function Deliberar({
  caso,
  desfechos,
  onFechar,
  onFeito,
}: {
  caso: Caso | null;
  desfechos: string[];
  onFechar: () => void;
  onFeito?: (c: Caso) => void;
}) {
  const toast = useToast();
  const [deliberacao, setDeliberacao] = useState('');
  const [desfecho, setDesfecho] = useState('');
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    if (caso) {
      setDeliberacao(caso.deliberacao ?? '');
      setDesfecho(caso.desfecho ?? '');
    }
  }, [caso?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <Modal aberto={!!caso} titulo={caso ? `Deliberar · ${caso.nome}` : ''} onFechar={onFechar}>
      {caso && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!deliberacao.trim()) return;
            setSalvando(true);
            try {
              const c = await atualizarCaso(caso.id, {
                etapa: 'deliberado',
                deliberacao: deliberacao.trim(),
                desfecho: desfecho.trim() || null,
              });
              toast('Caso deliberado.');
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
            Deliberação (obrigatória)
            <textarea rows={4} value={deliberacao} onChange={(e) => setDeliberacao(e.target.value)} required autoFocus />
          </label>
          <div className="rodape-modal">
            <button type="button" className="b-lin" onClick={onFechar}>
              Cancelar
            </button>
            <button className="b-lar" disabled={salvando || !deliberacao.trim()}>
              {salvando ? 'Salvando…' : 'Registrar deliberação'}
            </button>
          </div>
        </form>
      )}
    </Modal>
  );
}
