'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import { useAuth } from './Auth';
import { Modal, useToast } from './ui';
import { useConexao, useSolicitacoes } from '@/lib/dados';

export function Topo() {
  const path = usePathname();
  const { nome, salvarNome, sair, session, admin } = useAuth();
  const conexao = useConexao();
  const { pendentes } = useSolicitacoes(admin);
  const toast = useToast();
  const [editNome, setEditNome] = useState(false);
  const [novoNome, setNovoNome] = useState('');

  const ativo = (p: string) => (p === '/' ? path === '/' : path.startsWith(p)) ? 'on' : '';

  return (
    <header className="topo">
      <div className="marca">
        <Link href="/" className="titulo">
          Fidelização Médica · Casos Fora de Norma
        </Link>
        <span className={`vivo ${conexao}`}>
          {conexao === 'ao-vivo' ? '● Ao vivo' : conexao === 'conectando' ? '○ Conectando…' : '○ Reconectando…'}
        </span>
      </div>
      <nav className="nav">
        <Link href="/" className={ativo('/')}>
          Fila de casos
        </Link>
        <Link href="/pauta" className={ativo('/pauta')}>
          Reunião de pauta
        </Link>
        {admin && (
          <Link href="/acessos" className={ativo('/acessos')}>
            Acessos
            {pendentes.length > 0 && (
              <span className="badge" title={`${pendentes.length} pedido(s) de acesso aguardando`}>
                {pendentes.length}
              </span>
            )}
          </Link>
        )}
        <Link href="/caso/novo" className="novo">
          + Novo caso
        </Link>
      </nav>
      <div className="usuario">
        <button
          className="quem"
          title={`${session?.user?.email ?? ''} · clique para mudar como seu nome aparece`}
          onClick={() => {
            setNovoNome(nome);
            setEditNome(true);
          }}
        >
          {nome}
        </button>
        <button className="sair" onClick={sair}>
          Sair
        </button>
      </div>

      <Modal aberto={editNome} titulo="Como seu nome aparece" onFechar={() => setEditNome(false)} largura={420}>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!novoNome.trim()) return;
            try {
              await salvarNome(novoNome);
              toast('Nome atualizado.');
              setEditNome(false);
            } catch (er: any) {
              toast(er.message, 'erro');
            }
          }}
        >
          <label className="campo">
            Nome no histórico e na reunião
            <input value={novoNome} onChange={(e) => setNovoNome(e.target.value)} autoFocus maxLength={60} />
          </label>
          <div className="rodape-modal">
            <button type="button" className="b-lin" onClick={() => setEditNome(false)}>
              Cancelar
            </button>
            <button className="b-azul">Salvar</button>
          </div>
        </form>
      </Modal>
    </header>
  );
}
