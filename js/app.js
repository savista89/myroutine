import { load, save } from './store.js';
import { backupReminder } from './backup.js';
import { h, download, burst } from './ui/dom.js';
import { dayStats, dayColor } from './logic.js';
import { toDateStr, isNewDay, weekStartOf, monthStartOf } from './dates.js';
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

function banners(app) {
  const out = [];
  if (app.saveBlocked) {
    out.push(h('div', { class: 'banner error' },
      '저장된 데이터를 읽지 못했고 원본도 보관하지 못해서 저장을 멈췄어요. ',
      h('button', {
        class: 'link',
        onclick: () => {
          download(`myroutine-unreadable-${app.today}.json`, app.corruptRaw);
          app.saveBlocked = false;
          app.saveError = null;
          app.dispatch((s) => s);
        },
      }, '원본 내려받고 새로 시작')));
  } else if (app.saveError) {
    out.push(h('div', { class: 'banner error' }, '저장에 실패했어요. 설정에서 백업을 받아두세요.'));
  }
  if (app.loadError === 'corrupt' && !app.saveBlocked) {
    out.push(h('div', { class: 'banner error' }, '저장된 데이터를 읽지 못했어요. 원본은 보관돼 있어요.'));
  }
  if (backupReminder(app.state, new Date().toISOString())) {
    out.push(h('div', { class: 'banner' }, '백업한 지 오래됐어요. 설정에서 내보내기를 해두세요.'));
  }
  return out;
}

export const app = {
  storage,
  state: loaded.state,
  loadError: loaded.loadError,
  saveError: unavailable ? '이 브라우저에서는 저장을 쓸 수 없어요.' : null,
  // Corrupt data whose original could not be copied: saving now would destroy the only copy.
  saveBlocked: loaded.loadError === 'corrupt' && !loaded.preserved,
  corruptRaw: loaded.raw ?? null,
  storageUnavailable: unavailable,
  today,
  selectedDate: today,
  tab: 'today',
  dispatch(mutator) {
    const greenNow = () => dayColor(dayStats(this.state, this.selectedDate), this.state.settings.greenThreshold) === 'green';
    const wasGreen = greenNow();
    this.state = mutator(this.state);
    const turnedGreen = this.tab === 'today' && !wasGreen && greenNow();
    if (this.saveBlocked || this.storageUnavailable) this.saveError ??= '저장할 수 없어요.';
    else {
      const r = save(this.storage, this.state);
      this.saveError = r.ok ? null : r.error;
    }
    this.refresh();
    if (turnedGreen) {
      document.querySelector('.streak')?.classList.add('pop');
      burst();
    }
  },
  selectDate(date) {
    if (date > this.today) return;
    this.selectedDate = date;
    this.refresh();
  },
  refresh() {
    const root = document.getElementById('screen');
    for (const b of document.querySelectorAll('.tab')) {
      if (b.dataset.tab === this.tab) b.setAttribute('aria-current', 'page');
      else b.removeAttribute('aria-current');
    }
    root.replaceChildren(...banners(this));
    SCREENS[this.tab](root, this);
  },
};

for (const b of document.querySelectorAll('.tab')) {
  b.addEventListener('click', () => { app.tab = b.dataset.tab; app.refresh(); });
}

app.refresh();
navigator.storage?.persist?.().catch(() => {});

let clock = () => new Date();
function checkNewDay() {
  const now = clock();
  if (!isNewDay(app.today, now)) return;
  const followToday = app.selectedDate === app.today;
  if (app.statsWeek === weekStartOf(app.today)) app.statsWeek = null;
  if (app.statsMonth === monthStartOf(app.today)) app.statsMonth = null;
  app.today = toDateStr(now);
  if (followToday) app.selectedDate = app.today;
  app.refresh();
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) checkNewDay(); });
setInterval(checkNewDay, 60000);

if (location.search.includes('debug')) {
  window.__app = app;
  window.__setToday = (d) => {
    const [y, m, day] = d.split('-').map(Number);
    clock = () => new Date(y, m - 1, day, 12);
    checkNewDay();
  };
}

// Local dev keeps files fresh; the service worker only runs on the deployed site (or with ?sw).
if ('serviceWorker' in navigator
  && (location.hostname !== 'localhost' && location.hostname !== '127.0.0.1' || location.search.includes('sw'))) {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}

// Launch screen: stay long enough to read as intentional, then fade out and leave the DOM.
const splash = document.getElementById('splash');
if (splash) setTimeout(() => { splash.classList.add('hide'); setTimeout(() => splash.remove(), 400); }, 700);
