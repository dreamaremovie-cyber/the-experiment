/* THE EXPERIMENT — the audience. Dismissed contestants and spectators only.
   Jury members are seated elsewhere and never appear in this room. */

import { icon, esc, clockTime, relTime, toast } from '../ui.js';
import { store } from '../store.js';

function monogram(handle) {
  const clean = String(handle || '?').replace(/[^a-z0-9]/gi, '');
  return (clean.slice(0, 2) || '?').toUpperCase();
}

function audienceAvatar(message, state) {
  if (message.sender_kind === 'host') {
    return `<span class="audience-avatar audience-avatar--host"><img src="assets/logo.svg" alt=""></span>`;
  }
  if (message.sender_kind === 'dismissed') {
    const person = (state.participants || []).find((p) => p.id === message.sender_id);
    const sprite = person && person.sprites && person.sprites.length ? person.sprites[0] : '';
    if (sprite) return `<span class="audience-avatar audience-avatar--face"><img src="${esc(sprite)}" alt="" loading="lazy"></span>`;
  }
  return `<span class="audience-avatar" style="--aud-color:${esc(message.sender_color || '#8b93a3')}">${esc(monogram(message.sender_handle || message.sender_name))}</span>`;
}

function roleChip(kind) {
  if (kind === 'dismissed') return '<span class="chip chip--red">DISMISSED</span>';
  if (kind === 'host') return '<span class="chip chip--gold">HOST</span>';
  return '<span class="chip">AUDIENCE</span>';
}

function messageRow(message, state) {
  const kind = message.sender_kind;
  return `
    <div class="audience-message ${kind === 'dismissed' ? 'is-dismissed' : ''} ${kind === 'host' ? 'is-host' : ''}">
      ${audienceAvatar(message, state)}
      <div class="audience-message__body">
        <div class="audience-message__meta">
          <span class="audience-message__name" style="color:${esc(message.sender_color || '#c8ccd6')}">${esc(message.sender_name)}</span>
          <span class="audience-message__handle">@${esc(message.sender_handle)}</span>
          ${roleChip(kind)}
          <span class="audience-message__time">${clockTime(message.created_at)} · ${relTime(message.created_at)}</span>
        </div>
        <div class="audience-message__text">${esc(message.content)}</div>
      </div>
    </div>`;
}

function seat(member) {
  const isDismissed = member.kind === 'dismissed';
  return `
    <div class="audience-seat ${isDismissed ? 'is-dismissed' : ''}">
      ${isDismissed && member.sprites && member.sprites.length
        ? `<span class="audience-seat__face"><img src="${esc(member.sprites[0])}" alt="" loading="lazy"></span>`
        : `<span class="audience-seat__mono" style="--aud-color:${esc(member.color || '#8b93a3')}">${esc(monogram(member.handle))}</span>`}
      <div class="audience-seat__body">
        <div class="audience-seat__name">${esc(member.name)}</div>
        <div class="audience-seat__meta">${isDismissed ? `DISMISSED · ROUND ${String(member.round || '—').padStart(2, '0')}` : 'SPECTATOR · NEVER VOTES'}</div>
      </div>
      ${isDismissed ? '<span class="audience-seat__tag">SEATED</span>' : ''}
    </div>`;
}

