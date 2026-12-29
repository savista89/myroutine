import { h, openSheet, colorOf } from './dom.js';
import { dayStats, dayColor, streak, isScheduled, isDone } from '../logic.js';
import { weekStartOf, weekDates, dayOfWeek, addDays } from '../dates.js';
import { setLog, bumpCount, clearLog } from '../store.js';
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

function recordCell(app, habit, date) {
  const value = app.state.logs[date]?.[habit.id];
  const done = isDone(habit, value);
  if (habit.type === 'check') {
    return h('button', {
      class: `cell check${done ? ' done' : ''}`,
      'aria-pressed': String(done),
      'aria-label': `${habit.name} 체크`,
      onclick: () => app.dispatch((s) => (done ? clearLog(s, date, habit.id) : setLog(s, date, habit.id, true))),
    }, done ? '✓' : '');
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
      class: `cell wide${done ? ' done' : ''}`,
      'aria-label': `${habit.name} 횟수`,
      onpointerdown: start, onpointerup: stop, onpointerleave: stop, onpointercancel: stop,
      oncontextmenu: (e) => e.preventDefault(),
      onclick: () => { if (!longPressed) app.dispatch((s) => bumpCount(s, date, habit.id, 1)); },
    }, `${typeof value === 'number' ? value : 0}/${habit.target}`);
  }
  return h('button', {
    class: `cell wide${done ? ' done' : ''}`,
    'aria-label': `${habit.name} 값 입력`,
    onclick: () => numberSheet(app, habit, date, value),
  }, done ? `${value}${habit.unit ?? ''}` : '+');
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
        h('button', { class: 'name', onclick: () => openHabitForm(app, habit.id) }, habit.name),
        habit.trigger ? h('span', { class: 'trigger' }, habit.trigger) : null),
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
