import type { Metadata, Viewport } from 'next';
import './globals.css';
import { AuthProvider } from '@/context/AuthContext';
import { QuranAppProvider } from '@/context/QuranAppContext';
import { InstallPromptModal } from '@/components/pwa/InstallPromptModal';

export const metadata: Metadata = {
  metadataBase: new URL('https://quran-tracker-gamma.vercel.app'),
  title: {
    default: 'رحلتي مع القرآن | Quran Tracker',
    template: '%s | رحلتي مع القرآن',
  },
  applicationName: 'رحلتي مع القرآن',
  description: 'تطبيق إسلامي راقٍ لمتابعة رحلة حفظ القرآن الكريم، تنظيم التسميع مع الشيخ، وجدولة المراجعة المتباعدة بدون تشتت.',
  manifest: '/manifest.json',
  icons: {
    icon: [
      { url: '/favicon.ico', sizes: 'any' },
      { url: '/favicon.svg', type: 'image/svg+xml' },
      { url: '/favicon-32x32.png', type: 'image/png', sizes: '32x32' },
      { url: '/favicon-16x16.png', type: 'image/png', sizes: '16x16' },
      { url: '/icons/icon-192.png', type: 'image/png', sizes: '192x192' },
      { url: '/icons/icon-512.png', type: 'image/png', sizes: '512x512' },
    ],
    apple: [
      { url: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' },
    ],
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'رحلتي مع القرآن',
  },
  openGraph: {
    type: 'website',
    locale: 'ar_EG',
    url: 'https://quran-tracker-gamma.vercel.app',
    siteName: 'رحلتي مع القرآن | Quran Tracker',
    title: 'رحلتي مع القرآن | الرفيق القرآني الذكي للحفظ والمراجعة',
    description: 'تطبيق إسلامي راقٍ لمتابعة رحلة حفظ القرآن الكريم، تنظيم التسميع مع الشيخ، وجدولة المراجعة بدون تشتت.',
    images: [
      {
        url: '/og-image.png',
        width: 1200,
        height: 630,
        alt: 'رحلتي مع القرآن | Quran Tracker',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'رحلتي مع القرآن | Quran Tracker',
    description: 'الرفيق القرآني الذكي لمتابعة الحفظ والمراجعة مع الشيخ',
    images: ['/og-image.png'],
  },
};

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#1B4332' },
    { media: '(prefers-color-scheme: dark)', color: '#081C15' },
  ],
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  userScalable: true,
  viewportFit: 'cover',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ar" dir="rtl" className="h-full" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <script
          dangerouslySetInnerHTML={{
            __html: `
              (function() {
                try {
                  var saved = localStorage.getItem('theme');
                  var prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
                  if (saved === 'dark' || (!saved && prefersDark)) {
                    document.documentElement.classList.add('dark');
                  } else {
                    document.documentElement.classList.remove('dark');
                  }
                } catch(e) {}
              })();
            `
          }}
        />
      </head>
      <body className="h-full antialiased selection:bg-[#1B4332] selection:text-white">
        <AuthProvider>
          <QuranAppProvider>
            {children}
            <InstallPromptModal />
          </QuranAppProvider>
        </AuthProvider>
        <script
          dangerouslySetInnerHTML={{
            __html: `
              if ('serviceWorker' in navigator && window.location.protocol === 'https:') {
                window.addEventListener('load', function() {
                  navigator.serviceWorker.register('/sw.js').catch(function(err) {
                    console.log('SW registration error:', err);
                  });
                });
              }
            `
          }}
        />
      </body>
    </html>
  );
}
