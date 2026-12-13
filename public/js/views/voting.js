/* THE EXPERIMENT — voting history and tiebreaker record. */

import {
  icon, esc, relTime, chip, statusChip, toast,
} from '../ui.js';
import { store } from '../store.js';

function nameFor(state, id) {
  const p = state.participants.find((x) => x.id === id);
  return p ? p.name : 'UNKNOWN';
}

function tieCard(state, tie, side, nominee) {
  const dismissed = tie.resolved && tie.dismissed_id === nominee.id;
  return `<div class="tie-card ${side ? `is-${side}` : ''} ${dismissed ? 'is-dismissed' : ''}">
    <div class="tie-card__name">${esc(nominee.name)}</div>
    <div class="tie-card__by">NOMINATED BY ${esc((nominee.nominated_by || 'THE BOARD').toUpperCase())}</div>
    ${dismissed ? '' : `<div class="tie-card__by" style="margin-top:6px">${side ? side.toUpperCase() : 'AWAITING'}</div>`}
  </div>`;
}

function tiebreakerBlock(state, tie) {
  if (!tie) return '';
  const nominees = tie.nominees || [];
  const sequence = tie.sequence || [];
  const nomineeName = (id) => {
    const found = nominees.find((n) => n.id === id);
    return found ? found.name : nameFor(state, id);
  };
  const isPending = !tie.resolved;
  return `
    <div class="panel" style="margin-bottom:18px;${isPending ? 'border-color:rgba(223,91,91,.28)' : ''}">
      <div class="panel__head">
        <span class="panel__title">${isPending ? 'TIEBREAKER IN PROGRESS' : 'TIEBREAKER RESOLVED'} · ROUND ${tie.round}</span>
        ${isPending ? '<span class="live-pill is-warn"><span class="pulse-dot"></span>CARDS MOVING</span>' : `<span class="chip chip--red">RED CARD · ${esc(nomineeName(tie.red_id))}</span>`}
      </div>
      <div class="panel__body">
        <div class="row wrap" style="margin-bottom:12px">
          <span class="panel__meta">NOMINATORS</span>
          ${(tie.nominators || []).map((n) => `<span class="chip chip--gold">${esc(n.name)}</span>`).join('')}
        </div>
        <div class="tie-breaker-stage" id="tie-stage">
          ${nominees[0] ? tieCard(state, tie, tie.resolved ? (tie.red_id === nominees[0].id ? 'red' : 'black') : null, nominees[0]) : ''}
          ${nominees[1] ? tieCard(state, tie, tie.resolved ? (tie.red_id === nominees[1].id ? 'red' : 'black') : null, nominees[1]) : ''}
        </div>
        ${sequence.length ? `<div class="hairline"></div><div class="kv__k" style="margin-bottom:8px">CARD SEQUENCE</div><div class="row wrap">${sequence.map((step) => `<span class="chip ${step.side === 'red' ? 'chip--red' : 'chip--muted'}">${esc(nomineeName(step.id))} · ${step.side.toUpperCase()}</span>`).join('')}</div>` : ''}
        <p class="profile-copy" style="margin-top:14px">Profile cards alternate red and black. The cards keep moving until the person selected by the red card is dismissed.</p>
        ${isPending && store.host ? `<button class="btn btn--red btn--sm" type="button" id="run-tiebreaker" style="margin-top:12px">${icon('dice')} RUN THE TIEBREAKER</button>` : ''}
      </div>
    </div>`;
}

