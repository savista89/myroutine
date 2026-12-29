import { h, openSheet, colorOf } from './dom.js';
import { dayStats, dayColor, streak, isScheduled, isDone, skipsUsed, WEEKLY_SKIPS } from '../logic.js';
import { weekStartOf, weekDates, dayOfWeek, addDays } from '../dates.js';
import { setLog, bumpCount, clearLog, setSkip } from '../store.js';
import { openHabitForm } from './habit-form.js';

const DOW = ['일', '월', '화', '수', '목', '금', '토'];
const label = (date) => {
  const [, m, d] = date.split('-').map(Number);
  return `${m}월 ${d}일`;
};

function subtitle(st) {
  return st.scheduled === 0 ? '해야 할 습관이 없어요' : `${st.scheduled}개 중 ${st.done}개 완료`;
}

function weekStrip(app) {
  const { state, today, selectedDate } = app;
  const days = weekDates(weekStartOf(selectedDate)).map((date) => {
    const color = date > today ? null : dayColor(dayStats(state, date), state.settings.greenThreshold);
    const [, , d] = date.split('-').map(Number);
    const dow = DOW[dayOfWeek(date)];
    return h('button', {
      class: `day${date === selectedDate ? ' selected' : ''}${date === today ? ' today' : ''}`,
      disabled: date > today,
      'aria-label': label(date),
      onclick: () => app.selectDate(date),
    }, h('span', { class: 'dow' }, dow), h('span', { class: `dot ${color ?? 'none'}` }, String(d)));
  });
  const thisWeek = weekStartOf(selectedDate);
  const earliest = state.habits.reduce((m, x) => (x.createdAt < m ? x.createdAt : m), today);
  const go = (delta) => app.selectDate(delta > 0 && addDays(selectedDate, 7) > today ? today : addDays(selectedDate, delta * 7));
  return h('div', { class: 'weekrow' },
    h('button', { class: 'btn', 'aria-label': '이전 주', disabled: thisWeek <= weekStartOf(earliest), onclick: () => go(-1) }, '◀'),
    h('div', { class: 'weekstrip' }, days),
    h('button', { class: 'btn', 'aria-label': '다음 주', disabled: thisWeek >= weekStartOf(today), onclick: () => go(1) }, '▶'));
}

function numberSheet(app, habit, date, current) {
  openSheet((close) => {
    const input = h('input', {
      type: 'number', inputmode: 'decimal', step: 'any', class: 'field',
      value: typeof current === 'number' ? String(current) : '',
    });
    const done = () => {
      const v = Number(input.value);
      if (input.value.trim() === '' || !Number.isFinite(v)) return;
      app.dispatch((s) => setLog(s, date, habit.id, v));
      close();
    };
    return [
      h('h1', {}, `${habit.emoji} ${habit.name}`),
      h('label', { class: 'muted' }, habit.unit ? `값 (${habit.unit})` : '값'),
      input,
      h('div', { class: 'row-actions' },
        h('button', { class: 'btn danger', onclick: () => { app.dispatch((s) => clearLog(s, date, habit.id)); close(); } }, '지우기'),
        h('button', { class: 'btn primary', onclick: done }, '저장')),
    ];
  });
}

// Opened by tapping a habit's name: skip it for the day, or edit it.
function habitMenu(app, habit, date) {
  openSheet((close) => {
    const skipped = app.state.logs[date]?.[habit.id] === 'skip';
    const used = skipsUsed(app.state, habit.id, date);
    const exhausted = !skipped && used >= WEEKLY_SKIPS;
    const week = weekStartOf(date) === weekStartOf(app.today) ? '이번 주' : '그 주';
    const msg = h('p', { class: 'form-error', role: 'alert' });
    const toggle = () => {
      try {
        app.dispatch((st) => (skipped ? clearLog(st, date, habit.id) : setSkip(st, date, habit.id)));
        close();
      } catch (e) { msg.textContent = e.message; }
    };
    return [
      h('h1', {}, `${habit.emoji} ${habit.name}`),
      h('p', { class: 'muted' }, `${week} 건너뛰기 ${used}/${WEEKLY_SKIPS}번 사용. 건너뛴 날은 완료로 계산돼요.`),
      h('div', { class: 'menu-actions' },
        h('button', { class: 'btn primary', disabled: exhausted, onclick: toggle },
          skipped ? '건너뛰기 취소' : exhausted ? `${week} 건너뛰기를 다 썼어요` : date === app.today ? '오늘은 건너뛰기' : '이날은 건너뛰기'),
        h('button', { class: 'btn', onclick: () => { close(); openHabitForm(app, habit.id); } }, '습관 편집'),
        h('button', { class: 'btn', onclick: close }, '닫기')),
      msg,
    ];
  });
}

