// 얼굴이 있는 통통한 별 그림 (SVG)
const NS = 'http://www.w3.org/2000/svg';
const POINTS = '0,-17 5,-6 17,-5 8,3 10,15 0,9 -10,15 -8,3 -17,-5 -5,-6';

const STYLES = {
  filled: { fill: '#FFC93C', stroke: '#FFC93C', face: true, cheek: '#FF9BB0', ink: '#5A3E00' },
  bonus: { fill: '#FF9F68', stroke: '#FF9F68', face: true, cheek: '#FFE27A', ink: '#5A2400' },
  empty: { fill: '#FFFFFF', stroke: '#E3E9F7', face: false },
};

function el(tag, attrs) {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  return e;
}

// kind: 'filled' | 'bonus' | 'empty' / size: null이면 CSS 크기를 따름
export function starSvg(kind = 'filled', { size = 40, sparkle = false } = {}) {
  const s = STYLES[kind] || STYLES.filled;
  const attrs = { viewBox: '-22 -22 44 44', 'aria-hidden': 'true', class: `star star-${kind}` };
  if (size) { attrs.width = size; attrs.height = size; } // size가 없으면 CSS로 크기를 정함
  const svg = el('svg', attrs);
  svg.append(el('polygon', { points: POINTS, fill: s.fill, stroke: s.stroke, 'stroke-width': 6, 'stroke-linejoin': 'round' }));
  if (s.face) {
    svg.append(
      el('circle', { cx: -4.5, cy: -1, r: 1.8, fill: s.ink }),
      el('circle', { cx: 4.5, cy: -1, r: 1.8, fill: s.ink }),
      el('circle', { cx: -3.9, cy: -1.6, r: 0.6, fill: '#fff' }),
      el('circle', { cx: 5.1, cy: -1.6, r: 0.6, fill: '#fff' }),
      el('path', { d: 'M-4 4 Q0 8.5 4 4', stroke: s.ink, 'stroke-width': 1.5, fill: 'none', 'stroke-linecap': 'round' }),
      el('circle', { cx: -8.5, cy: 3.5, r: 2.2, fill: s.cheek, opacity: 0.75 }),
      el('circle', { cx: 8.5, cy: 3.5, r: 2.2, fill: s.cheek, opacity: 0.75 }),
    );
  }
  if (sparkle) {
    const spark = (x, y, r) => el('path', { d: `M${x} ${y - r} L${x + r * 0.3} ${y - r * 0.3} L${x + r} ${y} L${x + r * 0.3} ${y + r * 0.3} L${x} ${y + r} L${x - r * 0.3} ${y + r * 0.3} L${x - r} ${y} L${x - r * 0.3} ${y - r * 0.3} Z`, fill: '#FFFFFF' });
    svg.append(spark(15, -15, 4), spark(-16, -12, 2.6));
  }
  return svg;
}
