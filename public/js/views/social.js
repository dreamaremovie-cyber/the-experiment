/* THE EXPERIMENT — social hub, channel threads and private messages. */

import {
  icon, esc, relTime, clockTime, avatar, statusChip, moodLabel, toast, openModal,
} from '../ui.js';
import { store } from '../store.js';

function conversations(state) {
  return state.conversations || [];
}

function pickChannel(state, params, mode) {
  const convs = conversations(state);
  const requested = params && params.c ? Number(params.c) : 0;
  if (requested) {
    const found = convs.find((c) => c.id === requested);
    if (found) return found;
  }
  if (mode === 'messages') {
    const dm = convs.find((c) => c.type === 'dm');
    if (dm) return dm;
  }
  return convs.find((c) => c.type === 'public') || convs[0] || null;
}

function channelList(state, active, mode) {
  const host = store.host;
  const base = mode === 'messages' ? '#/messages' : '#/social';
  const publicConv = conversations(state).find((c) => c.type === 'public');
  const groups = conversations(state).filter((c) => c.type === 'group');
  const dms = conversations(state).filter((c) => c.type === 'dm');
  return `
    <div class="channel-list">
      ${publicConv ? `<a class="channel ${active && active.id === publicConv.id ? 'is-active' : ''}" href="${base}?c=${publicConv.id}">
        <span class="channel__hash">#</span><span>THE ATRIUM</span><span class="channel__count">${publicConv.message_count}</span>
      </a>` : ''}
      ${groups.map((conv) => `<a class="channel ${active && active.id === conv.id ? 'is-active' : ''}" href="${base}?c=${conv.id}">
        <span class="channel__hash">◇</span><span>${esc(conv.title)}</span><span class="channel__count">${conv.message_count}</span>
      </a>`).join('')}
    </div>
    <div class="channel-group">
      <div class="channel-group__label">PRIVATE THREADS ${host ? '' : '· LOCKED'}</div>
      ${host ? (dms.length ? dms.slice(0, 9).map((conv) => `<a class="channel-dm" href="#/messages?c=${conv.id}"><span class="channel-dm__dot" style="background:${active && active.id === conv.id ? '#df5b5b' : '#4f5664'}"></span>${esc(conv.title)}</a>`).join('') : '<div class="channel-dm dim">No private threads yet.</div>')
        : `<div class="channel-dm dim">${icon('lock')} ${dms.length} encrypted thread${dms.length === 1 ? '' : 's'}</div><a class="channel-dm" href="#/login" style="color:#c98f8f">Enter host code</a>`}
    </div>`;
}

function chatMessage(state, message) {
  const sender = state.participants.find((p) => p.id === message.sender_id);
  const host = !sender;
  return `
    <div class="chat-message ${host ? 'is-host' : ''}">
      ${host ? `<span class="avatar avatar--sm" style="display:grid;place-items:center"><img src="assets/logo.svg" alt="" style="transform:none;object-fit:contain;padding:5px"></span>` : avatar(sender, 'avatar--sm')}
      <div class="chat-message__body">
        <div class="chat-message__meta">
          <span class="chat-message__name">${esc(message.sender_name)}</span>
          <span class="chat-message__user">@${esc(message.sender_username)}</span>
          ${host ? '<span class="chip chip--red">HOST</span>' : ''}
          <span class="chat-message__time">${clockTime(message.created_at)} · ${relTime(message.created_at)}</span>
        </div>
        <div class="chat-message__text">${esc(message.content)}</div>
      </div>
    </div>`;
}

function presenceList(state) {
  const people = state.participants
    .filter((p) => p.status !== 'eliminated')
    .sort((a, b) => (b.online === 'online') - (a.online === 'online') || b.activity_rate - a.activity_rate)
    .slice(0, 12);
  return people.map((p) => `
    <div class="presence">
      <span class="presence__avatar"><img src="${esc((p.sprites || [])[0] || '')}" alt="" loading="lazy"></span>
      <a class="presence__name" href="#/participant/${p.id}">${esc(p.name)}</a>
      <span class="presence__activity">${esc((p.activity || p.online).toUpperCase())}</span>
    </div>`).join('');
}

