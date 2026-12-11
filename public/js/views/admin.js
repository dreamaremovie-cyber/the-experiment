/* THE EXPERIMENT — administrator panel: roster, thoughts, votes, AI log, danger. */

import {
  icon, esc, relTime, avatar, statusChip, moodLabel, chip, toast,
  openModal, closeModal,
} from '../ui.js';
import { store } from '../store.js';

function gate() {
  return `
    <div class="page-head">
      <div class="page-head__left">
        <div class="eyebrow">HOST CLEARANCE</div>
        <h1 class="page-title">Administrator <em>Panel.</em></h1>
        <p class="page-sub">Roster control, private thoughts, individual votes and AI telemetry. The host sees what the room keeps hidden.</p>
      </div>
    </div>
    <div class="gate">
      <div class="gate__card">
        <div class="gate__icon">${icon('lock')}</div>
        <div class="gate__title">Clearance required.</div>
        <p class="gate__text">This panel exposes private thoughts, vote records and live AI telemetry. Enter the four-letter host code to proceed.</p>
        <a class="btn btn--red" href="#/login">${icon('lock')} ENTER HOST CODE</a>
        <div class="login__back"><a class="section-link" href="#/home">RETURN TO THE ROOM</a></div>
      </div>
    </div>`;
}

function overview(state) {
  return `
    <section class="admin-section" id="admin-overview">
      <div class="section-head"><div class="section-title">SYSTEM OVERVIEW</div><span class="panel__meta">VERSION ${state.version}</span></div>
      <div class="admin-stats">
        <div class="admin-stat"><b>${state.stats.active}</b><span>ACTIVE CONTESTANTS</span></div>
        <div class="admin-stat"><b>${state.stats.eliminated}</b><span>DISMISSED</span></div>
        <div class="admin-stat"><b>${state.stats.alliances}</b><span>ALLIANCES</span></div>
        <div class="admin-stat"><b>${state.stats.online}</b><span>ONLINE NOW</span></div>
      </div>
      <div class="control-grid" style="margin-top:18px">
        <div class="panel control-card">
          <div class="control-card__title">SIMULATION</div>
          <div class="form-stack">
            <div class="kv" style="grid-template-columns:1fr"><span class="kv__k">STATE</span><span class="kv__v">${state.experiment.paused ? 'PAUSED' : 'RUNNING'} · ${esc(state.experiment.phase)}</span></div>
            <div class="kv" style="grid-template-columns:1fr"><span class="kv__k">AI MODE</span><span class="kv__v">${esc(state.ai.mode)} ${state.ai.active ? '· EXTERNAL API' : '· LOCAL PERSONA SIMULATION'}</span></div>
            <div class="kv" style="grid-template-columns:1fr"><span class="kv__k">MODEL</span><span class="kv__v">${esc(state.ai.model)}</span></div>
            <div id="host-meta-slot"><div class="loading-line" style="margin:6px 0"></div><div class="dim mono" style="font-size:8px">READING HOST META…</div></div>
            <div class="form-actions">
              <button class="btn btn--sm" type="button" id="admin-pause">${icon(state.experiment.paused ? 'play' : 'pause')} ${state.experiment.paused ? 'RESUME' : 'PAUSE'}</button>
              <button class="btn btn--sm" type="button" id="admin-tick">${icon('bolt')} FORCE TICK</button>
              <button class="btn btn--sm ${state.ai.enabled ? 'btn--gold' : ''}" type="button" id="admin-ai">${icon('spark')} AI ${state.ai.enabled ? 'ON' : 'OFF'}</button>
            </div>
          </div>
        </div>
        <div class="panel control-card">
          <div class="control-card__title">THE BOARD</div>
          <div class="kv" style="grid-template-columns:1fr"><span class="kv__k">ROUND</span><span class="kv__v">${state.experiment.round_number} · ${esc(state.experiment.current_challenge || '')}</span></div>
          <div class="kv" style="grid-template-columns:1fr"><span class="kv__k">VOTING</span><span class="kv__v">${state.experiment.voting_open ? 'OPEN' : 'CLOSED'}</span></div>
          <div class="kv" style="grid-template-columns:1fr"><span class="kv__k">JURY</span><span class="kv__v">${state.stats.jury} seated · ${state.stats.jury_target} required</span></div>
          <div class="kv" style="grid-template-columns:1fr"><span class="kv__k">ROUNDS RECORDED</span><span class="kv__v">${state.rounds.length}</span></div>
          <div class="form-actions" style="margin-top:12px">
            <a class="btn btn--sm" href="#/control">${icon('control')} CONTROL ROOM</a>
            <a class="btn btn--sm" href="#/voting">${icon('skull')} VOTING HISTORY</a>
          </div>
        </div>
      </div>
    </section>`;
}

