import { h, strongOf } from './dom.js';
import { weekGrid, habitStats, streak, monthSummary } from '../logic.js';
import { weekStartOf, weekDates, addDays, monthStartOf, addMonths, calendarOffset } from '../dates.js';

const DOW = ['월', '화', '수', '목', '금', '토', '일'];
const md = (date) => { const [, m, d] = date.split('-').map(Number); return `${m}월 ${d}일`; };

// green at/above the user's threshold, amber for some progress, rose for none
const rateClass = (rate, threshold) => (rate === null ? '' : rate * 100 >= threshold ? 'hi' : rate > 0 ? 'mid' : 'lo');

function weekView(app) {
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
  const stat = (cls, label, value) => h('div', { class: `stat ${cls}` }, h('span', { class: 'muted' }, label), h('strong', {}, value));
  const go = (delta) => { app.statsWeek = addDays(start, delta * 7); app.refresh(); };

  return [
    h('div', { class: 'weeknav' },
      h('button', { class: 'btn', 'aria-label': '이전 주', onclick: () => go(-1) }, '◀'),
      h('strong', {}, start === thisWeek ? `이번 주 · ${md(start)} ~ ${md(dates[6])}` : `${md(start)} ~ ${md(dates[6])}`),
      h('button', { class: 'btn', 'aria-label': '다음 주', disabled: start >= thisWeek, onclick: () => go(1) }, '▶')),
    grid.length ? h('div', { class: 'stats-row' },
      stat('s1', '달성률', sum.s ? `${Math.round((sum.d / sum.s) * 100)}%` : '-'),
      stat('s2', '완료', `${sum.d}회`),
      stat('s3', '연속', `${streak(state, today)}일`)) : null,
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
                style: shown === 'done' ? `background:${strongOf(habit.color)}` : null,
              });
            }),
            h('span', { class: `srate ${rateClass(st.rate, state.settings.greenThreshold)}` }, st.rate === null ? '-' : `${Math.round(st.rate * 100)}%`, h('small', { class: 'muted' }, ` ${st.done}회`)));
        })),
  ].filter(Boolean);
}

const pct = (rate) => (rate === null ? '-' : `${Math.round(rate * 100)}%`);

function monthView(app) {
  const { state, today } = app;
  const thisMonth = monthStartOf(today);
  app.statsMonth ??= thisMonth;
  const month = app.statsMonth;
  const earliest = state.habits.reduce((m, hb) => (hb.createdAt < m ? hb.createdAt : m), today);
  const firstMonth = monthStartOf(earliest);
  const go = (delta) => { app.statsMonth = addMonths(month, delta); app.refresh(); };
  const sum = monthSummary(state, month, today);
  const [y, m] = month.split('-').map(Number);
  const stat = (cls, label, value) => h('div', { class: `stat ${cls}` }, h('span', { class: 'muted' }, label), h('strong', {}, value));

  return [
    h('div', { class: 'weeknav' },
      h('button', { class: 'btn', 'aria-label': '이전 달', disabled: month <= firstMonth, onclick: () => go(-1) }, '◀'),
      h('strong', {}, `${y}년 ${m}월`),
      h('button', { class: 'btn', 'aria-label': '다음 달', disabled: month >= thisMonth, onclick: () => go(1) }, '▶')),
    sum.totals.scheduled === 0
      ? h('div', { class: 'card muted empty' }, '이 달에는 기록할 습관이 없어요.')
      : [
        h('div', { class: 'stats-row' },
          stat('s1', '달성률', pct(sum.totals.rate)),
          stat('s2', '완료', `${sum.totals.done}회`),
          stat('s3', '초록불', `${sum.totals.greenDays}일`)),
        h('div', { class: 'card' },
          h('div', { class: 'mgrid head' }, DOW.map((d) => h('span', { class: 'muted' }, d))),
          h('div', { class: 'mgrid' },
            Array.from({ length: calendarOffset(month) }, () => h('span', {})),
            sum.days.map((d) => h('span', {
              class: `mday ${d.color ?? 'none'}${d.date > today ? ' future' : ''}${d.date === today ? ' today' : ''}`,
              role: 'img',
              'aria-label': `${md(d.date)} ${d.color === 'green' ? '초록불' : d.color === 'yellow' ? '일부 완료' : d.color === 'gray' ? '미완료' : d.date > today ? '아직 안 온 날' : '해당 없음'}`,
            }, String(Number(d.date.slice(8)))))),
          h('div', { class: 'mlegend muted' },
            h('span', {}, h('i', { class: 'lg green' }), `기준 ${state.settings.greenThreshold}% 이상`),
            h('span', {}, h('i', { class: 'lg yellow' }), '일부'),
            h('span', {}, h('i', { class: 'lg gray' }), '못함'))),
        h('div', { class: 'card' },
          h('h2', {}, '습관별'),
          sum.habits.map(({ habit, scheduled, done, rate }) => h('div', { class: 'mrow' },
            h('span', { class: 'sname' }, `${habit.emoji} ${habit.name}`),
            h('span', { class: 'mbar', role: 'img', 'aria-label': `${pct(rate)}` },
              h('i', { style: `width:${Math.round((rate ?? 0) * 100)}%;background:${strongOf(habit.color)}` })),
            h('span', { class: `srate ${rateClass(rate, state.settings.greenThreshold)}` }, pct(rate), h('small', { class: 'muted' }, ` ${done}/${scheduled}`))))),
      ],
  ].flat().filter(Boolean);
}

export function render(root, app) {
  app.statsMode ??= 'week';
  const seg = (mode, label) => h('button', {
    class: 'seg', 'aria-pressed': String(app.statsMode === mode),
    onclick: () => { app.statsMode = mode; app.refresh(); },
  }, label);
  root.append(
    h('h1', {}, '통계'),
    h('div', { class: 'segs', role: 'group', 'aria-label': '기간' }, seg('week', '주간'), seg('month', '월간')),
    ...(app.statsMode === 'month' ? monthView(app) : weekView(app)));
}
