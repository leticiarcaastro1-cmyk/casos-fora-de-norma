/** Crédito de autoria / propriedade intelectual do sistema. */
export const AUTORIA = 'Idealizado por: Tania Ramchandani e com colaboração de: Letícia Rigueira';

export function Credito({ claro = false }: { claro?: boolean }) {
  return (
    <footer className={`credito${claro ? ' claro' : ''}`}>
      <b>Fidelização Médica · Casos Fora de Norma</b>
      <span>{AUTORIA}</span>
    </footer>
  );
}