function sidePanel(state) {
  const top = state.top_skulled.slice(0, 3);
  return `
    <aside class="social-side">
      <div class="panel">
        <div class="panel__head"><span class="panel__title">IN THE ROOM</span><span class="panel__meta">${state.stats.online} ONLINE</span></div>
        <div class="panel__body" style="padding-top:8px;padding-bottom:8px">
          <div class="presence-list">${presenceList(state)}</div>
        </div>
      </div>
      <div class="panel" style="margin-top:14px">
        <div class="panel__head"><span class="panel__title">THE SKULL BOARD</span><a class="section-link" href="#/voting">ALL</a></div>
        <div class="panel__body" style="padding-top:10px;padding-bottom:12px">
          ${top.length ? top.map((p, i) => `<div class="board-top" style="margin-bottom:9px"><span class="board-top__rank">${i + 1}</span><span class="board-top__name">${esc(p.name)}</span><span class="board-top__skulls">${p.skulls == null ? icon('eyeoff') : `${p.skulls} ${icon('skull')}`}</span></div>`).join('') : '<div class="empty" style="padding:16px 8px">No skulls yet.</div>'}
        </div>
      </div>
      <div class="panel" style="margin-top:14px">
        <div class="panel__head"><span class="panel__title">LIVE EVENTS</span></div>
        <div class="panel__body" style="padding-top:8px;padding-bottom:10px">
          ${(state.events || []).slice(0, 4).map((e) => `<div class="event-row"><div class="event-row__body"><div class="event-row__title">${esc(e.title)}</div><div class="event-row__meta">${esc((e.type || '').toUpperCase())} · ROUND ${e.round_number || 1}</div></div><span class="status-dot ${e.active ? 'status-dot--online' : 'status-dot--offline'}"></span></div>`).join('') || '<div class="dim mono" style="font-size:8px">No events yet.</div>'}
        </div>
      </div>
      ${store.host ? `<a class="btn btn--red btn--wide btn--sm" href="#/control" style="margin-top:14px">${icon('control')} CONTROL THE ROOM</a>` : `<div class="observer-note" style="margin-top:14px">${icon('eye')} OBSERVER ACCESS. PRIVATE THREADS AND HOST TOOLS ARE SEALED.</div>`}
    </aside>`;
}