export function render(state) {
  const audience = state.audience || { messages: [], members: [], spectators: 0, dismissed: 0, message_count: 0 };
  const messages = audience.messages || [];
  const members = audience.members || [];
  const dismissed = members.filter((m) => m.kind === 'dismissed');
  const spectators = members.filter((m) => m.kind === 'spectator');
  const host = store.host;

  return `
    <div class="page-head">
      <div class="page-head__left">
        <div class="eyebrow">THE AUDIENCE · NOT IN THE ROOM</div>
        <h1 class="page-title">The audience <em>never votes.</em></h1>
        <p class="page-sub">Dismissed contestants take a seat here. The crowd is made of spectators who watch, react, and are never dismissed. Jury members are seated elsewhere and never appear in this room.</p>
      </div>
      <div class="page-head__aside">
        <span class="live-pill"><span class="pulse-dot"></span>${audience.spectators} SPECTATORS</span>
        <span class="chip">${audience.dismissed} DISMISSED SEATED</span>
        <span class="chip">${audience.message_count} MESSAGES</span>
      </div>
    </div>

    <div class="audience-layout">
      <div class="panel audience-chat">
        <div class="chat-head">
          <div class="chat-head__icon">${icon('eye')}</div>
          <div>
            <div class="chat-head__name">THE AUDIENCE</div>
            <div class="chat-head__sub">PUBLIC VIEWING ROOM · DISMISSED CONTESTANTS + SPECTATORS · JURY EXCLUDED</div>
          </div>
          <div class="chat-head__right"><span class="chip chip--green">LIVE</span></div>
        </div>
        <div class="audience-feed" id="audience-feed">
          ${messages.length ? messages.map((m) => messageRow(m, state)).join('') : `
            <div class="empty">
              <strong>The seats are quiet.</strong>
              The audience is here, but no one has spoken yet. Dismissed contestants join the crowd when the board sends them out.
            </div>`}
        </div>
        ${host ? `
          <form class="chat-input" id="audience-form">
            <input class="input" id="audience-input" placeholder="Speak to the audience as THE HOST…" maxlength="600" autocomplete="off" style="padding:10px 12px">
            <button class="btn btn--red btn--sm" type="submit">${icon('arrow')} SEND</button>
            <span class="chat-input__hint">HOST ONLY · THE ROOM CANNOT HEAR THIS</span>
          </form>` : `
          <div class="chat-input">
            <div class="chat-input__fake">OBSERVER MODE — the audience speaks for itself. Dismissed contestants and spectators only.</div>
            <span class="chat-input__hint">READ-ONLY</span>
          </div>`}
      </div>

      <aside class="audience-side">
        <div class="panel">
          <div class="panel__head"><span class="panel__title">DISMISSED IN THE SEATS</span><span class="panel__meta">${dismissed.length}</span></div>
          <div class="panel__body audience-seats">
            ${dismissed.length ? dismissed.map(seat).join('') : '<div class="empty" style="padding:18px 10px"><strong>No one yet.</strong>Every dismissal sends one more contestant to the audience.</div>'}
          </div>
        </div>

        <div class="panel" style="margin-top:14px">
          <div class="panel__head"><span class="panel__title">THE CROWD</span><span class="panel__meta">${spectators.length} SEATED</span></div>
          <div class="panel__body audience-seats">
            ${spectators.map(seat).join('')}
          </div>
        </div>

        <div class="panel panel--note" style="margin-top:14px">
          <div class="panel__head"><span class="panel__title">JURY EXCLUDED</span><span class="panel__meta">${(state.jury && state.jury.pool ? state.jury.pool.length : 0)} SEATED</span></div>
          <div class="panel__body">
            <p class="audience-note">Jury members do not sit here. Once a contestant becomes jury number (n), they leave the audience and their messages stay behind. The crowd only watches — it never votes, never gains skulls, and is never dismissed.</p>
            <div class="audience-note__rule"><span class="bk">[</span>DISMISSED · NOT JURY<span class="bk">]</span></div>
          </div>
        </div>
      </aside>
    </div>`;
}

export function mount(root) {
  const feed = root.querySelector('#audience-feed');
  if (feed) feed.scrollTop = feed.scrollHeight;

  const form = root.querySelector('#audience-form');
  if (form) {
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const input = root.querySelector('#audience-input');
      const body = (input?.value || '').trim();
      if (!body) return;
      const button = form.querySelector('button');
      if (button) button.disabled = true;
      document.activeElement?.blur?.();
      try {
        await store.action('audience_post', { body });
        toast('The host has spoken to the audience.', 'ok');
        if (input) input.value = '';
      } catch (error) {
        toast(error.message, 'error');
      } finally {
        if (button) button.disabled = false;
      }
    });
  }
  return undefined;
}
