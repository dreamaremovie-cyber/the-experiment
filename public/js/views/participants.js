/* THE EXPERIMENT — cast grid and individual dossier. */

import {
  icon, esc, relTime, clockTime, titleCase, avatar, statusChip, statusOf, moodLabel,
  skulls, spriteFor, spriteAt, chip,
} from '../ui.js';
import { store } from '../store.js';

const castFilter = { status: 'all', game: 'all', q: '' };

const GAME_SHORT = {
  'Trigger Happy Havoc': 'THH',
  'Goodbye Despair': 'DR2',
  'Killing Harmony': 'V3',
};

/* ------------------------------------------------------------------ */
/* Cast                                                               */
/* ------------------------------------------------------------------ */

function juryPoolIds() {
  const jury = (store.state && store.state.jury) || {};
  return new Set((jury.pool || []).map((j) => j.id));
}

function castCard(p, index) {
  const dead = p.status === 'eliminated';
  const isJuror = juryPoolIds().has(p.id);
  const star = store.state.top_skulled.some((x) => x.id === p.id && !dead);
  return `
    <a class="cast-card ${dead ? 'is-eliminated' : ''} ${isJuror ? 'is-jury' : ''}"
       href="#/participant/${p.id}"
       data-status="${esc(p.status)}" data-jury="${isJuror ? '1' : '0'}" data-game="${esc(p.game)}" data-name="${esc(p.name.toLowerCase())}" data-user="${esc(p.username.toLowerCase())}">
      <div class="cast-card__sprite">
        <span class="cast-card__number">${String(index + 1).padStart(2, '0')} / 30</span>
        <span class="cast-card__status">${isJuror ? '<span class="chip chip--gold">JURY</span>' : statusChip(p)}</span>
        <img src="${esc(spriteFor(p))}" alt="${esc(p.name)}" loading="lazy" data-variant="0" data-pid="${p.id}">
        ${dead && !isJuror ? `<span class="cast-card__dead"><span>DISMISSED</span></span>` : ''}
      </div>
      <div class="cast-card__body">
        <div class="cast-card__name">${esc(p.name)}</div>
        <div class="cast-card__user">@${esc(p.username)} · ${esc(GAME_SHORT[p.game] || p.game)}</div>
        <div class="cast-card__title">${esc(p.title)}</div>
        <div class="cast-card__footer">
          <span class="cast-card__mood"><i style="background:${star ? '#df5b5b' : isJuror ? '#d8b25a' : '#c1a170'}"></i>${esc(isJuror ? 'THE JURY' : moodLabel(p.mood))}</span>
          ${skulls(p.skulls)}
        </div>
      </div>
    </a>`;
}

export function renderCast(state) {
  const active = state.stats.active;
  const juryCount = (state.jury && state.jury.pool ? state.jury.pool.length : state.stats.jury);
  const eliminated = state.stats.eliminated;
  return `
    <div class="page-head">
      <div class="page-head__left">
        <div class="eyebrow">THE CAST · ${state.stats.total} INVITATIONS</div>
        <h1 class="page-title">Thirty people, <em>one board.</em></h1>
        <p class="page-sub">Each contestant keeps their own history, moods, grudges and loyalties. Open a dossier to see how the room looks from inside one person's head.</p>
      </div>
      <div class="page-head__aside">
        <span class="chip chip--green">${active} ACTIVE</span>
        <span class="chip chip--gold">${juryCount} JURY</span>
        <span class="chip chip--red">${eliminated} DISMISSED</span>
      </div>
    </div>

    <div class="cast-toolbar">
      <div class="filter-tabs" id="cast-status">
        <button class="filter-tab ${castFilter.status === 'all' ? 'is-active' : ''}" data-status="all" type="button">ALL</button>
        <button class="filter-tab ${castFilter.status === 'active' ? 'is-active' : ''}" data-status="active" type="button">ACTIVE</button>
        <button class="filter-tab ${castFilter.status === 'jury' ? 'is-active' : ''}" data-status="jury" type="button">JURY</button>
        <button class="filter-tab ${castFilter.status === 'eliminated' ? 'is-active' : ''}" data-status="eliminated" type="button">DISMISSED</button>
      </div>
      <div class="cast-toolbar__right">
        <select class="select" id="cast-game" style="width:auto;min-width:130px;padding:9px 30px 9px 11px;font-size:8px;letter-spacing:.1em">
          <option value="all">ALL GAMES</option>
          <option value="Trigger Happy Havoc">TRIGGER HAPPY HAVOC</option>
          <option value="Goodbye Despair">GOODBYE DESPAIR</option>
          <option value="Killing Harmony">KILLING HARMONY</option>
        </select>
        <label class="search">
          ${icon('search')}
          <input class="input" id="cast-search" type="search" placeholder="Search the cast" value="${esc(castFilter.q)}" autocomplete="off">
        </label>
      </div>
    </div>

    <div class="cast-grid" id="cast-grid">
      ${state.participants.map(castCard).join('')}
    </div>
    <div class="empty" id="cast-empty" style="display:none"><strong>No one matches.</strong>Change the filters to bring names back.</div>`;
}

