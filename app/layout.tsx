import type { Metadata, Viewport } from 'next';
import './globals.css';
import { AuthProvider } from '@/components/Auth';
import { ToastProvider } from '@/components/ui';

export const metadata: Metadata = {
  title: 'Fidelização Médica · Casos Fora de Norma',
  description: 'Sistema interno de acompanhamento de casos fora de norma. Idealizado por Tania Ramchandani, com colaboração de Letícia Rigueira.',
  authors: [{ name: 'Tania Ramchandani' }, { name: 'Letícia Rigueira' }],
  creator: 'Tania Ramchandani',
  robots: { index: false, follow: false },
};
export const viewport: Viewport = { width: 'device-width', initialScale: 1, themeColor: '#0054A6' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <body>
        <AuthProvider>
          <ToastProvider>{children}</ToastProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
