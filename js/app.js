import { load, save } from './store.js';
import { toDateStr } from './dates.js';
import { render as renderToday } from './ui/today.js';
import { render as renderStats } from './ui/stats.js';
import { render as renderSettings } from './ui/settings.js';

const SCREENS = { today: renderToday, stats: renderStats, settings: renderSettings };

function pickStorage() {
  try {
    const s = window.localStorage;
    s.getItem('myroutine:probe');
    return { storage: s, unavailable: false };
  } catch {
    const m = new Map();
    return {
      unavailable: true,
      storage: {
        getItem: (k) => (m.has(k) ? m.get(k) : null),
        setItem: (k, v) => { m.set(k, String(v)); },
        removeItem: (k) => { m.delete(k); },
      },
    };
  }
}

const { storage, unavailable } = pickStorage();
const loaded = load(storage);
const today = toDateStr(new Date());

export const app = {
  storage,
  state: loaded.state,
  loadError: loaded.loadError,
  saveError: unavailable ? '이 브라우저에서는 저장을 쓸 수 없어요.' : null,
  today,
  selectedDate: today,
  tab: 'today',
  dispatch(mutator) {
    this.state = mutator(this.state);
    const r = save(this.storage, this.state);
    this.saveError = r.ok ? null : r.error;
    this.refresh();
  },
  refresh() {
    const root = document.getElementById('screen');
    for (const b of document.querySelectorAll('.tab')) {
      if (b.dataset.tab === this.tab) b.setAttribute('aria-current', 'page');
      else b.removeAttribute('aria-current');
    }
    root.replaceChildren();
    SCREENS[this.tab](root, this);
  },
};

for (const b of document.querySelectorAll('.tab')) {
  b.addEventListener('click', () => { app.tab = b.dataset.tab; app.refresh(); });
}

app.refresh();

// Local dev keeps files fresh; the service worker only runs on the deployed site (or with ?sw).
if ('serviceWorker' in navigator
  && (location.hostname !== 'localhost' && location.hostname !== '127.0.0.1' || location.search.includes('sw'))) {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}
