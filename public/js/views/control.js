/* THE EXPERIMENT — host control room. */

import {
  icon, esc, relTime, phaseLabel, experimentState, avatar, statusChip, moodLabel,
  chip, toast, openModal, closeModal,
} from '../ui.js';
import { store } from '../store.js';

function gate() {
  return `
    <div class="page-head">
      <div class="page-head__left">
        <div class="eyebrow">HOST CLEARANCE</div>
        <h1 class="page-title">Experiment <em>Control.</em></h1>
        <p class="page-sub">The control room is sealed behind the four-letter host code. Observers can watch the room; only the host can move the board.</p>
      </div>
    </div>
    <div class="gate">
      <div class="gate__card">
        <div class="gate__icon">${icon('lock')}</div>
        <div class="gate__title">Clearance required.</div>
        <p class="gate__text">Announcements, challenges, twists, voting, dismissals and the tiebreaker are controlled from here. Enter the host code to take the board.</p>
        <a class="btn btn--red" href="#/login">${icon('lock')} ENTER HOST CODE</a>
        <div class="login__back"><a class="section-link" href="#/home">RETURN TO THE ROOM</a></div>
      </div>
    </div>`;
}

function confirmModal({ title, body, confirmLabel, danger = true, onConfirm }) {
  openModal({
    eyebrow: 'CONFIRM ACTION',
    title,
    body: `<p class="profile-copy">${body}</p>`,
    foot: `<button class="btn btn--sm" type="button" id="confirm-cancel">CANCEL</button><button class="btn btn--sm ${danger ? 'btn--danger' : ''}" type="button" id="confirm-ok">${esc(confirmLabel)}</button>`,
    onMount(backdrop) {
      backdrop.querySelector('#confirm-cancel').addEventListener('click', closeModal);
      backdrop.querySelector('#confirm-ok').addEventListener('click', async () => {
        closeModal();
        await onConfirm();
      });
    },
  });
}

function skullBoard(state) {
  const people = state.top_skulled;
  const max = Math.max(1, ...people.map((p) => p.skulls || 0));
  if (!people.length) return '<div class="empty" style="padding:18px">No skulls on the board yet.</div>';
  return `<div class="skull-board">${people.map((p, i) => `
    <div class="skull-row">
      <span class="skull-row__rank">${i + 1}</span>
      <div><a class="skull-row__name" href="#/participant/${p.id}">${esc(p.name)}</a><div class="skull-row__bar"><span style="width:${Math.max(3, ((p.skulls || 0) / max) * 100)}%"></span></div></div>
      <span class="skull-row__count">${p.skulls}</span>
    </div>`).join('')}</div>`;
}

function tiePanel(state) {
  const tie = state.experiment.tiebreaker;
  if (!tie) {
    return `<div class="empty" style="padding:24px"><strong>No tiebreaker pending.</strong>Even-numbered rounds call the cards when three starfallen are named.</div>`;
  }
  const nominees = tie.nominees || [];
  return `
    <div class="tie-breaker-stage" id="control-tie-stage">
      ${nominees.map((nominee) => `<div class="tie-card ${tie.resolved ? (tie.red_id === nominee.id ? 'is-red' : 'is-black') : ''} ${tie.resolved && tie.dismissed_id === nominee.id ? 'is-dismissed' : ''}">
        <div class="tie-card__name">${esc(nominee.name)}</div>
        <div class="tie-card__by">NOMINATED BY ${esc((nominee.nominated_by || '').toUpperCase())}</div>
      </div>`).join('')}
    </div>
    <div class="row wrap" style="margin-top:12px">
      ${tie.resolved ? `<span class="chip chip--red">RED · ${esc(tie.dismissed_name || '')} DISMISSED</span><span class="chip chip--muted">BLACK · SURVIVES</span>` : `<span class="chip chip--red">PENDING</span><button class="btn btn--red btn--sm" type="button" id="control-run-tiebreaker">${icon('dice')} RUN TIEBREAKER</button>`}
    </div>`;
}

function eventList(state) {
  return (state.events || []).slice(0, 12).map((event) => `
    <div class="event-row">
      <div class="event-row__body">
        <div class="event-row__title">${esc(event.title)}</div>
        <div class="event-row__desc">${esc(event.description || '')}</div>
        <div class="event-row__meta">${esc((event.type || '').toUpperCase())} · ROUND ${event.round_number || 1} · ${relTime(event.created_at)}</div>
      </div>
      <button class="btn btn--sm event-row__toggle" type="button" data-toggle-event="${event.id}" data-active="${event.active ? 1 : 0}">${event.active ? 'END' : 'RESTART'}</button>
    </div>`).join('');
}