function applyCastFilter(root) {
  const cards = Array.from(root.querySelectorAll('.cast-card'));
  const q = castFilter.q.trim().toLowerCase();
  let shown = 0;
  cards.forEach((card) => {
    const status = card.dataset.status;
    const game = card.dataset.game;
    const name = card.dataset.name || '';
    const user = card.dataset.user || '';
    let statusMatch = castFilter.status === 'all'
      || (castFilter.status === 'active' && status !== 'eliminated')
      || (castFilter.status === 'jury' && card.dataset.jury === '1')
      || (castFilter.status === 'eliminated' && status === 'eliminated' && card.dataset.jury !== '1')
      || status === castFilter.status;
    if (castFilter.status === 'active' && status === 'eliminated') statusMatch = false;
    const gameMatch = castFilter.game === 'all' || game === castFilter.game;
    const textMatch = !q || name.includes(q) || user.includes(q);
    const visible = statusMatch && gameMatch && textMatch;
    card.style.display = visible ? '' : 'none';
    if (visible) shown += 1;
  });
  const empty = root.querySelector('#cast-empty');
  if (empty) empty.style.display = shown ? 'none' : '';
}

export function mountCast(root) {
  const gameSelect = root.querySelector('#cast-game');
  if (gameSelect) gameSelect.value = castFilter.game;

  applyCastFilter(root);

  root.querySelectorAll('#cast-status .filter-tab').forEach((button) => {
    button.addEventListener('click', () => {
      castFilter.status = button.dataset.status;
      root.querySelectorAll('#cast-status .filter-tab').forEach((b) => b.classList.toggle('is-active', b === button));
      applyCastFilter(root);
    });
  });

  gameSelect?.addEventListener('change', () => {
    castFilter.game = gameSelect.value;
    applyCastFilter(root);
  });

  const search = root.querySelector('#cast-search');
  search?.addEventListener('input', () => {
    castFilter.q = search.value;
    applyCastFilter(root);
  });

  // Small signs of life: a few portraits shift expression while the room is live.
  let ticks = 0;
  const interval = setInterval(() => {
    const cards = Array.from(root.querySelectorAll('.cast-card')).filter((c) => c.style.display !== 'none');
    if (!cards.length) return;
    const chosen = new Set();
    const shifts = Math.min(3, cards.length);
    for (let i = 0; i < shifts; i += 1) {
      let card = cards[Math.floor(Math.random() * cards.length)];
      let guard = 0;
      while (chosen.has(card) && guard < 20) {
        card = cards[Math.floor(Math.random() * cards.length)];
        guard += 1;
      }
      chosen.add(card);
      const img = card.querySelector('img');
      if (!img) continue;
      const pid = Number(img.dataset.pid);
      const participant = store.state.participants.find((p) => p.id === pid);
      if (!participant) continue;
      card.classList.add('is-shifting');
      setTimeout(() => {
        img.dataset.variant = String((Number(img.dataset.variant || 0) + 1) % Math.max(1, participant.sprites.length));
        img.src = spriteAt(participant, Number(img.dataset.variant));
        card.classList.remove('is-shifting');
      }, 210);
    }
    ticks += 1;
  }, 9000);

  return () => clearInterval(interval);
}

