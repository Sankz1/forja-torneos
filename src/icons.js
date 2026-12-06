// Iconos dibujados a mano: trazo de 2 px, esquinas redondeadas, caja de 24.
const wrap = (body, label) =>
  `<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" ${label ? `role="img" aria-label="${label}"` : 'aria-hidden="true"'}>${body}</svg>`;

export const icon = {
  ronda: () => wrap('<rect x="3" y="3" width="8" height="8" rx="1.5"/><rect x="13" y="3" width="8" height="8" rx="1.5"/><rect x="3" y="13" width="8" height="8" rx="1.5"/><rect x="13" y="13" width="8" height="8" rx="1.5"/>'),
  tabla: () => wrap('<path d="M4 6h16M4 12h16M4 18h16"/><path d="M8 4v16"/>'),
  jugadores: () => wrap('<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.6 3.4-5.5 6.5-5.5s5.7 1.9 6.5 5.5"/><path d="M16 4.6a3.4 3.4 0 0 1 0 6.8M18.5 14.8c1.6.8 2.6 2.5 3 5.2"/>'),
  historial: () => wrap('<path d="M3.5 12a8.5 8.5 0 1 0 2.5-6"/><path d="M3 4v4h4"/><path d="M12 7.5V12l3 2"/>'),
  lock: (label) => wrap('<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/>', label),
  up: (label) => `<svg class="ico mv up" viewBox="0 0 12 12" ${label ? `role="img" aria-label="${label}"` : 'aria-hidden="true"'}><path d="M6 2 11 9H1z" fill="currentColor"/></svg>`,
  down: (label) => `<svg class="ico mv down" viewBox="0 0 12 12" ${label ? `role="img" aria-label="${label}"` : 'aria-hidden="true"'}><path d="M6 10 1 3h10z" fill="currentColor"/></svg>`,
  same: (label) => `<svg class="ico mv same" viewBox="0 0 12 12" ${label ? `role="img" aria-label="${label}"` : 'aria-hidden="true"'}><path d="M3 6h6" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`,
  plus: () => wrap('<path d="M12 5v14M5 12h14"/>'),
  minus: () => wrap('<path d="M5 12h14"/>'),
  trophy: () => wrap('<path d="M8 4h8v5a4 4 0 0 1-8 0z"/><path d="M8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4"/><path d="M12 13v4M8.5 20h7M10 17h4v3h-4z"/>'),
  share: () => wrap('<path d="M12 3v12"/><path d="m7 8 5-5 5 5"/><path d="M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/>'),
  download: () => wrap('<path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M5 21h14"/>'),
  scale: () => wrap('<path d="M12 4v16M7 20h10"/><path d="M5 8h14"/><path d="m5 8-3 6a3 3 0 0 0 6 0zM19 8l-3 6a3 3 0 0 0 6 0z"/>'),
  undo: () => wrap('<path d="M9 14 4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>'),
  close: () => wrap('<path d="M6 6l12 12M18 6 6 18"/>'),
  exit: () => wrap('<path d="M10 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h4"/><path d="m15 8 4 4-4 4"/><path d="M19 12H9"/>'),
  edit: () => wrap('<path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>'),
  trash: () => wrap('<path d="M4 7h16"/><path d="M10 11v6M14 11v6"/><path d="M6 7l1 13h10l1-13"/><path d="M9 7V4h6v3"/>'),
  check: () => wrap('<path d="m5 12.5 4.5 4.5L19 7"/>'),
};
