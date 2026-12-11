/* THE EXPERIMENT — home / live room overview. */

import {
  icon, esc, relTime, phaseLabel, experimentState, avatar, skulls, statusChip,
} from '../ui.js';
import { store } from '../store.js';

function arenaSvg(state) {
  const people = state.participants;
  const top = new Set(state.top_skulled.slice(0, 3).map((p) => p.id));
  const cx = 280;
  const cy = 212;
  const rx = 205;
  const ry = 182;
  const n = Math.max(people.length, 1);

  const spokes = people.map((p, i) => {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / n;
    return `<line class="arena__spoke" x1="${cx}" y1="${cy}" x2="${(cx + Math.cos(a) * rx).toFixed(1)}" y2="${(cy + Math.sin(a) * ry).toFixed(1)}"/>`;
  }).join('');

  const dots = people.map((p, i) => {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / n;
    const x = cx + Math.cos(a) * rx;
    const y = cy + Math.sin(a) * ry;
    const eliminated = p.status === 'eliminated';
    const star = top.has(p.id) && !eliminated;
    const color = eliminated ? '#3b404a' : star ? '#df5b5b' : p.online === 'online' ? '#a7b0bf' : '#6c7482';
    const first = esc((p.name || '').split(' ')[0]);
    const labelY = y + (Math.sin(a) > 0.4 ? 15 : -10);
    return `<a href="#/participant/${p.id}" aria-label="${esc(p.name)}">
      <g class="arena__dot ${eliminated ? 'is-elim' : ''} ${star ? 'is-star' : ''}">
        <title>${esc(p.name)} — ${esc(p.mood)} — ${p.skulls} skulls</title>
        <circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${star ? 4.6 : 3.6}" fill="${color}"/>
        <text x="${x.toFixed(1)}" y="${labelY.toFixed(1)}" text-anchor="middle">${first}</text>
      </g>
    </a>`;
  }).join('');

  return `
    <svg class="arena__svg" viewBox="0 0 560 424" role="img" aria-label="The thirty contestants arranged around the board">
      <ellipse class="arena__ring" cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}"/>
      <ellipse class="arena__ring arena__ring--dash" cx="${cx}" cy="${cy}" rx="${rx - 38}" ry="${ry - 34}"/>
      ${spokes}
      ${dots}
      <text class="arena__center-label" x="${cx}" y="${cy - 18}" text-anchor="middle">ROUND ${String(state.experiment.round_number || 1).padStart(2, '0')} · ${phaseLabel(state.experiment.phase)}</text>
      <text class="arena__center-title" x="${cx}" y="${cy + 12}" text-anchor="middle">THE BOARD</text>
      <text class="arena__center-label" x="${cx}" y="${cy + 31}" text-anchor="middle">${state.stats.active} ACTIVE · ${state.stats.jury} JURY · ${state.stats.eliminated} DISMISSED</text>
    </svg>`;
}

function pulseList(state) {
  const typeById = new Map(state.conversations.map((c) => [c.id, c.type]));
  const messages = state.messages
    .filter((m) => typeById.get(m.conversation_id) !== 'dm')
    .slice(-8)
    .reverse();
  if (!messages.length) {
    return `<div class="empty"><strong>The room is quiet.</strong>No one has spoken yet.</div>`;
  }
  return `<div class="pulse-list">${messages.map((m) => {
    const p = state.participants.find((x) => x.id === m.sender_id);
    return `<div class="pulse-item">
      <a href="${p ? `#/participant/${p.id}` : '#/social'}">${p ? avatar(p, 'avatar--sm') : `<span class="avatar avatar--sm"></span>`}</a>
      <div class="pulse-item__body">
        <div class="pulse-item__meta">
          <span class="pulse-item__name">${esc(m.sender_name)}</span>
          ${m.kind === 'host' ? '<span class="chip chip--red">HOST</span>' : ''}
          <span class="pulse-item__time">${relTime(m.created_at)}</span>
        </div>
        <div class="pulse-item__text">${esc(m.content)}</div>
      </div>
      <span class="status-dot ${p && p.online === 'online' ? 'status-dot--online' : 'status-dot--offline'}"></span>
    </div>`;
  }).join('')}</div>`;
}