function keyControl(state) {
  const keys = state.keys || [];
  const people = state.participants.filter((p) => p.status === 'active' || p.status === 'jury');
  const rows = keys.map((k) => {
    const status = k.status === 'on_board' ? 'ON THE BOARD' : k.status === 'held' ? 'HELD' : k.status === 'used' ? 'USED' : 'EXPIRED';
    return `<div class="key-tile key-tile--host ${k.status === 'used' ? 'is-used' : ''}">
      <span class="key-tile__icon">${icon('key')}</span>
      <div class="key-tile__body">
        <div class="key-tile__loc">${esc(k.location || '')}</div>
        <div class="key-tile__status">${status}${k.holder_name ? ` · ${esc(k.holder_name)}` : ''}</div>
        ${k.used_on_name ? `<div class="key-tile__safe">${esc(k.used_on_name)} IS SAFE</div>` : ''}
      </div>
      ${k.status === 'held' ? `<form class="key-tile__give" data-key-give="${k.id}">
        <select class="select" name="target" style="padding:6px 24px 6px 8px;font-size:7px">
          ${people.map((p) => `<option value="${p.id}">${esc(p.name)}</option>`).join('')}
        </select>
        <button class="btn btn--sm" type="submit">GIVE</button>
      </form>` : ''}
    </div>`;
  }).join('');
  return `
    <div class="control-card__title">SAFETY KEYS <span>TOP 3 KNOW THE TIMING</span></div>
    <div class="row wrap" style="margin-bottom:12px">
      <button class="btn btn--red btn--sm" type="button" id="btn-spawn-key">${icon('key')} SEED A KEY</button>
      <span class="dim mono" style="font-size:7px;letter-spacing:.1em">HOLDERS STAY SECRET UNTIL THE ROUND CLOSES</span>
    </div>
    ${keys.length ? `<div class="key-grid">${rows}</div>` : '<div class="empty" style="padding:14px">No key on the board. Keys surface at random; the top three always know when.</div>'}
  `;
}

function crisisPanel(state) {
  return `
    <div class="control-card__title">CRISIS <span>SEVERITY 3 · THE WORST TWISTS</span></div>
    <div class="row wrap" style="margin-bottom:10px">
      <button class="btn btn--danger btn--sm" type="button" id="btn-crisis-random">${icon('bolt')} RELEASE A CRISIS</button>
      <span class="dim mono" style="font-size:7px;letter-spacing:.1em">DRAWS THE ROOM TOWARD DISMISSAL</span>
    </div>
    <div class="field"><label for="crisis-title">TITLE</label><input class="input" id="crisis-title" maxlength="100" placeholder="THE ROOM SHRINKS" autocomplete="off"></div>
    <div class="field"><label for="crisis-desc">DESCRIPTION</label><textarea class="textarea" id="crisis-desc" maxlength="1000" placeholder="What does the crisis force?"></textarea></div>
    <div class="form-actions"><button class="btn btn--danger btn--sm" type="button" id="btn-crisis-custom">${icon('bolt')} TRIGGER CRISIS</button></div>
  `;
}

function dilemmaPanel(state) {
  const active = state.active_dilemma;
  const current = active ? `
    <div class="dilemma-active">
      <div class="dilemma-active__title">${esc(active.title || 'ACTIVE DILEMMA')}</div>
      <div class="dilemma-active__prompt">${esc(active.prompt || 'The venue must decide together.')}</div>
      <div class="row wrap" style="margin-top:10px">
        <button class="btn btn--sm btn--red" type="button" id="btn-dilemma-pass">THE VENUE HELD</button>
        <button class="btn btn--sm" type="button" id="btn-dilemma-fail">THE VENUE FAILED</button>
      </div>
    </div>` : '<div class="dim mono" style="font-size:8px;letter-spacing:.1em;margin-bottom:10px">NO DILEMMA OPEN. THE VENUE MUST COOPERATE OR SUFFER THE CONSEQUENCE.</div>';
  return `
    <div class="control-card__title">DILEMMA <span>THE VENUE MUST COOPERATE</span></div>
    ${current}
    <div class="row wrap" style="margin-bottom:10px">
      <button class="btn btn--gold btn--sm" type="button" id="btn-dilemma-random">${icon('dice')} OPEN A DILEMMA</button>
    </div>
    <div class="field"><label for="dilemma-title">TITLE</label><input class="input" id="dilemma-title" maxlength="100" placeholder="THE SHARED KEY" autocomplete="off"></div>
    <div class="field"><label for="dilemma-desc">DESCRIPTION</label><textarea class="textarea" id="dilemma-desc" maxlength="1000" placeholder="What must the venue agree to?"></textarea></div>
    <div class="field"><label for="dilemma-prompt">PROMPT</label><input class="input" id="dilemma-prompt" maxlength="200" placeholder="Agree on one holder or everyone takes a skull." autocomplete="off"></div>
    <div class="form-actions"><button class="btn btn--gold btn--sm" type="button" id="btn-dilemma-custom">${icon('gavel')} OPEN CUSTOM DILEMMA</button></div>
  `;
}