/* ------------------------------------------------------------------ */
/* Profile dossier                                                    */
/* ------------------------------------------------------------------ */

function relationshipRows(state, p) {
  const rels = (p.relationships || []).slice().sort((a, b) => Math.abs(b.score) - Math.abs(a.score));
  if (!rels.length) return '<div class="empty"><strong>No bonds recorded.</strong>The room has not decided yet.</div>';
  return rels.slice(0, 14).map((rel) => {
    const otherId = rel.a === p.id ? rel.b : rel.a;
    const other = state.participants.find((x) => x.id === otherId);
    if (!other) return '';
    const kind = rel.type === 'alliance' || rel.type === 'friendship' || rel.type === 'romantic'
      ? 'chip--gold'
      : rel.type === 'rivalry' || rel.type === 'distrust' ? 'chip--red' : 'chip--muted';
    return `<div class="relationship-row">
      ${avatar(other, 'avatar--sm')}
      <a class="relationship-row__name" href="#/participant/${other.id}">${esc(other.name)}</a>
      <span class="relationship-row__type">${chip(String(rel.type).toUpperCase(), kind)}</span>
      <span class="relationship-row__score" title="Score / trust">${rel.score > 0 ? '+' : ''}${rel.score} / ${rel.trust}</span>
    </div>`;
  }).join('');
}

function recentRoomMessages(state, p) {
  const typeById = new Map(state.conversations.map((c) => [c.id, c]));
  const messages = state.messages.filter((m) => m.sender_id === p.id).slice(-7).reverse();
  if (!messages.length) return '<div class="empty"><strong>Still listening.</strong>They have not spoken in the room yet.</div>';
  return messages.map((m) => {
    const conv = typeById.get(m.conversation_id);
    return `<div class="recent-message">
      ${avatar(p, 'avatar--sm')}
      <div>
        <div class="recent-message__meta">
          <span class="recent-message__name">${esc(p.name)}</span>
          ${chip(conv ? (conv.type === 'dm' ? 'PRIVATE' : conv.type === 'group' ? 'GROUP' : 'ATRIUM') : 'ROOM', conv && conv.type === 'dm' ? 'chip--red' : 'chip--muted')}
          <span class="recent-message__time">${relTime(m.created_at)}</span>
        </div>
        <div class="recent-message__text">${esc(m.content)}</div>
      </div>
    </div>`;
  }).join('');
}

function publicPosts(state, p) {
  const posts = state.posts.filter((post) => post.participant_id === p.id).slice(0, 4);
  if (!posts.length) return '<div class="empty"><strong>No posts.</strong>They are keeping their thoughts off the feed.</div>';
  return posts.map((post) => `<div class="recent-message">
    ${avatar(p, 'avatar--sm')}
    <div>
      <div class="recent-message__meta">
        <span class="recent-message__name">@${esc(p.username)}</span>
        <span class="recent-message__time">${relTime(post.created_at)}</span>
      </div>
      <div class="recent-message__text">${esc(post.content)}</div>
    </div>
  </div>`).join('');
}

