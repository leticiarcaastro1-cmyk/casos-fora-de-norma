'use client';
import { useRef, useState } from 'react';
import { anexarEvidencia, buscarEventos, linkEvidencia, removerEvidencia, useEvidencias, LIMITE_EVIDENCIA } from '@/lib/dados';
import { fdh } from '@/lib/format';
import type { Evidencia } from '@/lib/types';
import { useAuth } from './Auth';
import { Modal, useToast } from './ui';

const tamanho = (b: number | null) =>
  b == null ? '' : b < 1024 * 1024 ? `${Math.max(1, Math.round(b / 1024))} KB` : `${(b / 1024 / 1024).toFixed(1).replace('.', ',')} MB`;

const icone = (t: string | null, nome: string) => {
  const n = nome.toLowerCase();
  if ((t || '').includes('pdf') || n.endsWith('.pdf')) return 'PDF';
  if ((t || '').startsWith('image/')) return 'IMG';
  if (/\.(docx?|odt|rtf)$/.test(n)) return 'DOC';
  if (/\.(xlsx?|csv|ods)$/.test(n)) return 'XLS';
  return 'ARQ';
};

export function Evidencias({ casoId, compacto }: { casoId: string; compacto?: boolean }) {
  const { evidencias, recarregar } = useEvidencias(casoId);
  const { session, admin } = useAuth();
  const toast = useToast();
  const input = useRef<HTMLInputElement>(null);
  const [arquivos, setArquivos] = useState<File[]>([]);
  const [descricao, setDescricao] = useState('');
  const [enviando, setEnviando] = useState<string | null>(null);
  const [remover, setRemover] = useState<Evidencia | null>(null);

  function escolher(lista: FileList | null) {
    if (!lista?.length) return;
    const ok: File[] = [];
    for (const f of Array.from(lista)) {
      if (f.size > LIMITE_EVIDENCIA) toast(`"${f.name}" passa de 25 MB e não foi incluído.`, 'erro');
      else ok.push(f);
    }
    setArquivos(ok);
    setDescricao('');
  }

  async function enviar() {
    let feitos = 0;
    for (const f of arquivos) {
      setEnviando(f.name);
      try {
        await anexarEvidencia(casoId, f, descricao);
        feitos++;
      } catch (er: any) {
        toast(er.message, 'erro');
      }
    }
    setEnviando(null);
    setArquivos([]);
    setDescricao('');
    if (input.current) input.current.value = '';
    if (feitos) {
      toast(feitos === 1 ? 'Evidência anexada.' : `${feitos} evidências anexadas.`);
      recarregar();
      buscarEventos(casoId);
    }
  }

  async function abrir(ev: Evidencia, baixar = false) {
    // abre a aba já no clique (evita bloqueio de pop-up) e depois aponta para o arquivo
    const aba = baixar ? null : window.open('', '_blank');
    try {
      const url = await linkEvidencia(ev.caminho, baixar ? ev.nome : undefined);
      if (aba) aba.location.href = url;
      else window.location.href = url;
    } catch (er: any) {
      aba?.close();
      toast(er.message, 'erro');
    }
  }

  const podeRemover = (ev: Evidencia) => admin || ev.autor_id === session?.user.id;

  return (
    <div className={`evidencias${compacto ? ' compacto' : ''}`}>
      <input
        ref={input}
        type="file"
        multiple
        hidden
        accept=".pdf,image/*,.doc,.docx,.xls,.xlsx,.csv,.txt,.odt,.ods,.rtf,.eml,.msg"
        onChange={(e) => escolher(e.target.files)}
      />
      {!arquivos.length ? (
        <button type="button" className="b-lin anexar" onClick={() => input.current?.click()} disabled={!!enviando}>
          + Anexar evidência
        </button>
      ) : (
        <div className="anexar-box">
          <div className="pequeno">
            <b>{arquivos.length === 1 ? arquivos[0].name : `${arquivos.length} arquivos selecionados`}</b>
            {arquivos.length === 1 && <span className="mut"> · {tamanho(arquivos[0].size)}</span>}
          </div>
          <input
            value={descricao}
            onChange={(e) => setDescricao(e.target.value)}
            placeholder="Descrição (opcional): ex.: laudo de 20/11, relatório do médico assistente"
            maxLength={200}
          />
          <div className="anexar-acoes">
            <button
              type="button"
              className="b-lin mini"
              disabled={!!enviando}
              onClick={() => {
                setArquivos([]);
                if (input.current) input.current.value = '';
              }}
            >
              Cancelar
            </button>
            <button type="button" className="b-azul mini" disabled={!!enviando} onClick={enviar}>
              {enviando ? `Enviando ${enviando.slice(0, 24)}…` : 'Enviar'}
            </button>
          </div>
        </div>
      )}

      {!evidencias ? (
        <p className="mut pequeno">Carregando…</p>
      ) : !evidencias.length ? (
        <p className="mut pequeno">{compacto ? 'Nenhuma evidência anexada.' : 'Nenhuma evidência anexada ainda. PDF, imagem, Word ou Excel, até 25 MB.'}</p>
      ) : (
        <ul className="lista-evid">
          {evidencias.map((ev) => (
            <li key={ev.id}>
              <span className="tipo-arq">{icone(ev.tipo, ev.nome)}</span>
              <span className="ev-info">
                <button type="button" className="link-arq" onClick={() => abrir(ev)} title="Abrir">
                  {ev.nome}
                </button>
                {ev.descricao && <span className="ev-desc">{ev.descricao}</span>}
                <span className="mut pequeno">
                  {[ev.autor_nome, fdh(ev.created_at), tamanho(ev.tamanho)].filter(Boolean).join(' · ')}
                </span>
              </span>
              {!compacto && (
                <span className="ev-acoes">
                  <button type="button" className="link-apagar" onClick={() => abrir(ev, true)}>
                    baixar
                  </button>
                  {podeRemover(ev) && (
                    <button type="button" className="link-apagar" onClick={() => setRemover(ev)}>
                      remover
                    </button>
                  )}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}

      <Modal aberto={!!remover} titulo="Remover evidência" onFechar={() => setRemover(null)} largura={440}>
        <p>
          Remover <b>{remover?.nome}</b> para todos? O arquivo é apagado e fica registrado no histórico quem removeu.
        </p>
        <div className="rodape-modal">
          <button className="b-lin" onClick={() => setRemover(null)}>
            Cancelar
          </button>
          <button
            className="b-ver"
            onClick={async () => {
              if (!remover) return;
              try {
                await removerEvidencia(remover);
                toast('Evidência removida.');
                setRemover(null);
                recarregar();
                buscarEventos(casoId);
              } catch (er: any) {
                toast(er.message, 'erro');
              }
            }}
          >
            Remover
          </button>
        </div>
      </Modal>
    </div>
  );
}