function cameraPanel(state) {
  const cam = state.camera || {};
  const meta = cam.meta || {};
  const drone = cam.drone || {};
  const missions = (cam.missions || []).filter((m) => m.status !== 'completed').slice(0, 5);
  const locations = cam.locations || [];
  return `
    <div class="control-card__title">CAMERA & MISSIONS <span>${meta.enabled ? 'LIVE' : 'STANDBY'}</span></div>
    <div class="row wrap" style="margin-bottom:12px">
      <button class="btn btn--sm ${meta.enabled ? 'btn--gold' : 'btn--red'}" type="button" id="ctrl-cam-toggle">${icon('camera')} ${meta.enabled ? 'RELEASE CAMERA' : 'ENGAGE CAMERA'}</button>
      <a class="btn btn--sm" href="#/camera">${icon('eye')} OPEN CAMERA MODE</a>
    </div>
    <div class="kv__k" style="margin-bottom:8px">DRONE POSITION · ${esc(drone.location || meta.location || 'THE ATRIUM')}</div>
    <div class="row wrap" style="margin-bottom:12px">
      ${locations.slice(0, 6).map((loc) => `<button class="btn btn--ghost btn--sm ${((drone.location || meta.location) === loc) ? 'is-active' : ''}" type="button" data-ctrl-drone="${esc(loc)}">${esc(loc)}</button>`).join('')}
    </div>
    <div class="kv__k" style="margin-bottom:8px">OPEN MISSIONS</div>
    ${missions.length ? missions.map((m) => `<div class="mission-row">
      <span class="mission-row__kind">${esc((m.kind || '').toUpperCase())}</span>
      <div class="mission-row__body"><div class="mission-row__title">${esc(m.title)}</div><div class="mission-row__desc">${esc(m.description || '')}</div></div>
      <button class="btn btn--sm" type="button" data-ctrl-mission="${m.id}">${icon('clapper')} SHOT</button>
    </div>`).join('') : '<div class="dim mono" style="font-size:8px">No open missions.</div>'}
  `;
}

function juryPanel(state) {
  const jury = state.jury || {};
  const exp = state.experiment || {};
  if (!jury.active && exp.status !== 'jury' && !jury.finale) return '';
  const pool = jury.pool || [];
  return `
    <div class="panel control-card" style="border-color:rgba(216,178,90,.35);margin-bottom:18px">
      <div class="control-card__title">THE JURY <span>YELLOW LIGHT</span></div>
      <div class="row wrap" style="margin-bottom:12px">
        <span class="chip chip--gold">${pool.length} SEATED</span>
        <span class="chip">${state.stats.active} REMAIN</span>
        ${jury.final_two ? '<span class="chip chip--gold">FINAL TWO SET</span>' : ''}
      </div>
      <div class="jury-strip__names" style="margin-bottom:12px">
        ${pool.length ? pool.map((j, i) => `<a class="jury-seat" href="#/participant/${j.id}"><span>${String(i + 1).padStart(2, '0')}</span>${esc(j.name)}</a>`).join('') : '<span class="dim mono" style="font-size:8px">No name seated yet.</span>'}
      </div>
      <div class="row wrap">
        <button class="btn btn--sm ${exp.voting_open ? 'btn--ghost' : 'btn--red'}" type="button" id="btn-jury-vote">${icon('skull')} ${exp.voting_open ? 'CLOSE JURY VOTE' : 'OPEN JURY VOTE'}</button>
        ${jury.final_two || state.stats.active <= 2 ? `<button class="btn btn--sm btn--gold" type="button" id="btn-run-finale">${icon('gavel')} RUN THE FINALE</button>` : ''}
      </div>
      ${jury.finale ? `<div class="jury-finale">
        <div class="kv__k">WINNER</div>
        <div class="jury-finale__name">${esc(jury.finale.winner_name)}</div>
        <div class="dim mono" style="font-size:8px;letter-spacing:.1em">${esc(jury.finale.loser_name)} WAS DISMISSED BY THE JURY</div>
      </div>` : ''}
    </div>`;
}


