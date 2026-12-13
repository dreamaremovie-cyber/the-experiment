/* THE EXPERIMENT — relationship network rendered as an SVG constellation. */

import { icon, esc, chip, spriteFor, relTime } from '../ui.js';
import { store } from '../store.js';

const EDGE_COLORS = {
  alliance: '#c1a170',
  romantic: '#c88fa9',
  friendship: '#6f9d7e',
  rivalry: '#df5b5b',
  distrust: '#8e2d2d',
  neutral: 'rgba(190,198,214,.3)',
};

function edgeVisible(rel) {
  return rel.type !== 'neutral' || Math.abs(rel.score) >= 22;
}

function networkSvg(state) {
  const people = state.participants;
  const n = Math.max(people.length, 1);
  const cx = 450;
  const cy = 338;
  const rx = 352;
  const ry = 276;
  const pos = new Map();
  people.forEach((p, i) => {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / n;
    pos.set(p.id, { x: cx + Math.cos(a) * rx, y: cy + Math.sin(a) * ry, angle: a });
  });

  const top = new Set(state.top_skulled.slice(0, 3).map((p) => p.id));

  const edges = state.relationships.filter(edgeVisible).map((rel) => {
    const a = pos.get(rel.a);
    const b = pos.get(rel.b);
    if (!a || !b) return '';
    const color = EDGE_COLORS[rel.type] || EDGE_COLORS.neutral;
    const width = rel.type === 'neutral' ? 0.7 : Math.min(2.6, 0.7 + Math.abs(rel.score) / 55);
    return `<line class="edge ${rel.type}" data-type="${esc(rel.type)}" x1="${a.x.toFixed(1)}" y1="${a.y.toFixed(1)}" x2="${b.x.toFixed(1)}" y2="${b.y.toFixed(1)}" stroke="${color}" stroke-width="${width.toFixed(2)}"><title>${esc(rel.type.toUpperCase())} · score ${rel.score} · trust ${rel.trust}</title></line>`;
  }).join('');

  const clips = people.map((p) => `<clipPath id="sprite-clip-${p.id}"><circle cx="0" cy="0" r="18"/></clipPath>`).join('');

  const nodes = people.map((p) => {
    const { x, y } = pos.get(p.id);
    const dead = p.status === 'eliminated';
    const star = top.has(p.id) && !dead;
    const strongest = (p.relationships || []).slice().sort((a, b) => Math.abs(b.score) - Math.abs(a.score))[0];
    const tone = strongest && (strongest.type === 'alliance' || strongest.type === 'romantic')
      ? 'is-alliance'
      : strongest && (strongest.type === 'rivalry' || strongest.type === 'distrust') ? 'is-rivalry' : '';
    const last = esc((p.name || '').split(' ').slice(-1)[0]);
    return `<a href="#/participant/${p.id}">
      <g class="node ${dead ? 'is-eliminated' : ''} ${star ? 'is-starfallen' : ''} ${tone}" transform="translate(${x.toFixed(1)} ${y.toFixed(1)})">
        <title>${esc(p.name)} — @${esc(p.username)} — ${esc(p.mood)}${p.skulls == null ? '' : ` — ${p.skulls} skulls`}</title>
        <circle class="node__ring" cx="0" cy="0" r="24"/>
        <circle class="node__bg" cx="0" cy="0" r="18"/>
        <image href="${esc(spriteFor(p))}" x="-18" y="-18" width="36" height="36" preserveAspectRatio="xMidYMin slice" clip-path="url(#sprite-clip-${p.id})"/>
        <text class="node__name" x="0" y="33" text-anchor="middle">${last}</text>
      </g>
    </a>`;
  }).join('');

  return `<svg viewBox="0 0 900 700" role="img" aria-label="Relationship network of the thirty contestants">
    <defs>${clips}</defs>
    <ellipse cx="${cx}" cy="${cy}" rx="${rx + 30}" ry="${ry + 26}" fill="none" stroke="rgba(200,208,224,.05)" stroke-width="1"/>
    <ellipse cx="${cx}" cy="${cy}" rx="${rx - 42}" ry="${ry - 36}" fill="none" stroke="rgba(200,208,224,.04)" stroke-width="1" stroke-dasharray="2 9"/>
    <g>${edges}</g>
    <g>${nodes}</g>
    <text x="${cx}" y="${cy - 8}" text-anchor="middle" style="fill:#737a88;font:400 7px var(--mono);letter-spacing:.24em">RELATIONSHIP NETWORK</text>
    <text x="${cx}" y="${cy + 16}" text-anchor="middle" style="fill:#a7adb8;font:italic 400 26px var(--serif)">THE ROOM</text>
    <text x="${cx}" y="${cy + 34}" text-anchor="middle" style="fill:#5c6472;font:400 6px var(--mono);letter-spacing:.15em">${state.relationships.length} RECORDED CONNECTIONS</text>
  </svg>`;
}

function relRow(state, rel, tone) {
  const a = state.participants.find((p) => p.id === rel.a);
  const b = state.participants.find((p) => p.id === rel.b);
  if (!a || !b) return '';
  return `<div class="relationship-row">
    <span class="status-dot ${tone === 'red' ? 'status-dot--dead' : 'status-dot--away'}"></span>
    <span class="relationship-row__name"><a href="#/participant/${a.id}">${esc(a.name)}</a> <span class="dim">/</span> <a href="#/participant/${b.id}">${esc(b.name)}</a></span>
    <span class="relationship-row__type">${chip(String(rel.type).toUpperCase(), tone === 'red' ? 'chip--red' : 'chip--gold')}</span>
    <span class="relationship-row__score">${rel.score > 0 ? '+' : ''}${rel.score}</span>
  </div>`;
}

