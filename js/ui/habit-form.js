import { h, openSheet, openConfirm, PALETTE, colorOf } from './dom.js';
import { addHabit, updateHabit, archiveHabit } from '../store.js';

const EMOJI = ['🥛', '💧', '🏃', '🧘', '💪', '📚', '✍️', '🍎', '🥗', '💊', '😴', '🪥', '🚿', '🧹', '☕', '🎧',
  '🌞', '🚶', '🧴', '📝', '💻', '🛏️', '🐶', '🌱', '⚖️', '✅', '🎯', '💰', '🎹', '🙂'];
const DAY_CHIPS = [['월', 1], ['화', 2], ['수', 3], ['목', 4], ['금', 5], ['토', 6], ['일', 0]];
const TYPE_CHIPS = [['check', '체크'], ['count', '횟수'], ['number', '숫자']];

const newId = () => (globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`);

export function openHabitForm(app, habitId) {
  const existing = habitId ? app.state.habits.find((x) => x.id === habitId) : null;
  const groups = [...app.state.groups].sort((a, b) => a.order - b.order);
  const f = existing ? structuredClone(existing) : {
    name: '', emoji: '🙂', color: PALETTE[0], groupId: groups[0].id, trigger: '', time: '',
    type: 'check', target: 8, unit: '', days: [0, 1, 2, 3, 4, 5, 6],
  };
  const original = existing ? { type: existing.type, target: existing.target } : null;

  openSheet((close) => {
    const box = h('div', {});
    const errorEl = h('div', { class: 'form-error', role: 'alert' });

    const chip = (label, pressed, onclick) => h('button', { type: 'button', class: 'chip', 'aria-pressed': String(pressed), onclick }, label);

    function draw() {
      const warn = original && (f.type !== original.type || (f.type === 'count' && f.target !== original.target));
      // replaceChildren turns a null argument into the text "null", so drop the empty slots first.
      box.replaceChildren(...[
        h('h1', {}, existing ? '습관 편집' : '습관 추가'),
        h('label', { class: 'lbl' }, '이름',
          h('input', { class: 'field', value: f.name, maxlength: '40', oninput: (e) => { f.name = e.target.value; } })),
        h('div', { class: 'fieldset' }, h('span', { class: 'lbl' }, '이모지'),
          h('div', { class: 'chips' },
            EMOJI.map((em) => chip(em, f.emoji === em, () => { f.emoji = em; draw(); })))),
        h('label', { class: 'lbl' }, '직접 입력',
          h('input', { class: 'field', value: f.emoji, maxlength: '4', oninput: (e) => { f.emoji = e.target.value; } })),
        h('div', { class: 'fieldset' }, h('span', { class: 'lbl' }, '색'),
          h('div', { class: 'chips' }, PALETTE.map((c) => h('button', {
            type: 'button', class: 'swatch', 'aria-label': c, style: `background:${colorOf(c)}`,
            'aria-pressed': String(f.color === c), onclick: () => { f.color = c; draw(); },
          })))),
        h('label', { class: 'lbl' }, '시간대 그룹',
          h('select', { class: 'field', onchange: (e) => { f.groupId = e.target.value; } },
            groups.map((g) => h('option', { value: g.id, selected: g.id === f.groupId }, g.name)))),
        h('label', { class: 'lbl' }, '트리거 (선택, 예: 일어나자마자)',
          h('input', { class: 'field', value: f.trigger, maxlength: '20', oninput: (e) => { f.trigger = e.target.value; } })),
        h('div', { class: 'fieldset' }, h('span', { class: 'lbl' }, '알림 시간 (선택, 캘린더 알람용)'),
          h('div', { class: 'timerow' },
            h('input', { class: 'field', type: 'time', value: f.time ?? '', 'aria-label': '알림 시간',
              oninput: (e) => { f.time = e.target.value; } }),
            h('button', { type: 'button', class: 'btn', onclick: () => { f.time = ''; draw(); } }, '지우기'))),
        h('div', { class: 'fieldset' }, h('span', { class: 'lbl' }, '기록 방식'),
          h('div', { class: 'chips' }, TYPE_CHIPS.map(([t, l]) => chip(l, f.type === t, () => { f.type = t; draw(); })))),
        f.type === 'count' ? h('label', { class: 'lbl' }, '목표 횟수',
          h('input', { class: 'field', type: 'number', min: '1', step: '1', value: String(f.target ?? ''),
            oninput: (e) => { f.target = e.target.value === '' ? null : Number(e.target.value); } })) : null,
        f.type === 'number' ? h('label', { class: 'lbl' }, '단위 (선택, 예: kg)',
          h('input', { class: 'field', value: f.unit, maxlength: '8', oninput: (e) => { f.unit = e.target.value; } })) : null,
        h('div', { class: 'fieldset' }, h('span', { class: 'lbl' }, '반복 요일'),
          h('div', { class: 'chips' }, DAY_CHIPS.map(([l, d]) => chip(l, f.days.includes(d), () => {
            f.days = f.days.includes(d) ? f.days.filter((x) => x !== d) : [...f.days, d];
            draw();
          })))),
        warn ? h('div', { class: 'banner' }, '기록 방식이나 목표를 바꾸면 지난 기록의 달성 여부도 바뀝니다.') : null,
        errorEl,
        h('div', { class: 'row-actions' },
          existing ? h('button', { type: 'button', class: 'btn danger', onclick: archive }, '보관') : null,
          h('button', { type: 'button', class: 'btn', onclick: close }, '취소'),
          h('button', { type: 'button', class: 'btn primary', onclick: submit }, '저장')),
      ].filter(Boolean));
    }

    async function archive() {
      if (!(await openConfirm('보관하면 오늘 화면에서 사라지고 다시 꺼낼 수 없어요. 지난 기록과 통계는 그대로 남아요.', '보관'))) return;
      app.dispatch((s) => archiveHabit(s, existing.id, app.today));
      close();
    }

    function submit() {
      const fields = {
        name: f.name, emoji: f.emoji, color: f.color, groupId: f.groupId, trigger: f.trigger.trim(), time: f.time ?? '',
        type: f.type, target: f.type === 'count' ? f.target : null, unit: f.type === 'number' ? f.unit.trim() : '',
        days: [...f.days].sort(),
      };
      try {
        app.dispatch((s) => (existing
          ? updateHabit(s, existing.id, fields, new Date().toISOString())
          : addHabit(s, fields, app.today, newId())));
        close();
      } catch (e) {
        errorEl.textContent = e.message;
      }
    }

    draw();
    return box;
  });
}
