export function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (v === true) el.setAttribute(k, '');
    else el.setAttribute(k, v);
  }
  el.append(...kids.flat().filter((c) => c != null && c !== false));
  return el;
}

// Habit colors are stored as 'c1'..'c8' (CSS variables) or a raw CSS color.
export const PALETTE = ['c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'c7', 'c8'];
export const colorOf = (c) => (/^c\d$/.test(c) ? `var(--${c})` : (c || 'var(--c1)'));

export function openSheet(build) {
  const root = document.getElementById('sheet-root');
  const close = () => { root.replaceChildren(); document.removeEventListener('keydown', onKey); };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  const panel = h('div', { class: 'sheet', role: 'dialog', 'aria-modal': 'true' }, build(close));
  root.replaceChildren(h('div', { class: 'backdrop', onclick: close }), panel);
  document.addEventListener('keydown', onKey);
  return close;
}

export function openConfirm(message, confirmLabel) {
  return new Promise((resolve) => {
    openSheet((close) => [
      h('p', {}, message),
      h('div', { class: 'row-actions' },
        h('button', { class: 'btn', onclick: () => { close(); resolve(false); } }, '취소'),
        h('button', { class: 'btn primary', onclick: () => { close(); resolve(true); } }, confirmLabel)),
    ]);
  });
}

export function download(name, text) {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const a = h('a', { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