export function render(state, params, mode = 'social') {
  const active = pickChannel(state, params, mode);
  const host = store.host;

  if (mode === 'messages' && !host) {
    return `
      <div class="page-head">
        <div class="page-head__left">
          <div class="eyebrow">PRIVATE CHANNELS</div>
          <h1 class="page-title">Messages, <em>sealed.</em></h1>
          <p class="page-sub">Private threads are visible only with host clearance. The room is allowed its secrets; the host is not.</p>
        </div>
      </div>
      <div class="gate">
        <div class="gate__card">
          <div class="gate__icon">${icon('lock')}</div>
          <div class="gate__title">Host clearance required.</div>
          <p class="gate__text">The ${state.conversations.filter((c) => c.type === 'dm').length} private threads in this experiment are encrypted for observers. The four-letter host code unlocks every message, thought and vote.</p>
          <a class="btn btn--red" href="#/login">${icon('lock')} ENTER HOST CODE</a>
          <div class="login__back"><a class="section-link" href="#/social">RETURN TO THE PUBLIC HUB</a></div>
        </div>
      </div>`;
  }

  const messages = active ? state.messages.filter((m) => m.conversation_id === active.id) : [];
  const encrypted = active && active.type === 'dm' && !host;
  const publicChannel = active && active.type === 'public';

  const head = `
    <div class="page-head">
      <div class="page-head__left">
        <div class="eyebrow">${mode === 'messages' ? 'PRIVATE CHANNELS · HOST CLEARANCE' : 'THE ROOM · LIVE CONVERSATION'}</div>
        <h1 class="page-title">${mode === 'messages' ? 'Private threads, <em>open.</em>' : 'The Social Hub'}</h1>
        <p class="page-sub">${mode === 'messages' ? 'Every private thread in the experiment. These messages are never delivered to observers.' : 'The atrium is public. Group rooms are quieter. Private threads are where the room says what it means.'}</p>
      </div>
      <div class="page-head__aside">
        <span class="live-pill"><span class="pulse-dot"></span>${state.stats.online} ONLINE</span>
        <span class="chip">${state.messages.length} RECENT MESSAGES</span>
      </div>
    </div>`;

  const chat = active ? `
    <div class="panel chat-panel">
      <div class="chat-head">
        <div class="chat-head__icon">${active.type === 'dm' ? icon('lock') : active.type === 'group' ? icon('users') : icon('chat')}</div>
        <div>
          <div class="chat-head__name">${esc(active.title)}</div>
          <div class="chat-head__sub">${active.type === 'public' ? 'PUBLIC ATRIUM · EVERYONE CAN READ' : active.type === 'group' ? 'PRIVATE GROUP THREAD' : 'ENCRYPTED PRIVATE THREAD'} · ${active.message_count} MESSAGES</div>
        </div>
        <div class="chat-head__right">
          ${active.type === 'dm' ? '<span class="chip chip--red">PRIVATE</span>' : '<span class="chip chip--green">LIVE</span>'}
        </div>
      </div>
      <div class="chat-feed" id="chat-feed">
        ${messages.length ? messages.map((m) => chatMessage(state, m)).join('') : `<div class="empty"><strong>${encrypted ? 'Encrypted.' : 'Quiet thread.'}</strong>${encrypted ? 'Encrypted thread. The host can read it; observers cannot.' : 'No one has spoken in this channel yet.'}</div>`}
      </div>
      ${publicChannel && host ? `
        <form class="chat-input" id="host-chat-form">
          <input class="input" id="host-chat-input" placeholder="Speak to the room as THE HOST…" maxlength="1000" autocomplete="off" style="padding:10px 12px">
          <button class="btn btn--red btn--sm" type="submit">${icon('arrow')} SEND</button>
          <span class="chat-input__hint">POSTS TO THE ATRIUM</span>
        </form>` : `
        <div class="chat-input">
          <div class="chat-input__fake">${host ? 'HOST VIEW. Speak to the room from the atrium or Experiment Control.' : 'OBSERVER MODE — the contestants speak for themselves.'}</div>
          <span class="chat-input__hint">${host ? 'READ-ONLY THREAD' : 'READ-ONLY'}</span>
        </div>`}
    </div>` : `<div class="panel chat-panel"><div class="empty"><strong>No conversations yet.</strong>The room has not opened a channel.</div></div>`;

  return `
    ${head}
    <div class="social-layout">
      <div class="panel channel-panel">
        <div class="panel__head"><span class="panel__title">CHANNELS</span><span class="panel__meta">${state.conversations.length}</span></div>
        <div class="panel__body" style="padding:10px">
          ${channelList(state, active, mode)}
        </div>
      </div>
      ${chat}
      ${sidePanel(state)}
    </div>`;
}

export function mount(root, state, params, mode = 'social') {
  const feed = root.querySelector('#chat-feed');
  if (feed) feed.scrollTop = feed.scrollHeight;

  const form = root.querySelector('#host-chat-form');
  if (form) {
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const input = root.querySelector('#host-chat-input');
      const body = (input?.value || '').trim();
      if (!body) return;
      const button = form.querySelector('button');
      if (button) button.disabled = true;
      document.activeElement?.blur?.();
      try {
        await store.action('host_message', { body });
        toast('The host has spoken.', 'ok');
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
