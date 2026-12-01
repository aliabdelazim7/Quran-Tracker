/**
 * Quran Tracker Browser Extension — Popup Controller
 */

const BASE_URL = 'https://quran-tracker-gamma.vercel.app';

// Inspiring Quranic Verses on Memorization & Recitation
const DAILY_AYAHS = [
  {
    text: '«وَرَتِّلِ الْقُرْآنَ تَرْتِيلًا»',
    source: 'سورة المزمل: 4',
  },
  {
    text: '«بَلْ هُوَ آيَاتٌ بَيِّنَاتٌ فِي صُدُورِ الَّذِينَ أُوتُوا الْعِلْمَ»',
    source: 'سورة العنكبوت: 49',
  },
  {
    text: '«وَلَقَدْ يَسَّرْنَا الْقُرْآنَ لِلذِّكْرِ فَهَلْ مِن مُّدَّكِرٍ»',
    source: 'سورة القمر: 17',
  },
  {
    text: '«إِنَّ الَّذِينَ يَتْلُونَ كِتَابَ اللَّهِ وَأَقَامُوا الصَّلَاةَ... يَرْجُونَ تِجَارَةً لَّن تَبُورَ»',
    source: 'سورة فاطر: 29',
  },
  {
    text: '«اقْرَأْ وَرَبُّكَ الْأَكْرَمُ • الَّذِي عَلَّمَ بِالْقَلَمِ»',
    source: 'سورة العلق: 3-4',
  },
];

document.addEventListener('DOMContentLoaded', () => {
  initDailyInspiration();
  initNavigationHandlers();
  initFullAppButton();
});

// Rotate daily verse based on day of year
function initDailyInspiration() {
  const dayOfYear = Math.floor((new Date() - new Date(new Date().getFullYear(), 0, 0)) / 1000 / 60 / 60 / 24);
  const ayah = DAILY_AYAHS[dayOfYear % DAILY_AYAHS.length];

  const ayahTextEl = document.getElementById('dailyAyahText');
  const ayahSourceEl = document.getElementById('dailyAyahSource');

  if (ayahTextEl && ayahSourceEl) {
    ayahTextEl.textContent = ayah.text;
    ayahSourceEl.textContent = ayah.source;
  }
}

// Open URL in new or active browser tab
function navigateTo(path) {
  const targetUrl = `${BASE_URL}${path}`;

  // Save last visited path in storage if extension API is available
  if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
    chrome.storage.local.set({ lastVisitedPath: path });
  }

  // Open tab
  if (typeof chrome !== 'undefined' && chrome.tabs && chrome.tabs.create) {
    chrome.tabs.create({ url: targetUrl });
  } else {
    window.open(targetUrl, '_blank');
  }
}

// Bind quick navigation buttons
function initNavigationHandlers() {
  const navButtons = document.querySelectorAll('[data-url]');
  navButtons.forEach((btn) => {
    btn.addEventListener('click', (e) => {
      const path = btn.getAttribute('data-url');
      if (path) {
        navigateTo(path);
      }
    });
  });
}

// Bind "Open Full App" button
function initFullAppButton() {
  const fullAppBtn = document.getElementById('openFullAppBtn');
  if (fullAppBtn) {
    fullAppBtn.addEventListener('click', () => {
      navigateTo('/');
    });
  }
}
