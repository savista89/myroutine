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
// Stronger shade of the same habit color, for marks that must stand out on white (stats grid).
export const strongOf = (c) => (/^c\d$/.test(c) ? `var(--${c}s)` : (c || 'var(--c1s)'));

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

export function download(name, text, type = 'application/json') {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = h('a', { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

// Short confetti when a day turns green. Skipped for reduced-motion users.
export function burst() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const colors = ['#8fd4a4', '#f4d77a', '#cfe5ff', '#ffd9d9', '#e6dcff', '#262626'];
  const box = h('div', { class: 'burst', 'aria-hidden': 'true' }, Array.from({ length: 20 }, (_, i) => h('i', {
    style: `--x:${Math.round((Math.random() * 2 - 1) * 160)}px;--y:${-Math.round(70 + Math.random() * 150)}px;`
      + `--r:${Math.round(Math.random() * 540 - 270)}deg;--d:${(Math.random() * 0.2).toFixed(2)}s;background:${colors[i % colors.length]}`,
  })));
  document.body.append(box);
  setTimeout(() => box.remove(), 1500);
}
