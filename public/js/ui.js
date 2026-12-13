/* THE EXPERIMENT — shared UI helpers, icons, formatting, modal and toast. */

const ICONS = {
  home: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/>',
  users: '<circle cx="9" cy="8" r="3.2"/><path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6"/><circle cx="17" cy="8.5" r="2.6"/><path d="M15.5 14.2c3.4-.4 6 2 6 5.8"/>',
  chat: '<path d="M4 5h16v11H9l-5 4z"/>',
  feed: '<path d="M4 4h16v16H4z"/><path d="M8 9h8M8 13h8M8 17h5"/>',
  network: '<circle cx="6" cy="7" r="2.4"/><circle cx="18" cy="6" r="2.4"/><circle cx="12" cy="18" r="2.4"/><path d="M8 8.6 10.5 16M16.4 7.7 13.4 16M8.4 6.6l7.2-.4"/>',
  control: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9 7 7M17 17l2.1 2.1M19.1 4.9 17 7M7 17l-2.1 2.1"/>',
  skull: '<path d="M12 3c-4.4 0-7 3-7 7 0 2.6 1.2 4.2 3 5.3V19h8v-3.7c1.8-1.1 3-2.7 3-5.3 0-4-2.6-7-7-7z"/><circle cx="9.3" cy="10" r="1.3"/><circle cx="14.7" cy="10" r="1.3"/><path d="M11 14h2"/>',
  admin: '<path d="M12 3 4 6v6c0 4.5 3.2 8.2 8 9 4.8-.8 8-4.5 8-9V6z"/><path d="M9.5 12l1.8 1.8 3.5-4"/>',
  menu: '<path d="M3 6h18M3 12h18M3 18h18"/>',
  lock: '<rect x="5" y="10" width="14" height="10" rx="1.5"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  heart: '<path d="M12 20s-7-4.4-7-9a4 4 0 0 1 7-2.6A4 4 0 0 1 19 11c0 4.6-7 9-7 9z"/>',
  comment: '<path d="M4 5h16v11H9l-5 4z"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  pause: '<path d="M8 5v14M16 5v14"/>',
  play: '<path d="M7 4l13 8-13 8z"/>',
  refresh: '<path d="M20 12a8 8 0 1 1-2.3-5.7"/><path d="M20 4v5h-5"/>',
  reset: '<path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 4v6h6"/>',
  spark: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M18 6l-2.5 2.5M8.5 15.5 6 18"/>',
  eye: '<path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12z"/><circle cx="12" cy="12" r="2.8"/>',
  logout: '<path d="M14 4h5v16h-5"/><path d="M10 8l-4 4 4 4"/><path d="M6 12h9"/>',
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  bolt: '<path d="M13 2 4 14h6l-1 8 9-12h-6z"/>',
  ban: '<circle cx="12" cy="12" r="9"/><path d="M6 6l12 12"/>',
  flag: '<path d="M5 21V4h12l-2.5 4L17 12H5"/>',
  dice: '<rect x="4" y="4" width="16" height="16" rx="2"/><circle cx="8.5" cy="8.5" r="1"/><circle cx="15.5" cy="15.5" r="1"/><circle cx="12" cy="12" r="1"/>',
  camera: '<rect x="3" y="6" width="13" height="12" rx="2"/><path d="m16 10 5-3v10l-5-3z"/><circle cx="9" cy="12" r="2.2"/>',
  drone: '<circle cx="12" cy="12" r="3"/><path d="M4 5h4l2 4M20 5h-4l-2 4M4 19h4l2-4M20 19h-4l-2-4"/><circle cx="4" cy="5" r="2"/><circle cx="20" cy="5" r="2"/><circle cx="4" cy="19" r="2"/><circle cx="20" cy="19" r="2"/>',
  key: '<circle cx="8" cy="8" r="4"/><path d="m11 11 8 8M16 16l2-2M18 18l2-2"/>',
  clapper: '<path d="M4 9h16v11H4z"/><path d="m4 9 2-4 4 1-2 3M10 6l4 0 2-3 4 1-2 3"/>',
  gavel: '<path d="m4 20 7-7M9 4l11 11-3 3L6 7z"/><path d="m14 3 7 7"/>',
  horn: '<path d="M4 10v4l12 5V5z"/><path d="M16 9a4 4 0 0 1 0 6"/><path d="M19 6a8 8 0 0 1 0 12"/>',
  eyeoff: '<path d="M3 3l18 18"/><path d="M10.6 6.2A10.9 10.9 0 0 1 12 6c6.5 0 10 6 10 6a17 17 0 0 1-3 3.4M6.5 7.5A17 17 0 0 0 2 12s3.5 6 10 6a10 10 0 0 0 4.2-.9"/><path d="M9.5 9.6A2.8 2.8 0 0 0 14.4 14"/>',
};