function roundCard(state, round) {
  const starfallen = round.starfallen || [];
  const counts = round.vote_counts || {};
  const dismissedId = round.dismissed_id;
  return `<article class="round-card">
    <div class="round-card__head">
      <div class="round-card__number">R${String(round.number).padStart(2, '0')}</div>
      <div>
        <div class="round-card__label">ROUND ${round.number} · ${esc(round.challenge || 'CHALLENGE')}</div>
        <div class="round-card__challenge">${esc(round.challenge || '')}</div>
      </div>
      <span class="round-card__status">${round.status === 'resolved' ? `<span class="chip chip--red">RESOLVED</span>` : `<span class="chip chip--green">IN PROGRESS</span>`}</span>
    </div>
    <div class="round-card__body">
      <div>
        <div class="kv__k" style="margin-bottom:8px">STARFALLEN · TOP THREE</div>
        ${starfallen.length ? `<div class="round-card__starfallen">${starfallen.map((s, i) => `
          <div class="star-mini ${s.id === dismissedId ? 'is-dismissed' : ''}">
            <div class="star-mini__rank">${i + 1}${i === 0 ? ' · DISMISSED' : ''}</div>
            <div class="star-mini__name"><a href="#/participant/${s.id}">${esc(s.name)}</a></div>
            <div class="star-mini__votes">${counts[s.name] != null ? `${counts[s.name]} SKULLS` : 'COUNT SEALED'}</div>
          </div>`).join('')}</div>` : '<div class="empty" style="padding:18px">The board is still open.</div>'}
        ${Object.keys(counts).length ? `<div class="vote-grid">${Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 14).map(([name, count]) => `<span class="vote-chip"><b>${esc(name)}</b><span>${count}</span></span>`).join('')}</div>` : ''}
      </div>
      <div class="round-card__result">
        <div class="round-result__label">DISMISSED</div>
        <div class="round-result__name">${round.dismissed_name ? `<a href="#/participant/${dismissedId}">${esc(round.dismissed_name)}</a>` : '—'}</div>
        ${round.tiebreaker ? `<div class="round-result__tie">TIEBREAKER · ${round.tiebreaker.resolved ? `RED CARD: ${esc(round.tiebreaker.dismissed_name || '')}` : 'PENDING'}</div>` : ''}
        <div class="round-result__label" style="margin-top:8px">COMPLETED</div>
        <div class="panel__meta">${round.completed_at ? relTime(round.completed_at) : 'STILL LIVE'}</div>
      </div>
    </div>
  </article>`;
}

function juryBlock(state) {
  const jury = state.jury || {};
  const exp = state.experiment || {};
  const pool = jury.pool || [];
  if (!jury.active && !pool.length && !jury.finale && exp.status !== 'jury') return '';
  const finale = jury.finale;
  return `
    <div class="panel jury-board" style="margin-bottom:18px">
      <div class="panel__head">
        <span class="panel__title">${icon('gavel')} THE JURY · YELLOW LIGHT</span>
        <span class="panel__meta">${pool.length} SEATED · ${state.stats.active} REMAIN</span>
      </div>
      <div class="panel__body">
        <div class="jury-board__seats">
          ${pool.length ? pool.map((j, i) => `<a class="jury-seat" href="#/participant/${j.id}"><span>${String(i + 1).padStart(2, '0')}</span>${esc(j.name)}</a>`).join('') : '<div class="dim mono" style="font-size:8px;letter-spacing:.1em">NO NAME SEATED YET. THE LIGHTS ARE YELLOW.</div>'}
        </div>
        ${finale ? `
          <div class="hairline"></div>
          <div class="finale-result">
            <div class="finale-result__label">THE LAST NAME STANDING</div>
            <div class="finale-result__name">${esc(finale.winner_name)}</div>
            <div class="dim mono" style="font-size:8px;letter-spacing:.1em">${esc(finale.loser_name)} WAS DISMISSED BY THE JURY</div>
          </div>
          <div class="kv__k" style="margin:14px 0 8px">JURY SEQUENCE</div>
          <div class="row wrap">
            ${(finale.sequence || []).map((vote) => `<span class="jury-vote">${esc(vote.juror_name)} ${icon('arrow')} ${esc(vote.target_name)}</span>`).join('')}
          </div>
          <div class="row wrap" style="margin-top:12px">
            ${(finale.counts || []).map((c) => `<span class="vote-chip"><b>${esc(c.name)}</b><span>${c.skulls}</span></span>`).join('')}
          </div>` : ''}
      </div>
    </div>`;
}