export function renderProfile(state, params) {
  const p = state.participants.find((x) => x.id === Number(params.id));
  if (!p) {
    return `<div class="gate"><div class="gate__card"><div class="gate__icon">${icon('eye')}</div><div class="gate__title">No such dossier.</div><p class="gate__text">This contestant is not on the board. The experiment may have been reset.</p><a class="btn btn--red" href="#/participants">RETURN TO THE CAST</a></div></div>`;
  }
  const dead = p.status === 'eliminated';
  const star = state.top_skulled.some((x) => x.id === p.id) && !dead;
  const s = statusOf(p);
  const index = state.participants.findIndex((x) => x.id === p.id);
  const sprites = p.sprites || [];
  const pool = (state.jury && state.jury.pool) || [];
  const juryIndex = pool.findIndex((j) => j.id === p.id);
  const isJuror = juryIndex >= 0;
  const skullDisplay = p.skulls == null ? '—' : p.skulls;

  return `
  <div class="page-head">
    <div class="page-head__left">
      <div class="eyebrow">DOSSIER ${String(index + 1).padStart(2, '0')} / 30 · ${esc(GAME_SHORT[p.game] || p.game)}</div>
      <h1 class="page-title">${esc(p.name)}</h1>
      <p class="page-sub">${esc(p.title)} · @${esc(p.username)} · ${esc(p.pronouns)}${dead ? ` · dismissed in round ${p.eliminated_round || '—'}` : ''}</p>
    </div>
    <div class="page-head__aside">
      ${statusChip(p)}
      ${star ? '<span class="chip chip--red">STARFALLEN</span>' : ''}
      ${isJuror ? `<span class="chip chip--gold">JURY NUMBER ${juryIndex + 1}</span>` : ''}
      ${(state.jury && state.jury.finale && state.jury.finale.winner_id === p.id) ? '<span class="chip chip--gold">THE LAST NAME STANDING</span>' : ''}
      <a class="btn btn--sm" href="#/participants">${icon('arrow')} ALL CAST</a>
    </div>
  </div>

  <div class="profile-layout">
    <aside class="profile-dossier">
      <div class="profile-dossier__stage" id="profile-stage">
        <img id="profile-sprite" src="${esc(spriteFor(p))}" alt="${esc(p.name)}">
        <div class="profile-dossier__id">
          <div>
            <div class="profile-dossier__name">${esc(p.name)}</div>
            <div class="profile-dossier__user">@${esc(p.username)}</div>
          </div>
          <div class="profile-dossier__index">${esc(p.game.toUpperCase())}<br>${esc(p.mood.toUpperCase())}</div>
        </div>
        ${dead ? `<div class="profile-dossier__dead"><span>DISMISSED</span></div>` : ''}
      </div>
      <div class="profile-dossier__info">
        <div class="profile-dossier__title">${esc(p.title)}</div>
        <div class="profile-dossier__game">${esc(p.game)} · ${esc(p.pronouns)}</div>
        <div class="profile-dossier__quote">“${esc(p.quote)}”</div>
        ${sprites.length > 1 ? `<div class="profile-dossier__emotion" id="emotion-row">
          <button type="button" class="is-active" data-variant="0">CALM</button>
          <button type="button" data-variant="1">WARM</button>
          <button type="button" data-variant="2">SHARP</button>
          <button type="button" data-variant="3">BREAK</button>
        </div>` : ''}
      </div>
      <div class="profile-dossier__stats">
        <div class="profile-dossier__stat"><b>${p.reputation}</b><span>REPUTATION</span></div>
        <div class="profile-dossier__stat"><b>${skullDisplay}</b><span>${p.skulls == null ? 'SKULLS SEALED' : 'SKULLS'}</span></div>
        <div class="profile-dossier__stat"><b>${Math.round((p.sociability || 0) * 100)}</b><span>SOCIABILITY</span></div>
        <div class="profile-dossier__stat"><b>${Math.round((p.activity_rate || 0) * 100)}</b><span>ACTIVITY</span></div>
      </div>
    </aside>

    <div class="profile-main">
      <section class="panel profile-section">
        <div class="profile-section__title">THE PERSON</div>
        <p class="profile-copy">${esc(p.personality)}</p>
        <p class="profile-copy" style="margin-top:14px"><strong style="color:#c9ced8">History.</strong> ${esc(p.history)}</p>
        <div class="profile-columns" style="margin-top:18px">
          <div class="kv" style="grid-template-columns:1fr;border:0;padding:0"><span class="kv__k">GOAL</span><span class="kv__v">${esc(p.goal)}</span></div>
          <div class="kv" style="grid-template-columns:1fr;border:0;padding:0"><span class="kv__k">SOCIAL PATTERN</span><span class="kv__v">${esc(p.social_prefs)}</span></div>
        </div>
      </section>

      <section class="panel profile-section">
        <div class="profile-section__title">SIGNALS</div>
        <div class="profile-columns">
          <div>
            <div class="kv__k" style="margin-bottom:8px">TRAITS</div>
            <div class="tags">${p.traits.map((t) => `<span class="tag">${esc(t)}</span>`).join('')}</div>
            <div class="kv__k" style="margin:16px 0 8px">INTERESTS</div>
            <div class="tags">${p.interests.map((t) => `<span class="tag">${esc(t)}</span>`).join('')}</div>
          </div>
          <div>
            <div class="kv__k" style="margin-bottom:8px">STRENGTHS</div>
            <div class="profile-list profile-list--positive">${p.strengths.map((t) => `<div class="profile-list__item">${esc(t)}</div>`).join('')}</div>
            <div class="kv__k" style="margin:16px 0 8px">WEAKNESSES</div>
            <div class="profile-list profile-list--negative">${p.weaknesses.map((t) => `<div class="profile-list__item">${esc(t)}</div>`).join('')}</div>
          </div>
        </div>
      </section>

      <section class="panel profile-section">
        <div class="profile-section__title">RELATIONSHIP READOUT</div>
        <div class="relationship-section__two">
          <div>${relationshipRows(state, p)}</div>
          <div>
            <div class="kv" style="grid-template-columns:1fr"><span class="kv__k">CURRENT MOOD</span><span class="kv__v">${esc(moodLabel(p.mood))}</span></div>
            <div class="kv" style="grid-template-columns:1fr"><span class="kv__k">DOING RIGHT NOW</span><span class="kv__v">${esc(p.activity || 'watching the room')}</span></div>
            <div class="kv" style="grid-template-columns:1fr"><span class="kv__k">PRESENCE</span><span class="kv__v">${esc(s.label)}</span></div>
            <div class="kv" style="grid-template-columns:1fr"><span class="kv__k">STRATEGY</span><span class="kv__v">${store.host ? esc(titleCase(p.strategy || '—')) : 'CLASSIFIED'}</span></div>
          </div>
        </div>
      </section>

      <div class="profile-columns">
        <section class="panel profile-section">
          <div class="profile-section__title">IN THE ROOM</div>
          ${recentRoomMessages(state, p)}
        </section>
        <section class="panel profile-section">
          <div class="profile-section__title">FROM THE FEED</div>
          ${publicPosts(state, p)}
        </section>
      </div>

      <section class="panel profile-section private-dossier">
        <div class="profile-section__title">PRIVATE DOSSIER · HOST ONLY</div>
        <div id="private-dossier-slot">
          <div class="private-lock">${icon('lock')} HOST CLEARANCE REQUIRED. PRIVATE THOUGHTS, MEMORIES, VOTES AND AI TELEMETRY ARE SEALED.</div>
        </div>
      </section>

      <section class="panel profile-section">
        <div class="profile-section__title">THE BOARD</div>
        <div class="profile-columns">
          <div class="kv" style="grid-template-columns:1fr"><span class="kv__k">SKULLS THIS ROUND</span><span class="kv__v">${skullDisplay}</span></div>
          <div class="kv" style="grid-template-columns:1fr"><span class="kv__k">STATUS</span><span class="kv__v">${state.jury && state.jury.finale && state.jury.finale.winner_id === p.id ? 'Winner · the last name standing' : isJuror ? `Jury number ${juryIndex + 1}` : dead ? `Dismissed in round ${p.eliminated_round || '—'}` : 'Still eligible for dismissal'}</span></div>
        </div>
      </section>
    </div>
  </div>`;
}