export function icon(name, cls = '') {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" class="${cls}" aria-hidden="true">${ICONS[name] || ''}</svg>`;
}

export function esc(value) {
  return String(value == null ? '' : value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function titleCase(value) {
  return String(value || '')
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export function relTime(iso) {
  if (!iso) return '';
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return '';
  const diff = Date.now() - t;
  if (diff < 4000) return 'now';
  if (diff < 60_000) return `${Math.max(1, Math.floor(diff / 1000))}s ago`;
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)}m ago`;
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)}h ago`;
  return `${Math.floor(diff / 86_400_000)}d ago`;
}

export function clockTime(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function phaseLabel(phase) {
  return {
    social: 'SOCIAL PHASE',
    voting: 'VOTING OPEN',
    tiebreaker: 'TIEBREAKER',
    results: 'RESULTS',
    jury: 'JURY STAGE',
    jury_vote: 'JURY VOTING',
    finale: 'THE FINALE',
    enrollment: 'ENROLLMENT',
    ended: 'ENDED',
  }[phase] || String(phase || 'SOCIAL').toUpperCase();
}

export function experimentState(exp) {
  if (!exp) return { label: 'STANDBY', chip: 'chip--muted', live: 'is-warn' };
  if (exp.paused) return { label: 'PAUSED', chip: 'chip--gold', live: 'is-amber' };
  if (exp.status === 'ended' || exp.phase === 'ended') return { label: 'ENDED', chip: 'chip--red', live: 'is-warn' };
  if (exp.phase === 'finale') return { label: 'THE FINALE', chip: 'chip--gold', live: 'is-amber' };
  if (exp.status === 'jury') return { label: 'JURY · YELLOW LIGHT', chip: 'chip--gold', live: 'is-amber' };
  if (exp.voting_open) return { label: 'VOTING OPEN', chip: 'chip--red', live: 'is-warn' };
  if (exp.tiebreaker && !exp.tiebreaker.resolved) return { label: 'TIEBREAKER', chip: 'chip--red', live: 'is-warn' };
  return { label: 'LIVE', chip: 'chip--green', live: '' };
}

export function severityLabel(severity) {
  return { 1: 'UNSETTLING', 2: 'DANGEROUS', 3: 'CRISIS-LEVEL' }[Number(severity)] || 'DANGEROUS';
}

export function statusOf(p) {
  if (!p) return { label: 'UNKNOWN', chip: 'chip--muted', dot: 'status-dot--offline' };
  if (p.status === 'eliminated') return { label: 'DISMISSED', chip: 'chip--red', dot: 'status-dot--dead' };
  if (p.status === 'jury') return { label: 'JURY', chip: 'chip--gold', dot: 'status-dot--away' };
  if (p.online === 'online') return { label: 'LIVE', chip: 'chip--green', dot: 'status-dot--online' };
  if (p.online === 'away') return { label: 'AWAY', chip: 'chip--gold', dot: 'status-dot--away' };
  return { label: 'OFFLINE', chip: 'chip--muted', dot: 'status-dot--offline' };
}

export function statusChip(p) {
  const s = statusOf(p);
  return `<span class="chip ${s.chip}"><span class="status-dot ${s.dot}"></span>${s.label}</span>`;
}

export function spriteFor(p, variant = 0) {
  const list = (p && p.sprites) || [];
  if (!list.length) return '';
  const id = Number(p.id || 0);
  const index = ((id * 7 + Number(variant || 0)) % list.length + list.length) % list.length;
  return list[index];
}

export function spriteAt(p, index) {
  const list = (p && p.sprites) || [];
  if (!list.length) return '';
  return list[((index % list.length) + list.length) % list.length];
}

export function avatar(p, size = '', variant = 0) {
  const dead = p && p.status === 'eliminated' ? 'is-dead' : '';
  return `<span class="avatar ${size} ${dead}"><img src="${esc(spriteFor(p, variant))}" alt="${esc(p ? p.name : '')}" loading="lazy"></span>`;
}

export function moodLabel(mood) {
  return titleCase(mood || 'guarded');
}

export function chip(text, kind = '') {
  return `<span class="chip ${kind}">${esc(text)}</span>`;
}

export function skulls(n) {
  if (n == null) {
    return `<span class="cast-card__skulls is-sealed" title="Skull counts are sealed until the round closes">${icon('eyeoff')} <b>SEALED</b></span>`;
  }
  return `<span class="cast-card__skulls">${icon('skull')} <b>${Number(n) || 0}</b></span>`;
}

/* ------------------------------------------------------------------ */
/* Modal                                                              */
/* ------------------------------------------------------------------ */

let activeModal = null;

export function closeModal() {
  if (!activeModal) return;
  activeModal.backdrop.remove();
  document.removeEventListener('keydown', activeModal.onKey);
  const onClose = activeModal.onClose;
  activeModal = null;
  if (onClose) onClose();
}

export function openModal({ eyebrow = '', title = '', body = '', foot = '', wide = false, onMount = null, onClose = null }) {
  closeModal();
  const root = document.getElementById('modal-root');
  const backdrop = document.createElement('div');
  backdrop.className = 'modal-backdrop';
  backdrop.innerHTML = `
    <div class="modal ${wide ? 'modal--wide' : ''}" role="dialog" aria-modal="true" aria-label="${esc(title)}">
      <div class="modal__head">
        <div>
          ${eyebrow ? `<div class="modal__eyebrow">${esc(eyebrow)}</div>` : ''}
          <div class="modal__title">${esc(title)}</div>
        </div>
        <button class="modal__close" type="button" aria-label="Close">${icon('close')}</button>
      </div>
      <div class="modal__body">${body}</div>
      ${foot ? `<div class="modal__foot">${foot}</div>` : ''}
    </div>`;
  root.appendChild(backdrop);

  const onKey = (event) => {
    if (event.key === 'Escape') closeModal();
  };
  document.addEventListener('keydown', onKey);
  backdrop.querySelector('.modal__close').addEventListener('click', closeModal);
  backdrop.addEventListener('click', (event) => {
    if (event.target === backdrop) closeModal();
  });
  activeModal = { backdrop, onKey, onClose };
  if (onMount) onMount(backdrop);
  return backdrop;
}

/* ------------------------------------------------------------------ */
/* Toast                                                              */
/* ------------------------------------------------------------------ */

export function toast(message, type = '') {
  const root = document.getElementById('toast-root');
  if (!root) return;
  const el = document.createElement('div');
  el.className = `toast ${type === 'error' ? 'is-error' : type === 'ok' ? 'is-ok' : ''}`;
  el.textContent = message;
  root.appendChild(el);
  setTimeout(() => {
    el.style.transition = 'opacity .4s, transform .4s';
    el.style.opacity = '0';
    el.style.transform = 'translateY(8px)';
    setTimeout(() => el.remove(), 420);
  }, 4300);
}

/* ------------------------------------------------------------------ */
/* DOM helpers                                                        */
/* ------------------------------------------------------------------ */

export function qs(root, sel) {
  return root ? root.querySelector(sel) : null;
}

export function qsa(root, sel) {
  return root ? Array.from(root.querySelectorAll(sel)) : [];
}

export function on(root, sel, event, handler) {
  qsa(root, sel).forEach((el) => el.addEventListener(event, handler));
}

export function scrollToTop() {
  window.scrollTo({ top: 0, behavior: 'instant' in window ? 'instant' : 'auto' });
}
