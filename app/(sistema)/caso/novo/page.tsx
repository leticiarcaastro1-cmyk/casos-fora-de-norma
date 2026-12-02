'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { criarCaso, useCasos } from '@/lib/dados';
import { hoje } from '@/lib/format';
import { CasoForm, deForm, formVazio, numeroInvalido, type FormCaso } from '@/components/CasoForm';
import { useToast } from '@/components/ui';

export default function NovoCaso() {
  const router = useRouter();
  const toast = useToast();
  const { casos } = useCasos();
  const [form, setForm] = useState<FormCaso>(() => formVazio(hoje()));
  const [salvando, setSalvando] = useState(false);

  const desfechos = useMemo(
    () => [...new Set((casos ?? []).map((c) => c.desfecho).filter(Boolean) as string[])].sort(),
    [casos],
  );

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
      <section className="card">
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
            setSalvando(true);
            try {
              const dados = deForm(form);
              if (dados.etapa === 'deliberado' && !dados.deliberacao) {
                setSalvando(false);
                return toast('Para incluir já deliberado, preencha a deliberação.', 'erro');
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
          <CasoForm valores={form} onChange={(k, v) => setForm((f) => ({ ...f, [k]: v }))} desfechos={desfechos} />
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
