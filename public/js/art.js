import { svg } from './dom.js';

// Dibujitos propios en SVG
const base = (...kids) => svg('svg', { viewBox: '0 0 120 100', class: 'art', 'aria-hidden': 'true' }, ...kids);
const p = (d, cls = 'ln') => svg('path', { d, class: cls });
const c = (cx, cy, r, cls = 'ln') => svg('circle', { cx, cy, r, class: cls });
const r = (x, y, width, height, rx, cls = 'ln') => svg('rect', { x, y, width, height, rx, class: cls });
const spark = (x, y) => p(`M${x} ${y - 6}v12M${x - 6} ${y}h12`, 'spark');

export const art = {
  relax: () => base(c(60, 52, 30, 'fill'), c(60, 52, 30), p('M49 47q4-4 8 0M63 47q4-4 8 0M48 61q12 11 24 0'), spark(18, 24), spark(102, 34), spark(94, 82)),
  notes: () => base(r(30, 16, 56, 70, 8, 'fill'), r(30, 16, 56, 70, 8), p('M42 34h32M42 46h32M42 58h20'), p('M80 70l18-18 8 8-18 18-10 2z', 'fill2'), spark(18, 30)),
  plant: () => base(p('M60 66V34'), p('M60 46c-20 2-24-14-22-20 14 0 24 6 22 20z', 'fill2'), p('M60 38c16 2 24-10 22-20-14 0-24 8-22 20z', 'fill'), p('M38 66h44l-6 24H44z'), spark(20, 40), spark(100, 56)),
  target: () => base(c(56, 54, 34, 'fill'), c(56, 54, 34), c(56, 54, 21), c(56, 54, 8, 'fill2'), p('M56 54l40-38M96 16v14M96 16h-14'), spark(20, 18)),
  folder: () => base(p('M22 28h28l8 10h40v44H22z', 'fill'), p('M22 28h28l8 10h40v44H22z'), p('M42 62l10 9 20-20'), spark(104, 22)),
  coins: () => base(c(48, 56, 24, 'fill'), c(48, 56, 24), c(72, 48, 24, 'fill2'), p('M72 36v24M78 40q-12-4-12 4t12 6q0 9-13 5'), spark(24, 20), spark(102, 78)),
};

export const logo = () => svg('svg', { viewBox: '0 0 64 64', class: 'logo' },
  svg('rect', { width: 64, height: 64, rx: 16 }), svg('path', { d: 'M17 33l10 10 21-23' }));