export function render(state) {
  const rounds = state.rounds || [];
  const currentTie = state.experiment.tiebreaker;
  const current = rounds[0] || null;
  const votes = state.votes || [];

  return `
    <div class="page-head">
      <div class="page-head__left">
        <div class="eyebrow">THE BOARD · ${rounds.length} ROUND${rounds.length === 1 ? '' : 'S'} RECORDED</div>
        <h1 class="page-title">Every skull <em>has a name.</em></h1>
        <p class="page-sub">The public record of every round: who rose, who fell, and how the cards moved. No trial. No defense. The board only counts.</p>
      </div>
      <div class="page-head__aside">
        <span class="chip chip--red">ROUND ${String(state.experiment.round_number || 1).padStart(2, '0')} LIVE</span>
        <span class="chip ${state.experiment.voting_open ? 'chip--red' : 'chip--muted'}">${state.experiment.voting_open ? 'VOTING OPEN' : 'VOTING CLOSED'}</span>
        ${store.host ? '<a class="btn btn--sm btn--red" href="#/control">CONTROL</a>' : ''}
      </div>
    </div>

    ${currentTie && !currentTie.resolved ? tiebreakerBlock(state, currentTie) : ''}

    ${juryBlock(state)}

    <div class="round-list">
      ${rounds.length ? rounds.map((round) => roundCard(state, round)).join('') : `<div class="empty"><strong>No rounds resolved.</strong>The first board has not closed yet. When it does, every name and every skull lands here.</div>`}
    </div>

    ${current ? `<div class="stat-ribbon" style="margin-top:22px">
      <div class="stat-ribbon__item"><div class="stat-ribbon__n">${current.starfallen.length}</div><div class="stat-ribbon__l">STARFALLEN THIS ROUND</div></div>
      <div class="stat-ribbon__item"><div class="stat-ribbon__n">${state.stats.eliminated}</div><div class="stat-ribbon__l">TOTAL DISMISSED</div></div>
      <div class="stat-ribbon__item"><div class="stat-ribbon__n">${state.stats.active + state.stats.jury}</div><div class="stat-ribbon__l">STILL IN THE ROOM</div></div>
      <div class="stat-ribbon__item"><div class="stat-ribbon__n">${state.stats.jury_target}</div><div class="stat-ribbon__l">JURY THRESHOLD</div></div>
    </div>` : ''}

    ${store.host ? `
      <div class="panel" style="margin-top:22px">
        <div class="panel__head"><span class="panel__title">INDIVIDUAL VOTES · HOST ONLY</span><span class="panel__meta">${votes.length} RECORDS</span></div>
        <div class="panel__body" style="overflow-x:auto">
          ${votes.length ? `<table class="vote-table"><thead><tr><th>ROUND</th><th>VOTER</th><th>TARGET</th><th>WEIGHT</th><th>WHEN</th></tr></thead><tbody>
            ${votes.slice(0, 150).map((v) => `<tr><td>${v.round_number}</td><td>${esc(v.voter_name)}</td><td class="red">${esc(v.target_name)}</td><td>${v.weight}</td><td>${relTime(v.created_at)}</td></tr>`).join('')}
          </tbody></table>` : '<div class="empty">No individual votes recorded.</div>'}
        </div>
      </div>` : ''}
  `;
}

export function mount(root, state) {
  const tie = state.experiment.tiebreaker;
  if (tie && !tie.resolved) {
    const stage = root.querySelector('#tie-stage');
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
    }
  }

  const button = root.querySelector('#run-tiebreaker');
  if (button) {
    button.addEventListener('click', async () => {
      button.disabled = true;
      try {
        await store.action('run_tiebreaker', {});
        toast('The red card has spoken.', 'ok');
      } catch (error) {
        toast(error.message, 'error');
      } finally {
        button.disabled = false;
      }
    });
  }
  return undefined;
}