function roster(state) {
  const people = state.participants.filter((p) => p.status !== 'eliminated');
  return `<table class="roster-table"><thead><tr><th>CONTESTANT</th><th>STATUS</th><th>MOOD</th><th>REP</th><th>SKULLS</th><th></th></tr></thead><tbody>
    ${people.map((p) => `<tr>
      <td><div class="roster-table__person">${avatar(p, 'avatar--sm')}<div><a class="roster-table__name" href="#/participant/${p.id}">${esc(p.name)}</a><div class="roster-table__user">@${esc(p.username)}</div></div></div></td>
      <td>${statusChip(p)}</td>
      <td>${esc(moodLabel(p.mood))}</td>
      <td>${p.reputation}</td>
      <td>${p.skulls}</td>
      <td><div class="roster-actions"><a class="btn btn--sm" href="#/participant/${p.id}">DOSSIER</a><button class="btn btn--sm btn--danger" type="button" data-eliminate="${p.id}" data-name="${esc(p.name)}">DISMISS</button></div></td>
    </tr>`).join('')}
  </tbody></table>`;
}

export function render(state) {
  if (!store.host) return gate();
  const exp = state.experiment || {};
  const live = experimentState(exp);
  const tie = exp.tiebreaker;

  return `
    <div class="page-head">
      <div class="page-head__left">
        <div class="eyebrow">HOST CONTROL · EXPERIMENT ${String(exp.number || 1).padStart(3, '0')}</div>
        <h1 class="page-title">Experiment <em>Control.</em></h1>
        <p class="page-sub">Move the board. Every action below is logged, immediately visible in the room, and cannot be undone except by reset.</p>
      </div>
      <div class="page-head__aside">
        <span class="live-pill ${live.live}"><span class="pulse-dot"></span>${live.label}</span>
        <span class="chip">ROUND ${String(exp.round_number || 1).padStart(2, '0')}</span>
        <a class="btn btn--sm" href="#/admin">ADMIN PANEL</a>
      </div>
    </div>

    <div class="control-hero">
      <div class="control-hero__main">
        <div class="eyebrow">CURRENT ROUND</div>
        <div class="control-hero__title">Round ${String(exp.round_number || 1).padStart(2, '0')}</div>
        <div class="control-hero__sub"><strong style="color:#c9ced8">${esc(exp.current_challenge || '')}</strong><br>${esc(exp.challenge_description || '')}</div>
        <div class="control-hero__actions">
          <button class="btn btn--sm ${exp.paused ? 'btn--gold' : ''}" type="button" id="btn-pause">${icon(exp.paused ? 'play' : 'pause')} ${exp.paused ? 'RESUME SIMULATION' : 'PAUSE SIMULATION'}</button>
          <button class="btn btn--sm" type="button" id="btn-simulate">${icon('bolt')} FORCE A TICK</button>
          <button class="btn btn--sm ${exp.voting_open ? 'btn--ghost' : 'btn--red'}" type="button" id="btn-vote">${icon('skull')} ${exp.voting_open ? 'CLOSE VOTING' : 'OPEN VOTING'}</button>
          ${tie && !tie.resolved ? `<button class="btn btn--sm btn--red" type="button" id="btn-tie">${icon('dice')} RUN TIEBREAKER</button>` : ''}
          <button class="btn btn--sm" type="button" id="btn-advance">${icon('arrow')} ADVANCE ROUND</button>
        </div>
      </div>
      <div class="control-hero__side">
        <div class="eyebrow">THE COUNT</div>
        <div class="row wrap" style="margin-top:16px;gap:22px">
          <div><div class="hero-stat__n">${state.stats.active}</div><div class="hero-stat__l">ACTIVE</div></div>
          <div><div class="hero-stat__n">${state.stats.eliminated}</div><div class="hero-stat__l">DISMISSED</div></div>
          <div><div class="hero-stat__n">${Math.max(0, state.stats.active - state.stats.jury_target)}</div><div class="hero-stat__l">TO JURY</div></div>
        </div>
        <div class="kv" style="grid-template-columns:1fr;margin-top:18px"><span class="kv__k">PHASE</span><span class="kv__v">${esc(phaseLabel(exp.phase))}</span></div>
        <div class="kv" style="grid-template-columns:1fr"><span class="kv__k">VOTING</span><span class="kv__v">${exp.voting_open ? 'OPEN · votes are being recorded' : 'CLOSED'}</span></div>
        <div class="kv" style="grid-template-columns:1fr"><span class="kv__k">AI MODE</span><span class="kv__v">${esc(state.ai.mode)} · ${esc(state.ai.model)}</span></div>
      </div>
    </div>

    <div class="control-grid">
      <div class="panel control-card">
        <div class="control-card__title">ANNOUNCEMENT <span>PUBLIC</span></div>
        <form class="form-stack" id="form-announce">
          <div class="field"><label for="announce-title">TITLE</label><input class="input" id="announce-title" maxlength="100" placeholder="THE BOARD SPEAKS" autocomplete="off"></div>
          <div class="field"><label for="announce-body">BODY</label><textarea class="textarea" id="announce-body" maxlength="2000" placeholder="Say what the room needs to hear."></textarea></div>
          <div class="form-actions"><button class="btn btn--red btn--sm" type="submit">${icon('spark')} PUBLISH ANNOUNCEMENT</button></div>
        </form>
      </div>

      <div class="panel control-card">
        <div class="control-card__title">HOST MESSAGE <span>ATRIUM</span></div>
        <form class="form-stack" id="form-host-message">
          <div class="field"><label for="host-message-body">MESSAGE</label><textarea class="textarea" id="host-message-body" maxlength="1000" placeholder="Speak directly into the atrium as THE HOST."></textarea></div>
          <div class="form-actions"><button class="btn btn--sm" type="submit">${icon('chat')} SPEAK TO THE ROOM</button></div>
        </form>
        <div class="hairline"></div>
        <div class="kv__k" style="margin-bottom:8px">QUICK BROADCASTS</div>
        <div class="row wrap">
          <button class="btn btn--ghost btn--sm" type="button" data-quick="The board is watching. Spend your words carefully.">BOARD WATCHING</button>
          <button class="btn btn--ghost btn--sm" type="button" data-quick="Whispers travel. Assume the room can hear you.">WHISPERS TRAVEL</button>
          <button class="btn btn--ghost btn--sm" type="button" data-quick="Someone in this room is lying about what they want.">SOMEONE IS LYING</button>
        </div>
      </div>

      <div class="panel control-card">
        <div class="control-card__title">CHALLENGE <span>THIS ROUND</span></div>
        <form class="form-stack" id="form-challenge">
          <div class="field"><label for="challenge-title">TITLE</label><input class="input" id="challenge-title" maxlength="120" placeholder="THE GLASS ATRIUM" autocomplete="off"></div>
          <div class="field"><label for="challenge-desc">DESCRIPTION</label><textarea class="textarea" id="challenge-desc" maxlength="1000" placeholder="What is the room asked to do?"></textarea></div>
          <div class="form-actions"><button class="btn btn--gold btn--sm" type="submit">${icon('flag')} SET CHALLENGE</button></div>
        </form>
      </div>

      <div class="panel control-card">
        <div class="control-card__title">TWIST <span>RANDOM IF BLANK</span></div>
        <form class="form-stack" id="form-twist">
          <div class="field"><label for="twist-kind">NAME</label><input class="input" id="twist-kind" maxlength="80" placeholder="Leave blank for a random twist" autocomplete="off"></div>
          <div class="field"><label for="twist-desc">DESCRIPTION</label><textarea class="textarea" id="twist-desc" maxlength="1000" placeholder="What changes, and who will feel it?"></textarea></div>
          <div class="field"><label for="twist-severity">SEVERITY</label>
            <select class="select" id="twist-severity">
              <option value="1">1 · UNSETTLING</option>
              <option value="2" selected>2 · DANGEROUS</option>
              <option value="3">3 · CRISIS-LEVEL</option>
            </select>
          </div>
          <div class="form-actions"><button class="btn btn--red btn--sm" type="submit">${icon('dice')} RELEASE TWIST</button></div>
        </form>
      </div>

      <div class="panel control-card">
        <div class="control-card__title">CRISIS <span>SEVERITY 3 · THE WORST TWISTS</span></div>
        ${crisisPanel(state)}
      </div>

      <div class="panel control-card">
        <div class="control-card__title">WELFARE DILEMMA <span>THE VENUE MUST COOPERATE</span></div>
        ${dilemmaPanel(state)}
      </div>

      <div class="panel control-card">
        <div class="control-card__title">SAFETY KEYS <span>TOP 3 KNOW THE TIMING</span></div>
        ${keyControl(state)}
      </div>

      <div class="panel control-card">
        <div class="control-card__title">CAMERA & MISSIONS <span>B-ROLL</span></div>
        ${cameraPanel(state)}
      </div>

      <div class="panel control-card">
        <div class="control-card__title">EVENT <span>LIVE ROOM</span></div>
        <form class="form-stack" id="form-event">
          <div class="field"><label for="event-title">TITLE</label><input class="input" id="event-title" maxlength="100" placeholder="THE QUIET HOUR" autocomplete="off"></div>
          <div class="field"><label for="event-desc">DESCRIPTION</label><textarea class="textarea" id="event-desc" maxlength="800" placeholder="Start an event in the room."></textarea></div>
          <div class="form-actions"><button class="btn btn--sm" type="submit">${icon('play')} START EVENT</button></div>
        </form>
      </div>

      <div class="panel control-card">
        <div class="control-card__title">SKULL BOARD <span>ROUND ${String(exp.round_number || 1).padStart(2, '0')}</span></div>
        ${skullBoard(state)}
        <div class="hairline"></div>
        <div class="kv__k" style="margin-bottom:8px">STARFALLEN</div>
        <div class="starfallen-grid">
          ${state.top_skulled.length ? state.top_skulled.slice(0, 3).map((p, i) => `<div class="starfallen-card">
            <div class="starfallen-card__num">${i + 1}${i === 0 ? ' · DISMISSED' : ''}</div>
            <div class="starfallen-card__name"><a href="#/participant/${p.id}">${esc(p.name)}</a></div>
            <div class="starfallen-card__tag">${p.skulls} SKULLS</div>
          </div>`).join('') : '<div class="empty" style="padding:18px">No starfallen named yet.</div>'}
        </div>
      </div>
    </div>

    ${juryPanel(state)}

    <div class="panel control-card" style="margin-bottom:18px">
      <div class="control-card__title">TIEBREAKER <span>EVEN ROUNDS</span></div>
      ${tiePanel(state)}
    </div>

    <div class="panel" style="margin-bottom:18px">
      <div class="panel__head"><span class="panel__title">THE ROSTER · DISMISS BY HAND</span><span class="panel__meta">${state.stats.active} ACTIVE</span></div>
      <div class="panel__body" style="overflow-x:auto;padding:12px 16px">${roster(state)}</div>
    </div>

    <div class="panel" style="margin-bottom:18px">
      <div class="panel__head"><span class="panel__title">EVENT LOG</span><span class="panel__meta">${(state.events || []).length} RECORDS</span></div>
      <div class="panel__body" style="padding-top:8px;padding-bottom:8px">
        <div class="event-list">${eventList(state)}</div>
      </div>
    </div>

    <div class="panel danger-zone">
      <div class="panel__head"><span class="panel__title">DANGER ZONE</span><span class="panel__meta">IRREVERSIBLE</span></div>
      <div class="panel__body">
        <p class="profile-copy">Reset the experiment to thirty fresh contestants. Every post, message, memory, vote and relationship is erased. The room begins again.</p>
        <div class="form-row" style="margin-top:14px;max-width:420px">
          <div class="field"><label for="reset-confirm">TYPE RESET TO CONFIRM</label><input class="input" id="reset-confirm" placeholder="RESET" autocomplete="off"></div>
          <button class="btn btn--danger" type="button" id="btn-reset">${icon('reset')} RESET EXPERIMENT</button>
        </div>
      </div>
    </div>`;
}

