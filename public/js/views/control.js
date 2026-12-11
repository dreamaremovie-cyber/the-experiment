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
          <div class="form-actions"><button class="btn btn--red btn--sm" type="submit">${icon('dice')} RELEASE TWIST</button></div>
        </form>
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
  }), 'Twist released into the room.', ['twist-kind', 'twist-desc']);

  bindForm(root, 'form-event', 'event', (r) => {
    const title = r.querySelector('#event-title').value.trim();
    if (!title) {
      toast('Event title required.', 'error');
      return null;
    }
    return { title, description: r.querySelector('#event-desc').value.trim() };
  }, 'Event started.', ['event-title', 'event-desc']);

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
