import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'رحلتي مع القرآن | Quran Tracker',
    short_name: 'رحلتي',
    description: 'الرفيق القرآني الذكي لتتبع الحفظ، تنظيم التسميع مع الشيخ، وجدولة المراجعة المتباعدة',
    start_url: '/dashboard',
    id: '/dashboard',
    scope: '/',
    display: 'standalone',
    display_override: ['standalone', 'window-controls-overlay', 'minimal-ui'],
    background_color: '#FBF9F5',
    theme_color: '#1B4332',
    orientation: 'portrait-primary',
    lang: 'ar',
    dir: 'rtl',
    categories: ['education', 'lifestyle', 'productivity', 'books'],
    icons: [
      {
        src: '/favicon.svg',
        sizes: 'any',
        type: 'image/svg+xml',
        purpose: 'any',
      },
      {
        src: '/icons/icon-192.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/icons/icon-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/icons/icon-maskable-192.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'maskable',
      },
      {
        src: '/icons/icon-maskable-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
    shortcuts: [
      {
        name: 'التسميع الذكي',
        short_name: 'التسميع',
        description: 'بدء جلسة تسميع وتلاوة فورية',
        url: '/student/recitation',
        icons: [{ src: '/icons/icon-192.png', sizes: '192x192' }],
      },
      {
        name: 'خطة اليوم والمراجعة',
        short_name: 'المراجعة',
        description: 'مراجعة الورد اليومي المقرر',
        url: '/revision',
        icons: [{ src: '/icons/icon-192.png', sizes: '192x192' }],
      },
      {
        name: 'خريطة المصحف',
        short_name: 'المصحف',
        description: 'استعراض تقدم السور والأجزاء',
        url: '/quran',
        icons: [{ src: '/icons/icon-192.png', sizes: '192x192' }],
      },
    ],
  };
}