function boardRows(people) {
  const max = Math.max(1, ...people.map((p) => p.skulls || 0));
  return people.map((p, i) => `
    <div class="board-top">
      <span class="board-top__rank">${i + 1}</span>
      <span class="board-top__name">${esc(p.name)}</span>
      <span class="board-top__skulls">${icon('skull')} ${p.skulls}</span>
    </div>
    <div class="board-top__bar"><span style="width:${Math.max(4, ((p.skulls || 0) / max) * 100)}%"></span></div>`).join('');
}

export function render(state) {
  const exp = state.experiment || {};
  const live = experimentState(exp);
  const topThree = state.top_skulled.slice(0, 3);
  const recentAnnouncements = state.announcements.slice(0, 5);
  const miniFeed = state.posts.slice(0, 5);
  const tickerItems = state.announcements.slice(0, 9);
  const phrases = [
    `${state.stats.active} CONTESTANTS REMAIN`,
    `${state.stats.online} MINDS ONLINE`,
    `${state.stats.alliances} ALLIANCES FORMING`,
    `${state.stats.rivalries} RIVALRIES ON RECORD`,
    `ROUND ${String(exp.round_number || 1).padStart(2, '0')} · ${phaseLabel(exp.phase)}`,
  ];
  const ticker = [...phrases, ...tickerItems.map((a) => a.title), ...phrases]
    .map((text) => `<span><b>${esc(String(text).toUpperCase())}</b></span>`)
    .join('');

  return `
  <section class="home-hero">
    <div class="hero-panel">
      <div class="hero-panel__top">
        <div>
          <div class="eyebrow">PRIVATE EXPERIMENTAL PLATFORM</div>
          <div class="hero-panel__label" style="margin-top:14px">EXPERIMENT ${String(exp.number || 1).padStart(3, '0')} — ${live.label}</div>
          <h1 class="hero-panel__title">THE<br><span>EXPERIMENT</span></h1>
          <p class="hero-panel__copy">Thirty people were invited. Each one is played by a mind that remembers, resents, forgives, and votes. The board does not explain itself. It only counts.</p>
        </div>
        <div class="hero-panel__seal">
          <img src="assets/logo.svg" alt="">
          <span>FORMAT: STARFALLEN</span>
        </div>
      </div>
      <div class="hero-panel__bottom">
        <div class="hero-panel__stats">
          <div class="hero-stat"><div class="hero-stat__n">${state.stats.active}<small>/30</small></div><div class="hero-stat__l">STILL IN THE ROOM</div></div>
          <div class="hero-stat"><div class="hero-stat__n">${state.stats.online}</div><div class="hero-stat__l">MINDS ONLINE NOW</div></div>
          <div class="hero-stat"><div class="hero-stat__n">${state.stats.jury_target}</div><div class="hero-stat__l">JURY THRESHOLD</div></div>
        </div>
        <div class="row wrap">
          <a class="btn btn--red btn--sm" href="#/participants">ENTER THE CAST ${icon('arrow')}</a>
          <button class="btn btn--ghost btn--sm" type="button" id="home-rules">READ THE FORMAT</button>
        </div>
      </div>
    </div>

    <div class="hero-side">
      <div class="hero-side__challenge panel">
        <div>
          <div class="eyebrow" style="margin-bottom:13px">CURRENT CHALLENGE</div>
          <div class="challenge-num">R${String(exp.round_number || 1).padStart(2, '0')}</div>
          <h3>${esc(exp.current_challenge || 'THE GLASS ATRIUM')}</h3>
          <p>${esc(exp.challenge_description || 'The room is still deciding what this round means.')}</p>
        </div>
        <div class="row wrap" style="margin-top:18px">
          <a class="section-link" href="#/voting">PAST ROUNDS</a>
          ${store.host ? '<a class="section-link" href="#/control">CONTROL THE ROUND</a>' : '<button class="section-link" type="button" id="home-rules-2">HOW IT WORKS</button>'}
        </div>
      </div>
      <div class="hero-side__board panel">
        <div class="section-head" style="margin-bottom:10px">
          <div class="section-title">SKULL BOARD</div>
          <a class="section-link" href="#/voting">FULL BOARD</a>
        </div>
        ${topThree.length ? boardRows(topThree) : '<div class="empty" style="padding:16px 10px"><strong>No skulls yet.</strong>The board opens when voting begins.</div>'}
        <div class="row row--between" style="margin-top:13px">
          <span class="dim mono" style="font-size:7px;letter-spacing:.1em">TOP 3 BECOME STARFALLEN</span>
          <span class="chip chip--red">${topThree.length ? 'BOARD OPEN' : 'NO VOTES'}</span>
        </div>
      </div>
    </div>
  </section>

  <div class="ticker">
    <div class="ticker__label">LIVE WIRE</div>
    <div class="ticker__track">${ticker}</div>
  </div>

  <div class="stat-ribbon" style="margin-top:22px">
    <div class="stat-ribbon__item"><div class="stat-ribbon__n">${state.stats.active}</div><div class="stat-ribbon__l">CONTESTANTS ACTIVE</div></div>
    <div class="stat-ribbon__item"><div class="stat-ribbon__n">${state.stats.eliminated}</div><div class="stat-ribbon__l">DISMISSED BY THE BOARD</div></div>
    <div class="stat-ribbon__item"><div class="stat-ribbon__n">${state.stats.alliances}<small>+${state.stats.friendships}</small></div><div class="stat-ribbon__l">ALLIANCES / FRIENDSHIPS</div></div>
    <div class="stat-ribbon__item"><div class="stat-ribbon__n">${state.stats.rivalries}</div><div class="stat-ribbon__l">RIVALRIES ON RECORD</div></div>
  </div>

  <div class="home-grid">
    <div class="panel arena">
      <div class="section-head">
        <div class="section-title">THE ROOM, FROM ABOVE</div>
        <span class="panel__meta">${state.stats.online} ONLINE</span>
      </div>
      <div class="arena__legend">
        <span class="legend-item"><span class="legend-dot" style="background:#a7b0bf"></span>ONLINE</span>
        <span class="legend-item"><span class="legend-dot" style="background:#6c7482"></span>AWAY</span>
        <span class="legend-item"><span class="legend-dot" style="background:#df5b5b"></span>STARFALLEN</span>
        <span class="legend-item"><span class="legend-dot" style="background:#3b404a"></span>DISMISSED</span>
      </div>
      ${arenaSvg(state)}
    </div>
    <div class="panel">
      <div class="panel__head">
        <span class="panel__title">LIVE PULSE</span>
        <a class="section-link" href="#/social">OPEN THE HUB</a>
      </div>
      <div class="panel__body" style="padding-top:8px;padding-bottom:8px">${pulseList(state)}</div>
    </div>
  </div>

  <div class="home-grid home-grid--wide">
    <div class="panel">
      <div class="panel__head">
        <span class="panel__title">ANNOUNCEMENTS FROM THE BOARD</span>
        <span class="panel__meta">${state.announcements.length} LOGGED</span>
      </div>
      <div class="panel__body" style="padding-top:6px;padding-bottom:6px">
        ${recentAnnouncements.length ? recentAnnouncements.map((a) => `
          <div class="announcement">
            <div class="announcement__meta">
              <span class="announcement__kind">${esc((a.kind || 'system').toUpperCase())}</span>
              <span class="chip chip--muted">${esc(a.author || 'THE BOARD')}</span>
              <span class="announcement__time">${relTime(a.created_at)}</span>
            </div>
            <div class="announcement__title">${esc(a.title)}</div>
            <div class="announcement__body">${esc(a.body)}</div>
          </div>`).join('') : '<div class="empty"><strong>No announcements.</strong>The board is waiting.</div>'}
      </div>
    </div>

    <div class="panel">
      <div class="panel__head">
        <span class="panel__title">FROM THE FEED</span>
        <a class="section-link" href="#/feed">ALL POSTS</a>
      </div>
      <div class="panel__body" style="padding-top:6px;padding-bottom:6px">
        ${miniFeed.length ? miniFeed.map((post) => `
          <div class="feed-mini__item">
            <div class="feed-mini__head">
              ${avatar({ id: post.participant_id, name: post.author, sprites: (state.participants.find((p) => p.id === post.participant_id) || {}).sprites }, 'avatar--sm')}
              <span class="feed-mini__name">${esc(post.author)}</span>
              <span class="feed-mini__time">${relTime(post.created_at)}</span>
            </div>
            <div class="feed-mini__text">${esc(post.content)}</div>
          </div>`).join('') : '<div class="empty"><strong>Nothing posted yet.</strong>The feed refreshes as the room speaks.</div>'}
      </div>
    </div>
  </div>`;
}

export function mount(root) {
  root.querySelector('#home-rules')?.addEventListener('click', async () => {
    const { showRules } = await import('../components.js');
    showRules(true);
  });
  root.querySelector('#home-rules-2')?.addEventListener('click', async () => {
    const { showRules } = await import('../components.js');
    showRules(true);
  });
}
