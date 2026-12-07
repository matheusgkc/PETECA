import type { Metadata, Viewport } from 'next';
import { Plus_Jakarta_Sans, Fraunces } from 'next/font/google';
import './globals.css';
import { PrivacyProvider } from '@/contexts/PrivacyContext';
import { ToastProvider } from '@/contexts/ToastContext';
import BottomNav from '@/components/BottomNav';

const jakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-sans',
  display: 'swap',
});

const fraunces = Fraunces({
  subsets: ['latin'],
  variable: '--font-display',
  display: 'swap',
  axes: ['SOFT', 'opsz'],
});

export const metadata: Metadata = {
  title: 'PETECA',
  description: 'Sistema financeiro pessoal',
  manifest: '/manifest.json',
  icons: {
    icon: [
      { url: '/logos/logocrhome.png?v=5', sizes: '40x40', type: 'image/png' },
    ],
    apple: [
      { url: '/icons/icon-192.png?v=4', sizes: '192x192', type: 'image/png' },
      { url: '/icons/icon-512.png?v=4', sizes: '512x512', type: 'image/png' },
    ],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'PETECA',
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  themeColor: '#F2E8DC',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" className={`${jakarta.variable} ${fraunces.variable}`}>
      <head>
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="default" />
        <meta name="apple-mobile-web-app-title" content="PETECA" />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="theme-color" content="#F2E8DC" />
      </head>
      <body className="bg-earth text-bark font-sans min-h-screen pb-24 antialiased overflow-x-hidden">
        <PrivacyProvider>
          <ToastProvider>
            <main className="max-w-lg mx-auto px-4 pt-safe min-w-0 overflow-x-hidden">
              {children}
            </main>
            <BottomNav />
          </ToastProvider>
        </PrivacyProvider>
      </body>
    </html>
  );
}
