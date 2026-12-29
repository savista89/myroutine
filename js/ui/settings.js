import { h, openConfirm } from './dom.js';
import { dayStats, dayColor } from '../logic.js';
import { setThreshold, addGroup, renameGroup, moveGroup, deleteGroup } from '../store.js';
import { exportJson, exportFileName, parseImport } from '../backup.js';

const newId = () => (globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`);

function download(name, text) {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const a = h('a', { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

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
    download(`myroutine-before-import-${app.today}.json`, JSON.stringify(app.state, null, 2));
    app.dispatch(() => parsed);
  });
  return h('section', { class: 'card' },
    h('h2', {}, '백업'),
    h('p', { class: 'muted' }, `마지막 백업: ${backupAge(app.state.settings.lastBackupAt)}`),
    h('div', { class: 'row-actions' },
      h('button', { class: 'btn', onclick: () => file.click() }, '불러오기'),
      h('button', {
        class: 'btn primary',
        onclick: () => {
          const out = exportJson(app.state, new Date().toISOString());
          download(exportFileName(app.today), out.text);
          app.dispatch(() => out.state);
        },
      }, '내보내기')),
    file, msg);
}

export function render(root, app) {
  root.append(h('h1', {}, '설정'), thresholdSection(app), h('div', { class: 'gap' }), groupsSection(app),
    h('div', { class: 'gap' }), backupSection(app));
}