export function mountProfile(root, state, params) {
  const p = state.participants.find((x) => x.id === Number(params.id));
  if (!p) return undefined;

  root.querySelectorAll('#emotion-row button').forEach((button) => {
    button.addEventListener('click', () => {
      const stage = root.querySelector('#profile-stage');
      const img = root.querySelector('#profile-sprite');
      if (!img) return;
      root.querySelectorAll('#emotion-row button').forEach((b) => b.classList.toggle('is-active', b === button));
      stage?.classList.add('is-switching');
      setTimeout(() => {
        img.src = spriteAt(p, Number(button.dataset.variant || 0));
        stage?.classList.remove('is-switching');
      }, 180);
    });
  });

  const slot = root.querySelector('#private-dossier-slot');
  if (!slot) return undefined;

  if (!store.host) {
    slot.innerHTML = `<div class="private-lock">${icon('lock')} OBSERVER VIEW. THE HOST CAN SEE THIS CONTESTANT'S PRIVATE THOUGHTS, MEMORIES, INDIVIDUAL VOTES AND AI TELEMETRY. <a href="#/login" style="color:#d8a6a6">ENTER HOST CODE</a></div>`;
    return undefined;
  }

  slot.innerHTML = `<div class="loading-line" style="margin:4px 0 14px"></div><div class="dim mono" style="font-size:8px;letter-spacing:.1em">DECRYPTING PRIVATE DOSSIER…</div>`;

  let cancelled = false;
  store.dossier(p.id).then((data) => {
    if (cancelled || !slot.isConnected) return;
    const thoughts = (data.thoughts || []).slice(0, 8);
    const memories = (data.memories || []).slice(0, 12);
    const votes = (data.votes || []).slice(0, 16);
    const logs = (data.ai_log || []).slice(0, 8);
    slot.innerHTML = `
      <div class="observer-note host-note" style="margin-bottom:14px">${icon('admin')} DECRYPTED. THIS MATERIAL IS NEVER SENT TO OBSERVERS.</div>
      <div class="private-thread__msg" style="margin-bottom:16px">
        <div class="private-thread__meta"><span class="private-thread__name">CURRENT PRIVATE THOUGHT</span><span class="private-thread__time">live</span></div>
        <div class="private-thread__text" style="font:italic 400 17px/1.55 var(--serif);color:#d8c3c3">${esc(p.private_thought || 'The thought is being withheld.')}</div>
      </div>
      <div class="profile-columns">
        <div>
          <div class="kv__k" style="margin-bottom:6px">RECENT THOUGHTS</div>
          ${thoughts.length ? thoughts.map((t) => `<div class="thought"><div class="thought__meta"><span>${esc(moodLabel(t.mood))}</span><span style="margin-left:auto">${relTime(t.created_at)}</span></div><div class="thought__text">${esc(t.content)}</div></div>`).join('') : '<div class="empty">No thoughts recorded.</div>'}
        </div>
        <div>
          <div class="kv__k" style="margin-bottom:6px">MEMORY INDEX</div>
          ${memories.length ? memories.map((m) => `<div class="memory"><span class="memory__importance">${'●'.repeat(Math.min(5, Math.max(1, m.importance || 1)))}</span><span>${esc(m.content)}<br><span class="dim" style="font-size:7px;letter-spacing:.08em">${esc((m.kind || '').toUpperCase())} · ${relTime(m.created_at)}</span></span></div>`).join('') : '<div class="empty">No memories yet.</div>'}
        </div>
      </div>
      <div class="hairline"></div>
      <div class="kv__k" style="margin-bottom:6px">VOTE RECORD</div>
      ${votes.length ? `<table class="vote-table"><thead><tr><th>ROUND</th><th>TARGET</th><th>KIND</th><th>WHEN</th></tr></thead><tbody>${votes.map((v) => `<tr><td>${v.round_number}</td><td>${esc(v.target_name)}</td><td>${esc(v.kind)}</td><td>${relTime(v.created_at)}</td></tr>`).join('')}</tbody></table>` : '<div class="empty">No votes placed.</div>'}
      <div class="hairline"></div>
      <div class="kv__k" style="margin-bottom:6px">AI TELEMETRY</div>
      <div class="ai-log">${logs.length ? logs.map((l) => `<div class="ai-log__item"><div class="ai-log__meta"><span class="ai-log__mode ${l.mode === 'AI' ? 'is-ai' : ''}">${esc(l.mode)}</span><span>${esc(l.action)}</span><span style="margin-left:auto">${relTime(l.created_at)}</span></div><div class="ai-log__text">${esc(l.content)}</div></div>`).join('') : '<div class="dim mono" style="font-size:8px">No AI calls logged. The persona simulation is writing this contestant.</div>'}</div>`;
  }).catch((error) => {
    if (cancelled || !slot.isConnected) return;
    slot.innerHTML = `<div class="private-lock">${icon('ban')} ${esc(error.message)}</div>`;
  });

  return () => { cancelled = true; };
}

/* Combined entry used by the router. */
export function render(state, params) {
  return params && params.id ? renderProfile(state, params) : renderCast(state);
}

export function mount(root, state, params) {
  return params && params.id ? mountProfile(root, state, params) : mountCast(root);
}
