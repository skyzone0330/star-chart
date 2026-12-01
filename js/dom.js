// 작은 DOM 도우미: 글자는 항상 textContent로 넣음
export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'style') el.style.cssText = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (typeof v !== 'string' && k in el) el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat()) {
    if (c == null || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}

export const delay = ms => new Promise(r => setTimeout(r, ms));

// 사진 크게 보기 (화면 아무 곳이나 누르면 닫힘)
export function showPhoto(url, caption = '') {
  if (!url) return;
  const view = h('div', { class: 'overlay photo-view', role: 'dialog', 'aria-label': caption || '사진 크게 보기', onclick: () => view.remove() },
    h('img', { src: url, alt: caption || '선물 사진' }),
    caption ? h('p', { class: 'photo-caption' }, caption) : null,
    h('p', { class: 'photo-close' }, '화면을 누르면 닫혀요'));
  document.body.append(view);
}