function recordCell(app, habit, date) {
  const value = app.state.logs[date]?.[habit.id];
  const done = isDone(habit, value);
  const skipped = value === 'skip';
  if (habit.type === 'check') {
    return h('button', {
      class: `cell check${done ? ' done' : ''}${skipped ? ' skip' : ''}`,
      'aria-pressed': String(done),
      'aria-label': skipped ? `${habit.name} 건너뜀, 눌러서 완료로 바꾸기` : `${habit.name} 체크`,
      // a skipped day was not actually done: tapping it records the real completion
      onclick: () => app.dispatch((s) => (skipped ? setLog(s, date, habit.id, true)
        : done ? clearLog(s, date, habit.id) : setLog(s, date, habit.id, true))),
    }, skipped ? '⏭' : done ? '✓' : '');
  }
  if (habit.type === 'count') {
    let timer = null; let longPressed = false;
    const start = () => {
      longPressed = false;
      timer = setTimeout(() => {
        longPressed = true;
        app.dispatch((s) => bumpCount(s, date, habit.id, -1));
      }, 500);
    };
    const stop = () => clearTimeout(timer);
    return h('button', {
      class: `cell wide${done ? ' done' : ''}${skipped ? ' skip' : ''}`,
      'aria-label': skipped ? `${habit.name} 건너뜀` : `${habit.name} 횟수`,
      onpointerdown: start, onpointerup: stop, onpointerleave: stop, onpointercancel: stop,
      oncontextmenu: (e) => e.preventDefault(),
      onclick: () => { if (!longPressed) app.dispatch((s) => bumpCount(s, date, habit.id, 1)); },
    }, skipped ? '⏭' : `${typeof value === 'number' ? value : 0}/${habit.target}`);
  }
  return h('button', {
    class: `cell wide${done ? ' done' : ''}${skipped ? ' skip' : ''}`,
    'aria-label': skipped ? `${habit.name} 건너뜀, 눌러서 값 입력` : `${habit.name} 값 입력`,
    onclick: () => numberSheet(app, habit, date, value),
  }, skipped ? '⏭' : done ? `${value}${habit.unit ?? ''}` : '+');
}

function groupCard(app, group, date) {
  const habits = app.state.habits
    .filter((x) => x.groupId === group.id && isScheduled(x, date))
    .sort((a, b) => a.order - b.order);
  if (!habits.length) return null;
  const doneCount = habits.filter((x) => isDone(x, app.state.logs[date]?.[x.id])).length;
  return h('section', { class: 'card group' },
    h('header', {}, h('strong', {}, group.name), h('span', { class: 'muted' }, `${doneCount}/${habits.length}`)),
    habits.map((habit) => h('div', {
      class: `habit${isDone(habit, app.state.logs[date]?.[habit.id]) ? ' done' : ''}`,
      style: `--tint:${colorOf(habit.color)}`,
    },
      h('span', { class: 'icon', 'aria-hidden': 'true' }, habit.emoji),
      h('div', { class: 'text' },
        h('button', { class: 'name', onclick: () => habitMenu(app, habit, date) }, habit.name),
        app.state.logs[date]?.[habit.id] === 'skip'
          ? h('span', { class: 'trigger' }, `건너뜀 · ${weekStartOf(date) === weekStartOf(app.today) ? '이번 주' : '그 주'} ${skipsUsed(app.state, habit.id, date)}/${WEEKLY_SKIPS}`)
          : habit.trigger ? h('span', { class: 'trigger' }, habit.trigger) : null),
      recordCell(app, habit, date))));
}

export function render(root, app) {
  const { state, selectedDate, today } = app;
  const n = streak(state, today);
  const stats = dayStats(state, selectedDate);
  const groups = [...state.groups].sort((a, b) => a.order - b.order);
  const cards = groups.map((g) => groupCard(app, g, selectedDate)).filter(Boolean);
  const active = state.habits.filter((x) => x.archivedAt === null);
  root.append(...[
    h('div', { class: 'topbar' },
      h('div', {},
        h('h1', {}, selectedDate === today ? '오늘' : label(selectedDate)),
        h('p', { class: 'sub' }, subtitle(stats)),
        stats.scheduled ? h('div', { class: 'progress', 'aria-hidden': 'true' },
          h('i', { style: `width:${Math.min(100, Math.round((stats.done / stats.scheduled) * 100))}%` })) : null),
      h('span', { class: 'streak' }, `🔥 ${n}일 연속`)),
    weekStrip(app),
    selectedDate !== today ? h('div', { class: 'banner' },
      `${label(selectedDate)}의 기록을 고치는 중이에요. `,
      h('button', { class: 'link', onclick: () => app.selectDate(today) }, '오늘로 돌아가기')) : null,
    ...(cards.length ? cards : [h('div', { class: 'card muted empty' },
      active.length ? '이 날은 해야 할 습관이 없어요.' : '아직 습관이 없어요. 아래 + 버튼으로 첫 습관을 추가해 보세요.')]),
    h('button', { class: 'fab', 'aria-label': '습관 추가', onclick: () => openHabitForm(app) }, '+'),
  ].filter(Boolean));
}
