import { h, colorOf } from './dom.js';
import { weekGrid, habitStats, streak } from '../logic.js';
import { weekStartOf, weekDates, addDays } from '../dates.js';

const DOW = ['월', '화', '수', '목', '금', '토', '일'];
const md = (date) => { const [, m, d] = date.split('-').map(Number); return `${m}월 ${d}일`; };

export function render(root, app) {
  const { state, today } = app;
  const thisWeek = weekStartOf(today);
  app.statsWeek ??= thisWeek;
  const start = app.statsWeek;
  const dates = weekDates(start);
  const pastDates = dates.filter((d) => d <= today);
  const grid = weekGrid(state, start);
  const sum = grid.reduce((a, { habit }) => {
    const st = habitStats(state, habit, pastDates);
    return { s: a.s + st.scheduled, d: a.d + st.done };
  }, { s: 0, d: 0 });
  const stat = (label, value) => h('div', { class: 'stat' }, h('span', { class: 'muted' }, label), h('strong', {}, value));
  const go = (delta) => { app.statsWeek = addDays(start, delta * 7); app.refresh(); };

  root.append(...[
    h('h1', {}, '통계'),
    h('div', { class: 'weeknav' },
      h('button', { class: 'btn', 'aria-label': '이전 주', onclick: () => go(-1) }, '◀'),
      h('strong', {}, start === thisWeek ? `이번 주 · ${md(start)} ~ ${md(dates[6])}` : `${md(start)} ~ ${md(dates[6])}`),
      h('button', { class: 'btn', 'aria-label': '다음 주', disabled: start >= thisWeek, onclick: () => go(1) }, '▶')),
    grid.length ? h('div', { class: 'stats-row' },
      stat('달성률', sum.s ? `${Math.round((sum.d / sum.s) * 100)}%` : '-'),
      stat('완료', `${sum.d}회`),
      stat('연속', `${streak(state, today)}일`)) : null,
    grid.length === 0
      ? h('div', { class: 'card muted empty' }, '이 주에는 기록할 습관이 없어요.')
      : h('div', { class: 'card' },
        h('div', { class: 'sgrid head' }, h('span', {}), DOW.map((d) => h('span', { class: 'muted' }, d)), h('span', { class: 'muted' }, '달성')),
        grid.map(({ habit, cells }) => {
          const st = habitStats(state, habit, pastDates);
          return h('div', { class: 'sgrid' },
            h('span', { class: 'sname' }, `${habit.emoji} ${habit.name}`),
            cells.map((c) => {
              const shown = c.date > today ? 'off' : c.state;
              return h('span', {
                class: `scell ${shown}`, role: 'img',
                'aria-label': `${md(c.date)} ${shown === 'done' ? '완료' : shown === 'miss' ? '미완료' : '해당 없음'}`,
                style: shown === 'done' ? `background:${colorOf(habit.color)}` : null,
              });
            }),
            h('span', { class: 'srate' }, st.rate === null ? '-' : `${Math.round(st.rate * 100)}%`, h('small', { class: 'muted' }, ` ${st.done}회`)));
        })),
  ].filter(Boolean));
}