function bindForm(root, formId, action, buildPayload, successMessage, clearIds = []) {
  const form = root.querySelector(`#${formId}`);
  if (!form) return;
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const payload = buildPayload(root);
    if (!payload) return;
    clearIds.forEach((id) => {
      const el = root.querySelector(`#${id}`);
      if (el) el.value = '';
    });
    document.activeElement?.blur?.();
    const submit = form.querySelector('button[type="submit"]');
    if (submit) submit.disabled = true;
    try {
      await store.action(action, payload);
      toast(successMessage, 'ok');
    } catch (error) {
      toast(error.message, 'error');
    } finally {
      if (submit) submit.disabled = false;
    }
  });
}

export function mount(root, state) {
  if (!store.host) return undefined;
  const exp = state.experiment || {};
  const tie = exp.tiebreaker;

  const simple = async (action, payload, message) => {
    try {
      await store.action(action, payload);
      if (message) toast(message, 'ok');
    } catch (error) {
      toast(error.message, 'error');
    }
  };

  root.querySelector('#btn-pause')?.addEventListener('click', () => simple('pause', { paused: !exp.paused }, exp.paused ? 'Simulation resumed.' : 'Simulation paused.'));
  root.querySelector('#btn-simulate')?.addEventListener('click', () => simple('simulate', {}, 'The room moved once.'));
  root.querySelector('#btn-vote')?.addEventListener('click', () => {
    if (exp.voting_open) simple('close_voting', {}, 'Voting closed. The board is reading.');
    else simple('start_voting', {}, 'Voting opened.');
  });
  root.querySelector('#btn-tie')?.addEventListener('click', () => simple('run_tiebreaker', {}, 'The red card has spoken.'));
  root.querySelector('#btn-advance')?.addEventListener('click', () => simple('advance_round', {}, 'The round has advanced.'));

  bindForm(root, 'form-announce', 'announce', (r) => {
    const title = r.querySelector('#announce-title').value.trim() || 'THE BOARD SPEAKS';
    const body = r.querySelector('#announce-body').value.trim();
    if (!body) {
      toast('Announcement body is required.', 'error');
      return null;
    }
    return { title, body };
  }, 'Announcement published.', ['announce-title', 'announce-body']);

  bindForm(root, 'form-host-message', 'host_message', (r) => {
    const body = r.querySelector('#host-message-body').value.trim();
    if (!body) {
      toast('Message required.', 'error');
      return null;
    }
    return { body };
  }, 'The host has spoken in the atrium.', ['host-message-body']);

  root.querySelectorAll('[data-quick]').forEach((button) => {
    button.addEventListener('click', async () => {
      const body = button.dataset.quick;
      const input = root.querySelector('#host-message-body');
      if (input) input.value = body;
      try {
        await store.action('host_message', { body });
        toast('The host has spoken.', 'ok');
      } catch (error) {
        toast(error.message, 'error');
      }
    });
  });

  bindForm(root, 'form-challenge', 'challenge', (r) => {
    const title = r.querySelector('#challenge-title').value.trim();
    if (!title) {
      toast('Challenge title required.', 'error');
      return null;
    }
    return { title, description: r.querySelector('#challenge-desc').value.trim() };
  }, 'Challenge set for this round.', ['challenge-title', 'challenge-desc']);

  bindForm(root, 'form-twist', 'twist', (r) => ({
    kind: r.querySelector('#twist-kind').value.trim(),
    description: r.querySelector('#twist-desc').value.trim(),
    severity: Number(r.querySelector('#twist-severity').value || 2),
  }), 'Twist released into the room.', ['twist-kind', 'twist-desc']);

  bindForm(root, 'form-event', 'event', (r) => {
    const title = r.querySelector('#event-title').value.trim();
    if (!title) {
      toast('Event title required.', 'error');
      return null;
    }
    return { title, description: r.querySelector('#event-desc').value.trim() };
  }, 'Event started.', ['event-title', 'event-desc']);

  // Safety keys
  root.querySelector('#btn-spawn-key')?.addEventListener('click', () => {
    simple('spawn_key', {}, 'A safety key is on the board.');
  });
  root.querySelectorAll('[data-key-give]').forEach((formEl) => {
    formEl.addEventListener('submit', async (event) => {
      event.preventDefault();
      const target = formEl.querySelector('select[name="target"]');
      try {
        await store.action('give_key', { key_id: Number(formEl.dataset.keyGive), participant_id: Number(target.value) });
        toast('The key has changed hands.', 'ok');
      } catch (error) {
        toast(error.message, 'error');
      }
    });
  });

  // Crisis
  root.querySelector('#btn-crisis-random')?.addEventListener('click', () => {
    simple('crisis', {}, 'A crisis has hit the venue.');
  });
  root.querySelector('#btn-crisis-custom')?.addEventListener('click', () => {
    const title = root.querySelector('#crisis-title')?.value.trim();
    const description = root.querySelector('#crisis-desc')?.value.trim();
    if (!title || !description) {
      toast('Crisis title and description are required.', 'error');
      return;
    }
    simple('crisis', { title, description }, 'The crisis is live.');
  });

  // Dilemma
  root.querySelector('#btn-dilemma-random')?.addEventListener('click', () => {
    simple('dilemma', {}, 'A dilemma is open at the venue.');
  });
  root.querySelector('#btn-dilemma-custom')?.addEventListener('click', () => {
    const title = root.querySelector('#dilemma-title')?.value.trim();
    const description = root.querySelector('#dilemma-desc')?.value.trim();
    const prompt = root.querySelector('#dilemma-prompt')?.value.trim();
    if (!title || !description) {
      toast('Dilemma title and description are required.', 'error');
      return;
    }
    simple('dilemma', { title, description, prompt, severity: 2 }, 'The dilemma is open.');
  });
  root.querySelector('#btn-dilemma-pass')?.addEventListener('click', () => {
    simple('resolve_dilemma', { success: true, resolution: 'The venue held.' }, 'The venue held.');
  });
  root.querySelector('#btn-dilemma-fail')?.addEventListener('click', () => {
    simple('resolve_dilemma', { success: false, resolution: 'The venue did not hold.' }, 'The dilemma failed.');
  });

  // Camera and missions
  const camMeta = (state.camera && state.camera.meta) || {};
  root.querySelector('#ctrl-cam-toggle')?.addEventListener('click', () => {
    simple('camera', { enabled: !camMeta.enabled, mode: camMeta.mode || 'drone', location: camMeta.location || 'THE ATRIUM' }, camMeta.enabled ? 'Camera released.' : 'Camera live.');
  });
  root.querySelectorAll('[data-ctrl-drone]').forEach((button) => {
    button.addEventListener('click', () => simple('drone', { location: button.dataset.ctrlDrone, moving: true }, `Drone moved to ${button.dataset.ctrlDrone}.`));
  });
  root.querySelectorAll('[data-ctrl-mission]').forEach((button) => {
    button.addEventListener('click', () => simple('mission_complete', { mission_id: Number(button.dataset.ctrlMission) }, 'Mission marked as shot.'));
  });

  // Jury and finale
  root.querySelector('#btn-jury-vote')?.addEventListener('click', () => {
    if (exp.voting_open) simple('close_voting', {}, 'The jury vote has closed.');
    else simple('start_voting', {}, 'The jury vote is open.');
  });
  root.querySelector('#btn-run-finale')?.addEventListener('click', () => {
    confirmModal({
      title: 'Run the finale?',
      body: 'The jury will cast one skull each. The finalist with the most jury skulls is dismissed, and one name is left standing. This ends the experiment.',
      confirmLabel: 'RUN THE FINALE',
      onConfirm: () => simple('run_finale', {}, 'The jury has spoken.'),
    });
  });

  root.querySelectorAll('[data-toggle-event]').forEach((button) => {
    button.addEventListener('click', () => {
      const active = button.dataset.active === '1';
      simple('toggle_event', { event_id: Number(button.dataset.toggleEvent), active: !active }, active ? 'Event ended.' : 'Event restarted.');
    });
  });

  root.querySelectorAll('[data-eliminate]').forEach((button) => {
    button.addEventListener('click', () => {
      const id = Number(button.dataset.eliminate);
      const name = button.dataset.name;
      confirmModal({
        title: 'Dismiss this contestant?',
        body: `<strong>${esc(name)}</strong> will be removed from the room immediately, recorded as an administrator dismissal, and cannot return. This does not wait for the board.`,
        confirmLabel: 'DISMISS',
        onConfirm: () => simple('eliminate', { participant_id: id }, `${name} was dismissed.`),
      });
    });
  });

  root.querySelector('#control-run-tiebreaker')?.addEventListener('click', () => {
    simple('run_tiebreaker', {}, 'The red card has spoken.');
  });

  const resetInput = root.querySelector('#reset-confirm');
  root.querySelector('#btn-reset')?.addEventListener('click', () => {
    if ((resetInput?.value || '').trim().toUpperCase() !== 'RESET') {
      toast('Type RESET to confirm.', 'error');
      return;
    }
    confirmModal({
      title: 'Reset Experiment 001?',
      body: 'Every participant, memory, message, relationship and vote will be erased. Thirty fresh invitations will be sent. This cannot be undone.',
      confirmLabel: 'RESET EVERYTHING',
      onConfirm: () => simple('reset', { confirm: 'RESET' }, 'The experiment has been reset.'),
    });
  });

  if (tie && !tie.resolved) {
    const stage = root.querySelector('#control-tie-stage');
    if (stage) {
      const cards = Array.from(stage.querySelectorAll('.tie-card'));
      let flip = 0;
      const interval = setInterval(() => {
        if (!stage.isConnected) {
          clearInterval(interval);
          return;
        }
        cards.forEach((card, index) => {
          const side = (flip + index) % 2 === 0 ? 'red' : 'black';
          card.classList.toggle('is-red', side === 'red');
          card.classList.toggle('is-black', side === 'black');
        });
        flip += 1;
      }, 620);
      return () => clearInterval(interval);
    }
  }
  return undefined;
}
