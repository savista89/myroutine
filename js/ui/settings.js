import { h, openConfirm, download } from './dom.js';
import { dayStats, dayColor } from '../logic.js';
import { STORAGE_KEY, setThreshold, addGroup, renameGroup, moveGroup, deleteGroup } from '../store.js';
import { exportJson, exportFileName, parseImport } from '../backup.js';
import { buildIcs, icsFileName } from '../ics.js';

const newId = () => (globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`);

function backupAge(lastBackupAt) {
  if (!lastBackupAt) return '아직 없음';
  const days = Math.floor((Date.now() - Date.parse(lastBackupAt)) / 86400000);
  return days <= 0 ? '오늘' : `${days}일 전`;
}

function thresholdSection(app) {
  const { state } = app;
  const t = state.settings.greenThreshold;
  const stats = dayStats(state, app.today);
  const color = dayColor(stats, t);
  const preview = stats.scheduled === 0 ? '오늘은 해야 할 습관이 없어요.'
    : `오늘은 ${stats.scheduled}개 중 ${stats.done}개 완료 → ${{ green: '초록불', yellow: '노랑', gray: '회색' }[color]}`;
  const value = h('strong', {}, `${t}%`);
  const err = h('div', { class: 'form-error', role: 'alert' });
  return h('section', { class: 'card' },
    h('h2', {}, '초록불 기준'),
    h('p', { class: 'muted' }, '하루에 해야 할 습관 중 이 비율 이상 해내면 초록불이에요.'),
    h('div', { class: 'slider' },
      h('input', {
        type: 'range', min: '10', max: '100', step: '10', value: String(t), 'aria-label': '초록불 기준',
        oninput: (e) => { value.textContent = `${e.target.value}%`; },
        onchange: (e) => {
          try { app.dispatch((s) => setThreshold(s, Number(e.target.value))); } catch (x) { err.textContent = x.message; }
        },
      }), value),
    h('p', { class: 'muted' }, preview), err);
}

function groupsSection(app) {
  const err = h('div', { class: 'form-error', role: 'alert' });
  const attempt = (fn) => { try { err.textContent = ''; app.dispatch(fn); } catch (x) { err.textContent = x.message; } };
  const groups = [...app.state.groups].sort((a, b) => a.order - b.order);
  const addInput = h('input', { class: 'field', placeholder: '새 그룹 이름', maxlength: '12' });
  return h('section', { class: 'card' },
    h('h2', {}, '시간대 그룹'),
    groups.map((g, i) => h('div', { class: 'grow' },
      h('input', {
        class: 'field', value: g.name, maxlength: '12', 'aria-label': `${g.name} 이름`,
        onchange: (e) => attempt((s) => renameGroup(s, g.id, e.target.value)),
      }),
      h('button', { class: 'btn', 'aria-label': '위로', disabled: i === 0, onclick: () => attempt((s) => moveGroup(s, g.id, -1)) }, '▲'),
      h('button', { class: 'btn', 'aria-label': '아래로', disabled: i === groups.length - 1, onclick: () => attempt((s) => moveGroup(s, g.id, 1)) }, '▼'),
      h('button', { class: 'btn danger', 'aria-label': `${g.name} 삭제`, onclick: () => attempt((s) => deleteGroup(s, g.id)) }, '삭제'))),
    h('div', { class: 'grow' }, addInput,
      h('button', { class: 'btn primary', onclick: () => attempt((s) => addGroup(s, addInput.value, newId())) }, '추가')),
    err);
}

function backupSection(app) {
  const msg = h('div', { class: 'form-error', role: 'alert' });
  const file = h('input', { type: 'file', accept: 'application/json,.json', hidden: true });
  file.addEventListener('change', async () => {
    const f = file.files?.[0];
    file.value = '';
    if (!f) return;
    msg.textContent = '';
    let parsed;
    try { parsed = parseImport(await f.text()); } catch (x) { msg.textContent = x.message; return; }
    if (!(await openConfirm('현재 데이터를 모두 덮어써요. 덮어쓰기 전에 지금 데이터를 파일로 먼저 저장해 둘게요.', '덮어쓰기'))) return;
    const before = JSON.stringify(app.state, null, 2);
    try { app.storage.setItem(`${STORAGE_KEY}:before-import`, before); } catch {
      msg.textContent = '현재 데이터를 따로 보관하지 못해서 불러오기를 멈췄어요.';
      return;
    }
    download(`myroutine-before-import-${app.today}.json`, before);
    app.dispatch(() => parsed);
  });
  return h('section', { class: 'card' },
    h('h2', {}, '백업'),
    h('p', { class: 'muted' }, `마지막 백업: ${backupAge(app.state.settings.lastBackupAt)}`),
    h('div', { class: 'row-actions' },
      h('button', { class: 'btn', onclick: () => file.click() }, '불러오기'),
      h('button', {
        class: 'btn primary',
        onclick: async () => {
          const out = exportJson(app.state, new Date().toISOString());
          const name = exportFileName(app.today);
          const file = new File([out.text], name, { type: 'application/json' });
          try {
            if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file] });
            else download(name, out.text);
          } catch (x) {
            if (x?.name !== 'AbortError') msg.textContent = '내보내기에 실패했어요. 다시 시도해 주세요.';
            return; // cancelled or failed: don't pretend a backup exists
          }
          app.dispatch(() => out.state);
        },
      }, '내보내기')),
    file, msg);
}

function calendarSection(app) {
  const msg = h('p', { class: 'muted', role: 'status' });
  const { count } = buildIcs(app.state, new Date());
  return h('section', { class: 'card' },
    h('h2', {}, '캘린더 알람'),
    h('p', { class: 'muted' }, count
      ? `알림 시간을 정한 습관 ${count}개를 캘린더에 반복 일정과 알람으로 보내요.`
      : '습관을 눌러 "알림 시간"을 정하면 여기서 캘린더로 보낼 수 있어요.'),
    h('button', {
      class: 'btn primary', disabled: count === 0,
      onclick: async () => {
        const out = buildIcs(app.state, new Date());
        const name = icsFileName(app.today);
        const file = new File([out.text], name, { type: 'text/calendar' });
        msg.textContent = '';
        try {
          if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file] });
          else download(name, out.text, 'text/calendar');
        } catch (x) {
          if (x?.name !== 'AbortError') msg.textContent = '내보내기에 실패했어요. 다시 시도해 주세요.';
        }
      },
    }, '캘린더로 내보내기'),
    h('p', { class: 'muted small' }, '열린 화면에서 "모두 추가"를 누르세요. 습관을 고친 뒤 다시 보내면 같은 일정이 갱신돼요. 지운 습관의 일정은 캘린더에서 직접 지워야 해요.'),
    msg);
}

export function render(root, app) {
  root.append(h('h1', {}, '설정'), thresholdSection(app), h('div', { class: 'gap' }), groupsSection(app),
    h('div', { class: 'gap' }), calendarSection(app), h('div', { class: 'gap' }), backupSection(app));
}