export function render(state) {
  const rels = state.relationships || [];
  const strong = rels.filter((r) => r.score >= 34).sort((a, b) => b.score - a.score).slice(0, 8);
  const hostile = rels.filter((r) => r.score <= -24).sort((a, b) => a.score - b.score).slice(0, 8);
  const mostConnected = state.participants
    .map((p) => {
      const count = rels.filter((r) => (r.a === p.id || r.b === p.id) && r.type !== 'neutral').length;
      return { p, count };
    })
    .sort((a, b) => b.count - a.count)
    .slice(0, 6);

  return `
    <div class="page-head">
      <div class="page-head__left">
        <div class="eyebrow">RELATIONSHIP NETWORK · ${rels.length} EDGES</div>
        <h1 class="page-title">Who is holding <em>whom.</em></h1>
        <p class="page-sub">Every bond in the room, drawn from shared messages, private conversations, alliances and grudges. Lines thicken with feeling. Nothing here is neutral for long.</p>
      </div>
      <div class="page-head__aside">
        <span class="chip chip--gold">${state.stats.alliances} ALLIANCES</span>
        <span class="chip chip--green">${state.stats.friendships} FRIENDSHIPS</span>
        <span class="chip chip--red">${state.stats.rivalries} RIVALRIES</span>
      </div>
    </div>

    <div class="network-layout">
      <div class="panel network-panel">
        <div class="network-toolbar">
          <div class="filter-tabs" id="network-filter">
            <button class="filter-tab is-active" data-type="all" type="button">ALL</button>
            <button class="filter-tab" data-type="alliance" type="button">ALLIANCES</button>
            <button class="filter-tab" data-type="friendship" type="button">FRIENDSHIPS</button>
            <button class="filter-tab" data-type="rivalry" type="button">RIVALRIES</button>
          </div>
          <div class="network-legend" style="margin-left:auto">
            <span class="network-legend__item"><span class="network-legend__line" style="background:#c1a170"></span>ALLIANCE</span>
            <span class="network-legend__item"><span class="network-legend__line" style="background:#6f9d7e"></span>FRIEND</span>
            <span class="network-legend__item"><span class="network-legend__line" style="background:#df5b5b"></span>RIVALRY</span>
            <span class="network-legend__item"><span class="network-legend__line" style="background:rgba(190,198,214,.3)"></span>NEUTRAL</span>
          </div>
        </div>
        ${networkSvg(state)}
      </div>

      <aside class="network-side">
        <div class="panel">
          <div class="panel__head"><span class="panel__title">STRONGEST BONDS</span><span class="panel__meta">SCORE</span></div>
          <div class="panel__body" style="padding-top:4px;padding-bottom:8px">
            ${strong.length ? strong.map((rel) => relRow(state, rel, 'gold')).join('') : '<div class="empty" style="padding:18px">No strong bonds yet.</div>'}
          </div>
        </div>
        <div class="panel">
          <div class="panel__head"><span class="panel__title">DEEPEST FRACTURES</span><span class="panel__meta">SCORE</span></div>
          <div class="panel__body" style="padding-top:4px;padding-bottom:8px">
            ${hostile.length ? hostile.map((rel) => relRow(state, rel, 'red')).join('') : '<div class="empty" style="padding:18px">No rivalries recorded yet.</div>'}
          </div>
        </div>
        <div class="panel">
          <div class="panel__head"><span class="panel__title">MOST CONNECTED</span></div>
          <div class="panel__body" style="padding-top:4px;padding-bottom:8px">
            ${mostConnected.map(({ p, count }, i) => `<div class="relation-mini"><span class="trending__rank" style="font-size:16px;width:14px">${i + 1}</span><span class="relation-mini__names"><a href="#/participant/${p.id}">${esc(p.name)}</a><br><span>${esc(p.mood)}</span></span><span class="relation-mini__type">${chip(`${count} LINKS`, count > 4 ? 'chip--gold' : '')}</span></div>`).join('')}
          </div>
        </div>
        <div class="observer-note">${icon('network')} ${store.host ? 'HOST VIEW · RELATIONSHIP SCORES AND TRUST ARE LIVE.' : 'OBSERVER VIEW · BONDS ARE PUBLIC; PRIVATE CONTEXT IS NOT.'}</div>
      </aside>
    </div>`;
}

export function mount(root) {
  const buttons = Array.from(root.querySelectorAll('#network-filter .filter-tab'));
  const edges = Array.from(root.querySelectorAll('.edge'));
  buttons.forEach((button) => {
    button.addEventListener('click', () => {
      const type = button.dataset.type;
      buttons.forEach((b) => b.classList.toggle('is-active', b === button));
      edges.forEach((edge) => {
        const edgeType = edge.dataset.type;
        let show = true;
        if (type === 'all') show = true;
        else if (type === 'alliance') show = edgeType === 'alliance' || edgeType === 'romantic';
        else if (type === 'friendship') show = edgeType === 'friendship';
        else if (type === 'rivalry') show = edgeType === 'rivalry' || edgeType === 'distrust';
        edge.style.display = show ? '' : 'none';
      });
    });
  });
  return undefined;
}