function roster(state) {
  return `
    <section class="admin-section" id="admin-roster">
      <div class="section-head"><div class="section-title">ROSTER CONTROL</div><span class="panel__meta">${state.participants.length} RECORDS</span></div>
      <div class="panel">
        <div class="panel__body" style="overflow-x:auto;padding:12px 16px">
          <table class="roster-table">
            <thead><tr><th>CONTESTANT</th><th>STATUS</th><th>MOOD</th><th>STRATEGY</th><th>REP</th><th>SKULLS</th><th></th></tr></thead>
            <tbody>
              ${state.participants.map((p) => `<tr>
                <td><div class="roster-table__person">${avatar(p, 'avatar--sm')}<div><a class="roster-table__name" href="#/participant/${p.id}">${esc(p.name)}</a><div class="roster-table__user">@${esc(p.username)} · ${esc(p.game)}</div></div></div></td>
                <td>${statusChip(p)}</td>
                <td>${esc(moodLabel(p.mood))}</td>
                <td>${chip(String(p.strategy || '—').toUpperCase(), 'chip--muted')}</td>
                <td><div class="row" style="gap:5px"><input class="input" data-rep-input="${p.id}" type="number" min="0" max="100" value="${p.reputation}" style="width:58px;padding:5px 7px;font-size:10px"><button class="btn btn--sm" type="button" data-save-rep="${p.id}">SET</button></div></td>
                <td>${p.skulls}</td>
                <td><div class="roster-actions"><button class="btn btn--sm btn--danger" type="button" data-eliminate="${p.id}" data-name="${esc(p.name)}" ${p.status === 'eliminated' ? 'disabled' : ''}>DISMISS</button></div></td>
              </tr>`).join('')}
            </tbody>
          </table>
        </div>
      </div>
    </section>`;
}

