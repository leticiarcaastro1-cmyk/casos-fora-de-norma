'use client';
import { Protegido } from '@/components/Auth';
import { Topo } from '@/components/Topo';

export default function SistemaLayout({ children }: { children: React.ReactNode }) {
  return (
    <Protegido>
      <Topo />
      <main className="conteudo">{children}</main>
    </Protegido>
  );
}
