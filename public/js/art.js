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

// Marca: un anillo de avance que se cierra con un visto bueno
let logos = 0;
export const logo = () => {
  const id = `logo-g${++logos}`;
  const stop = (offset, color) => svg('stop', { offset, 'stop-color': color });
  return svg('svg', { viewBox: '0 0 64 64', class: 'logo', 'aria-hidden': 'true' },
    svg('defs', {}, svg('linearGradient', { id, x1: 0, y1: 0, x2: 1, y2: 1 }, stop(0, '#6c47ff'), stop(0.55, '#b14bf4'), stop(1, '#ff6f91'))),
    svg('rect', { width: 64, height: 64, rx: 19, fill: `url(#${id})` }),
    svg('path', { d: 'M47.6 30.5A16 16 0 1 1 37.5 17.1', class: 'mark ring-mark', pathLength: 100 }),
    svg('path', { d: 'M24 32l7.5 7.5L48 21', class: 'mark check-mark', pathLength: 100 }),
    svg('circle', { cx: 48.5, cy: 13, r: 3.6, class: 'spark-mark' }));
};

// Iconos de línea (24x24)
const ICONS = {
  hoy: ['M12 4V2M12 22v-2M4 12H2M22 12h-2M6 6 4.6 4.6M19.4 19.4 18 18M6 18l-1.4 1.4M19.4 4.6 18 6', 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z'],
  calendario: ['M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z', 'M3 10h18M8 3v4M16 3v4'],
  tareas: ['M9 11l3 3 9-9', 'M20 12v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h11'],
  proyectos: ['M3 7a2 2 0 0 1 2-2h4l2 2.5h8a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z'],
  metas: ['M12 3a9 9 0 1 0 9 9', 'M12 8a4 4 0 1 0 4 4', 'M12 12l8-8M17 4h3v3'],
  habitos: ['M12 21v-8', 'M12 13c-6 0-8-4-7-8 5 0 7 3 7 8zM12 15c5 0 8-3 7-8-5 0-7 3-7 8z'],
  pomodoro: ['M12 7a7 7 0 1 0 0 14 7 7 0 0 0 0-14z', 'M12 14V10M9 3h6M18 7l1.5-1.5'],
  revision: ['M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14z', 'M20 20l-4-4M8.5 11l2 2 3.5-3.5'],
  finanzas: ['M4 19V9M10 19V5M16 19v-7M22 19H2'],
  notas: ['M6 3h9l4 4v13a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z', 'M9 11h7M9 15h5'],
  tema: ['M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5z'],
  ajustes: ['M4 7h10M18 7h2M4 17h2M10 17h10', 'M16 5a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM8 15a2 2 0 1 0 0 4 2 2 0 0 0 0-4z'],
  salir: ['M10 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h4', 'M15 8l4 4-4 4M19 12H9'],
  mas: ['M5 12h.01M12 12h.01M19 12h.01'],
  crear: ['M12 5v14M5 12h14'],
  racha: ['M12 3c1 4 6 5 6 11a6 6 0 0 1-12 0c0-3 2-4 2-6 2 1 3 2 3 4 1-2 2-5 1-9z'],
};
export const icon = (name) => svg('svg', { viewBox: '0 0 24 24', class: 'i', 'aria-hidden': 'true' }, ...ICONS[name].map((d) => svg('path', { d })));