function thoughts(state) {
  const list = state.thoughts || [];
  return `
    <section class="admin-section" id="admin-thoughts">
      <div class="section-head"><div class="section-title">PRIVATE THOUGHT STREAM</div><span class="panel__meta">${list.length} RECENT · HOST ONLY</span></div>
      <div class="panel">
        <div class="panel__body" style="padding-top:6px;padding-bottom:8px">
          <div class="observer-note host-note" style="margin-bottom:12px">${icon('eye')} NEVER SERVED TO OBSERVERS. THIS IS THE ROOM'S INTERIOR.</div>
          ${list.length ? `<div class="thought-stream">${list.map((t) => {
            const p = state.participants.find((x) => x.id === t.participant_id);
            return `<div class="thought-stream__item">
              ${p ? avatar(p, 'avatar--sm') : '<span class="avatar avatar--sm"></span>'}
              <div>
                <div class="thought-stream__meta"><a class="thought-stream__name" href="${p ? `#/participant/${p.id}` : '#/admin'}">${esc(t.name || (p && p.name) || 'UNKNOWN')}</a><span class="chip chip--muted">${esc(moodLabel(t.mood))}</span><span class="thought-stream__time">${relTime(t.created_at)}</span></div>
                <div class="thought-stream__text">${esc(t.content)}</div>
              </div>
            </div>`;
          }).join('')}</div>` : '<div class="empty"><strong>No thoughts captured.</strong>The simulation records private thoughts as the room settles.</div>'}
        </div>
      </div>
    </section>`;
}

function votes(state) {
  const list = state.votes || [];
  return `
    <section class="admin-section" id="admin-votes">
      <div class="section-head"><div class="section-title">INDIVIDUAL VOTES</div><span class="panel__meta">${list.length} RECORDS · HOST ONLY</span></div>
      <div class="panel">
        <div class="panel__body" style="overflow-x:auto">
          ${list.length ? `<table class="vote-table"><thead><tr><th>ROUND</th><th>VOTER</th><th>TARGET</th><th>KIND</th><th>WEIGHT</th><th>WHEN</th></tr></thead><tbody>
            ${list.map((v) => `<tr><td>${v.round_number}</td><td>${esc(v.voter_name)}</td><td class="red">${esc(v.target_name)}</td><td>${esc(v.kind)}</td><td>${v.weight}</td><td>${relTime(v.created_at)}</td></tr>`).join('')}
          </tbody></table>` : '<div class="empty"><strong>No votes recorded.</strong>Open voting from Experiment Control and the bots will decide.</div>'}
        </div>
      </div>
    </section>`;
}

function aiLog(state) {
  const list = state.ai_log || [];
  return `
    <section class="admin-section" id="admin-ai">
      <div class="section-head"><div class="section-title">AI BEHAVIOR LOG</div><span class="panel__meta">${esc(state.ai.mode)} · ${list.length} RECENT</span></div>
      <div class="panel">
        <div class="panel__body" style="padding-top:8px;padding-bottom:8px">
          ${list.length ? `<div class="ai-log">${list.map((l) => `<div class="ai-log__item">
            <div class="ai-log__meta"><span class="ai-log__mode ${l.mode === 'AI' ? 'is-ai' : ''}">${esc(l.mode)}</span><span>${esc((l.action || '').toUpperCase())}</span><span>${esc(l.name || 'SYSTEM')}</span><span style="margin-left:auto">${relTime(l.created_at)}</span></div>
            <div class="ai-log__text">${esc(l.content)}</div>
            ${l.detail ? `<div class="ai-log__meta" style="margin-top:5px">${esc(l.detail)}</div>` : ''}
          </div>`).join('')}</div>` : '<div class="empty"><strong>No AI calls logged.</strong>The local simulation writes every line without an external model.</div>'}
        </div>
      </div>
    </section>`;
}

function danger(state) {
  return `
    <section class="admin-section" id="admin-danger">
      <div class="section-head"><div class="section-title">DANGER ZONE</div><span class="panel__meta">IRREVERSIBLE</span></div>
      <div class="panel danger-zone">
        <div class="panel__head"><span class="panel__title">RESET EXPERIMENT</span><span class="panel__meta">ERASES EVERYTHING</span></div>
        <div class="panel__body">
          <p class="profile-copy">The reset deletes all participants, relationships, memories, posts, messages, votes and announcements. The simulation reseeds thirty fresh contestants and a new Experiment 001.</p>
          <div class="form-row" style="margin-top:14px;max-width:450px">
            <div class="field"><label for="admin-reset-confirm">TYPE RESET TO CONFIRM</label><input class="input" id="admin-reset-confirm" placeholder="RESET" autocomplete="off"></div>
            <button class="btn btn--danger" type="button" id="admin-reset">${icon('reset')} RESET</button>
          </div>
        </div>
        <div class="panel__head" style="border-top:1px solid rgba(223,91,91,.14);border-bottom:0"><span class="panel__title">HOST SESSION</span></div>
        <div class="panel__body">
          <p class="profile-copy">Sign out of host clearance on this device. Observers on other devices are unaffected.</p>
          <button class="btn btn--sm" type="button" id="admin-logout" style="margin-top:12px">${icon('logout')} SIGN OUT</button>
        </div>
      </div>
    </section>`;
}

export function render(state) {
  if (!store.host) return gate();
  return `
    <div class="page-head">
      <div class="page-head__left">
        <div class="eyebrow">HOST CLEARANCE · EXPERIMENT ${String(state.experiment.number || 1).padStart(3, '0')}</div>
        <h1 class="page-title">Administrator <em>Panel.</em></h1>
        <p class="page-sub">Roster control, private thoughts, individual votes, AI telemetry and the reset switch. Everything the room cannot see.</p>
      </div>
      <div class="page-head__aside">
        <span class="chip chip--red">HOST ACCESS</span>
        <a class="btn btn--sm" href="#/control">CONTROL ROOM</a>
      </div>
    </div>

    <div class="admin-layout">
      <nav class="admin-nav" id="admin-nav">
        <button class="is-active" data-target="admin-overview" type="button">OVERVIEW</button>
        <button data-target="admin-roster" type="button">ROSTER</button>
        <button data-target="admin-thoughts" type="button">THOUGHTS</button>
        <button data-target="admin-votes" type="button">VOTES</button>
        <button data-target="admin-ai" type="button">AI LOG</button>
        <button data-target="admin-danger" type="button">DANGER</button>
      </nav>
      <div class="admin-content">
        ${overview(state)}
        ${roster(state)}
        ${thoughts(state)}
        ${votes(state)}
        ${aiLog(state)}
        ${danger(state)}
      </div>
    </div>`;
}

function confirmModal({ title, body, confirmLabel, onConfirm }) {
  openModal({
    eyebrow: 'CONFIRM ACTION',
    title,
    body: `<p class="profile-copy">${body}</p>`,
    foot: `<button class="btn btn--sm" type="button" id="admin-confirm-cancel">CANCEL</button><button class="btn btn--sm btn--danger" type="button" id="admin-confirm-ok">${esc(confirmLabel)}</button>`,
    onMount(backdrop) {
      backdrop.querySelector('#admin-confirm-cancel').addEventListener('click', closeModal);
      backdrop.querySelector('#admin-confirm-ok').addEventListener('click', async () => {
        closeModal();
        await onConfirm();
      });
    },
  });
}

export function mount(root, state) {
  if (!store.host) return undefined;

  const simple = async (action, payload, message) => {
    try {
      await store.action(action, payload);
      if (message) toast(message, 'ok');
    } catch (error) {
      toast(error.message, 'error');
    }
  };

  root.querySelectorAll('#admin-nav button').forEach((button) => {
    button.addEventListener('click', () => {
      root.querySelectorAll('#admin-nav button').forEach((b) => b.classList.toggle('is-active', b === button));
      const target = root.querySelector(`#${button.dataset.target}`);
      target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  });

  root.querySelector('#admin-pause')?.addEventListener('click', () => simple('pause', { paused: !state.experiment.paused }, state.experiment.paused ? 'Simulation resumed.' : 'Simulation paused.'));
  root.querySelector('#admin-tick')?.addEventListener('click', () => simple('simulate', {}, 'The room moved once.'));
  root.querySelector('#admin-ai')?.addEventListener('click', () => simple('toggle_ai', { enabled: !state.ai.enabled }, `AI mode ${state.ai.enabled ? 'disabled' : 'enabled'}.`));

  const metaSlot = root.querySelector('#host-meta-slot');
  let cancelled = false;
  store.hostMeta().then((meta) => {
    if (cancelled || !metaSlot?.isConnected) return;
    metaSlot.innerHTML = `
      <div class="kv" style="grid-template-columns:1fr;border:0;padding:0"><span class="kv__k">TICK</span><span class="kv__v">${meta.tick_seconds}s · jury at ${meta.jury_size}</span></div>
      <div class="kv" style="grid-template-columns:1fr;border:0;padding:0"><span class="kv__k">HOST CODE</span><span class="kv__v">${meta.host_code_configured ? 'CONFIGURED SERVER-SIDE' : 'MISSING'}</span></div>
      <div class="kv" style="grid-template-columns:1fr;border:0;padding:0"><span class="kv__k">SESSIONS</span><span class="kv__v">${meta.tokens_active} active host token${meta.tokens_active === 1 ? '' : 's'}</span></div>`;
  }).catch(() => {
    if (!cancelled && metaSlot?.isConnected) metaSlot.innerHTML = '<div class="dim mono" style="font-size:8px">HOST META UNAVAILABLE.</div>';
  });

  root.querySelectorAll('[data-save-rep]').forEach((button) => {
    button.addEventListener('click', () => {
      const id = Number(button.dataset.saveRep);
      const input = root.querySelector(`[data-rep-input="${id}"]`);
      const value = Math.max(0, Math.min(100, Number(input?.value || 50)));
      simple('set_reputation', { participant_id: id, reputation: value }, 'Reputation updated.');
    });
  });

  root.querySelectorAll('[data-eliminate]').forEach((button) => {
    button.addEventListener('click', () => {
      const id = Number(button.dataset.eliminate);
      const name = button.dataset.name;
      confirmModal({
        title: 'Dismiss this contestant?',
        body: `<strong>${esc(name)}</strong> will be removed from the room immediately and recorded as an administrator dismissal. This cannot be undone.`,
        confirmLabel: 'DISMISS',
        onConfirm: () => simple('eliminate', { participant_id: id }, `${name} was dismissed.`),
      });
    });
  });

  root.querySelector('#admin-reset')?.addEventListener('click', () => {
    const input = root.querySelector('#admin-reset-confirm');
    if ((input?.value || '').trim().toUpperCase() !== 'RESET') {
      toast('Type RESET to confirm.', 'error');
      return;
    }
    confirmModal({
      title: 'Reset Experiment 001?',
      body: 'Every participant, relationship, memory, message, post and vote will be erased. Thirty fresh invitations will be sent.',
      confirmLabel: 'RESET EVERYTHING',
      onConfirm: () => simple('reset', { confirm: 'RESET' }, 'The experiment has been reset.'),
    });
  });

  root.querySelector('#admin-logout')?.addEventListener('click', async () => {
    await store.logout();
    toast('Host access closed.', 'ok');
    location.hash = '#/home';
  });

  return () => { cancelled = true; };
}
