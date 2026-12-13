/* THE EXPERIMENT — home / live venue board. */

import {
  icon, esc, relTime, clockTime, phaseLabel, experimentState, avatar, skulls, statusChip, spriteFor,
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
    const skullText = p.skulls == null ? 'skulls sealed' : `${p.skulls} skulls`;
    return `<a href="#/participant/${p.id}" aria-label="${esc(p.name)}">
      <g class="arena__dot ${eliminated ? 'is-elim' : ''} ${star ? 'is-star' : ''}">
        <title>${esc(p.name)} — ${esc(p.mood)} — ${esc(skullText)}</title>
        <circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${star ? 4.6 : 3.6}" fill="${color}"/>
        <text x="${x.toFixed(1)}" y="${labelY.toFixed(1)}" text-anchor="middle">${first}</text>
      </g>
    </a>`;
  }).join('');

  return `
    <svg class="arena__svg" viewBox="0 0 560 424" role="img" aria-label="The contestants arranged around the board">
      <ellipse class="arena__ring" cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}"/>
      <ellipse class="arena__ring arena__ring--dash" cx="${cx}" ry="${ry - 34}" rx="${rx - 38}" cy="${cy}"/>
      ${spokes}
      ${dots}
      <text class="arena__center-label" x="${cx}" y="${cy - 18}" text-anchor="middle">ROUND ${String(state.experiment.round_number || 1).padStart(2, '0')} · ${phaseLabel(state.experiment.phase)}</text>
      <text class="arena__center-title" x="${cx}" y="${cy + 12}" text-anchor="middle">THE BOARD</text>
      <text class="arena__center-label" x="${cx}" y="${cy + 31}" text-anchor="middle">${state.stats.active} ACTIVE · ${(state.jury && state.jury.pool ? state.jury.pool.length : state.stats.jury)} JURY · ${state.stats.eliminated} DISMISSED</text>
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

/* ---------------- Venue board ---------------- */

function portraitFrame(p, rank, note = '') {
  if (!p) {
    return `<div class="venue-frame is-empty">
      <div class="venue-frame__disc"><span>?</span></div>
      <div class="venue-frame__name">UNNAMED</div>
    </div>`;
  }
  const skullCount = note || (p.skulls == null ? 'SEALED' : `${p.skulls} SKULLS`);
  return `<a class="venue-frame ${note ? 'is-final' : ''}" href="#/participant/${p.id}">
    <div class="venue-frame__disc"><img src="${esc(spriteFor(p))}" alt="${esc(p.name)}" loading="lazy"></div>
    <div class="venue-frame__rank">${String(rank).padStart(2, '0')}</div>
    <div class="venue-frame__name">${esc(p.name)}</div>
    <div class="venue-frame__count">${note ? icon('gavel') : icon('skull')} ${skullCount}</div>
  </a>`;
}

function latestDismissal(state) {
  return (state.rounds || []).find((r) => r.dismissed_name);
}

function venueBoard(state) {
  const exp = state.experiment || {};
  const top = (state.top_skulled || []).slice(0, 3).map((t) => state.participants.find((p) => p.id === t.id) || t);
  const jury = state.jury || {};
  const venue = state.venue;
  const dilemma = state.active_dilemma;
  const finale = jury.finale;
  const round = String(exp.round_number || 1).padStart(2, '0');
  const dismissal = latestDismissal(state);
  const isJury = jury.active || exp.status === 'jury';
  let framePeople = top;
  let frameNotes = ['', '', ''];
  let framesLabel = 'TOP 3 SKULLED';
  if (finale) {
    const winner = state.participants.find((p) => p.id === finale.winner_id) || { id: finale.winner_id, name: finale.winner_name };
    const loser = state.participants.find((p) => p.id === finale.loser_id) || { id: finale.loser_id, name: finale.loser_name };
    framePeople = [winner, loser];
    frameNotes = ['THE LAST NAME STANDING', 'DISMISSED BY THE JURY', ''];
    framesLabel = 'THE FINAL TWO';
  }
  const frames = [0, 1, 2].map((i) => portraitFrame(framePeople[i], i + 1, frameNotes[i])).join('');

  let screen;
  if (finale) {
    screen = `
      <div class="screen-card screen-card--gold">
        <div class="screen-card__tag"><span class="bk">[</span>THE LAST NAME STANDING<span class="bk">]</span></div>
        <div class="screen-card__big">${esc(finale.winner_name || '—')}</div>
        <div class="screen-card__sub">THE JURY HAS SPOKEN · ${esc(finale.loser_name || '')} DISMISSED</div>
      </div>`;
  } else if (jury.active && jury.final_two) {
    const names = (jury.final_two.finalists || []).map((f) => f.name).join(' · ');
    screen = `
      <div class="screen-card screen-card--gold">
        <div class="screen-card__tag"><span class="bk">[</span>THE FINAL TWO<span class="bk">]</span></div>
        <div class="screen-card__big">${esc(names || '—')}</div>
        <div class="screen-card__sub">THE JURY CASTS ONE SKULL EACH</div>
      </div>`;
  } else if (venue) {
    screen = `
      <div class="screen-card screen-card--live">
        <div class="screen-card__tag"><span class="bk">[</span>LIVE EVENT · SEVERITY ${Number(venue.severity) || 2}<span class="bk">]</span></div>
        <div class="screen-card__big">${esc(venue.title || 'THE VENUE')}</div>
        <div class="screen-card__sub">${esc(venue.description || '')}</div>
      </div>`;
  } else if (dilemma) {
    screen = `
      <div class="screen-card screen-card--dilemma">
        <div class="screen-card__tag"><span class="bk">[</span>DILEMMA<span class="bk">]</span></div>
        <div class="screen-card__big">${esc(dilemma.title || 'THE VENUE MUST DECIDE')}</div>
        <div class="screen-card__sub">${esc(dilemma.prompt || dilemma.description || '')}</div>
      </div>`;
  } else if (isJury) {
    const last = jury.pool && jury.pool.length ? jury.pool.slice(-1)[0] : null;
    screen = `
      <div class="screen-card screen-card--jury">
        <div class="screen-card__tag"><span class="bk">[</span>THE JURY<span class="bk">]</span> <span class="bk">[</span>ROUND ${round}<span class="bk">]</span></div>
        <div class="screen-card__big">${last ? esc(last.name) : 'NINE REMAIN'}</div>
        <div class="screen-card__sub">${last ? `JURY NUMBER ${jury.pool.length}` : 'THE LIGHTS STAY YELLOW'}</div>
      </div>`;
  } else if (dismissal) {
    const tc = clockTime(dismissal.completed_at) || '00:00';
    screen = `
      <div class="screen-card screen-card--dismissed">
        <div class="screen-card__tag screen-card__tag--red"><span class="bk">[</span>DISMISSED<span class="bk">]</span></div>
        <div class="screen-card__tag"><span class="bk">[</span>ROUND ${String(dismissal.number || 1).padStart(2, '0')}<span class="bk">]</span></div>
        <div class="screen-card__big">${esc(dismissal.dismissed_name)}</div>
        <div class="screen-card__tc"><span class="bk">[</span>${tc}<span class="bk">]</span></div>
      </div>`;
  } else {
    screen = `
      <div class="screen-card">
        <div class="screen-card__tag"><span class="bk">[</span>ROUND ${round}<span class="bk">]</span></div>
        <div class="screen-card__big">THE BOARD</div>
        <div class="screen-card__sub">${esc(exp.current_challenge || 'THE FIRST ROUND')}</div>
      </div>`;
  }

  return `
  <section class="venue">
    <div class="venue__marquee"><span class="bk">[</span>ROUND ${round}<span class="bk">]</span></div>
    <div class="venue__body">
      <div class="venue__frames">${frames}</div>
      <div class="venue__frames-label"><span class="bk">[</span>${framesLabel}<span class="bk">]</span></div>
      <div class="venue__screen ${isJury ? 'is-yellow' : ''}">${screen}</div>
    </div>
    <div class="venue__lights">
      ${Array.from({ length: 16 }).map(() => `<span class="venue__light ${isJury ? 'is-yellow' : exp.voting_open ? 'is-red' : ''}"></span>`).join('')}
    </div>
  </section>`;
}

function keyTiles(state) {
  const keys = state.keys || [];
  if (!keys.length) {
    return `<div class="empty" style="padding:16px 10px"><strong>No key on the board.</strong>Keys surface at random. The top three always know when.</div>`;
  }
  return `<div class="key-grid">${keys.map((k) => {
    const status = k.status === 'on_board' ? 'ON THE BOARD' : k.status === 'held' ? 'CLAIMED · HIDDEN' : k.status === 'used' ? 'USED' : 'EXPIRED';
    return `<div class="key-tile ${k.status === 'used' ? 'is-used' : ''}">
      <span class="key-tile__icon">${icon('key')}</span>
      <div class="key-tile__body">
        <div class="key-tile__loc">${esc(k.location || 'UNKNOWN')}</div>
        <div class="key-tile__status">${esc(status)}</div>
        ${k.used_on_name ? `<div class="key-tile__safe">${esc(k.used_on_name)} IS SAFE</div>` : ''}
        ${k.holder_name ? `<div class="key-tile__holder">HOLDER · ${esc(k.holder_name)}</div>` : ''}
      </div>
    </div>`;
  }).join('')}</div>`;
}

function juryStrip(state) {
  const jury = state.jury || {};
  if (!jury.active && !(jury.pool && jury.pool.length) && !jury.finale) return '';
  const pool = jury.pool || [];
  return `
    <div class="jury-strip">
      <div class="jury-strip__label">${icon('gavel')} THE JURY · ${pool.length} SEATED</div>
      <div class="jury-strip__names">
        ${pool.length ? pool.map((j, i) => `<a class="jury-seat" href="#/participant/${j.id}"><span>${String(i + 1).padStart(2, '0')}</span>${esc(j.name)}</a>`).join('') : '<span class="dim mono" style="font-size:8px;letter-spacing:.1em">THE LIGHTS ARE YELLOW. NO NAME SEATED YET.</span>'}
      </div>
      ${jury.finale ? `<div class="jury-strip__result">WINNER · ${esc(jury.finale.winner_name)}</div>` : ''}
    </div>`;
}

function boardRows(people) {
  if (!people.length) return '';
  const max = Math.max(1, ...people.map((p) => p.skulls || 0));
  return people.map((p, i) => `
    <div class="board-top">
      <span class="board-top__rank">${i + 1}</span>
      <span class="board-top__name">${esc(p.name)}</span>
      <span class="board-top__skulls">${p.skulls == null ? `${icon('eyeoff')} SEALED` : `${icon('skull')} ${p.skulls}`}</span>
    </div>
    <div class="board-top__bar"><span style="width:${p.skulls == null ? 100 : Math.max(4, ((p.skulls || 0) / max) * 100)}%;${p.skulls == null ? 'opacity:.25' : ''}"></span></div>`).join('');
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
  ${venueBoard(state)}

  <div class="home-grid home-grid--venue">
    <div class="panel">
      <div class="panel__head"><span class="panel__title">CURRENT CHALLENGE</span><span class="panel__meta">R${String(exp.round_number || 1).padStart(2, '0')}</span></div>
      <div class="panel__body">
        <div class="challenge-num">R${String(exp.round_number || 1).padStart(2, '0')}</div>
        <h3 class="venue-challenge">${esc(exp.current_challenge || 'THE GLASS ATRIUM')}</h3>
        <p class="profile-copy">${esc(exp.challenge_description || 'The room is still deciding what this round means.')}</p>
        <div class="row wrap" style="margin-top:16px">
          <a class="btn btn--red btn--sm" href="#/participants">ENTER THE CAST ${icon('arrow')}</a>
          ${store.host ? '<a class="btn btn--ghost btn--sm" href="#/control">CONTROL THE ROUND</a>' : '<button class="btn btn--ghost btn--sm" type="button" id="home-rules-2">HOW IT WORKS</button>'}
          <a class="btn btn--ghost btn--sm" href="#/camera">${icon('camera')} CAMERA MODE</a>
        </div>
      </div>
    </div>

    <div class="panel">
      <div class="panel__head"><span class="panel__title">SAFETY KEYS</span><span class="panel__meta">${(state.keys || []).filter((k) => k.status === 'on_board').length} ON THE BOARD</span></div>
      <div class="panel__body" style="padding-top:8px">${keyTiles(state)}</div>
    </div>

    <div class="panel">
      <div class="panel__head"><span class="panel__title">SKULL BOARD</span><a class="section-link" href="#/voting">FULL BOARD</a></div>
      <div class="panel__body" style="padding-top:10px">
        ${topThree.length ? boardRows(topThree) : '<div class="empty" style="padding:16px 10px"><strong>No skulls yet.</strong>The board opens when voting begins.</div>'}
        <div class="row row--between" style="margin-top:13px">
          <span class="dim mono" style="font-size:7px;letter-spacing:.1em">TOP 3 BECOME STARFALLEN</span>
          <span class="chip chip--red">${topThree.length ? 'BOARD OPEN' : 'NO VOTES'}</span>
        </div>
      </div>
    </div>
  </div>

  ${juryStrip(state)}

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
