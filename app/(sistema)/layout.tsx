'use client';
import { Protegido } from '@/components/Auth';
import { Topo } from '@/components/Topo';
import { AlertasProvider } from '@/components/Alertas';
import { Credito } from '@/components/Credito';

export default function SistemaLayout({ children }: { children: React.ReactNode }) {
  return (
    <Protegido>
      <AlertasProvider>
        <Topo />
        <main className="conteudo">{children}</main>
        <Credito />
      </AlertasProvider>
    </Protegido>
  );
}
