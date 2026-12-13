/* THE EXPERIMENT — social feed. */

import {
  icon, esc, relTime, clockTime, avatar, chip,
} from '../ui.js';
import { store } from '../store.js';

let feedSort = 'recent';

function commentRow(state, comment) {
  const p = state.participants.find((x) => x.id === comment.participant_id);
  return `<div class="post-comment">
    ${p ? avatar(p, 'avatar--sm') : '<span class="avatar avatar--sm"></span>'}
    <div class="post-comment__body">
      <div class="post-comment__meta">
        <a class="post-comment__name" href="${p ? `#/participant/${p.id}` : '#/feed'}">${esc(comment.name || 'UNKNOWN')}</a>
        <span class="post-comment__time">${relTime(comment.created_at)}</span>
      </div>
      <div class="post-comment__text">${esc(comment.content)}</div>
    </div>
  </div>`;
}

function postCard(state, post) {
  const author = state.participants.find((p) => p.id === post.participant_id);
  const comments = post.comments || [];
  const likes = post.likes || [];
  return `<article class="post-card" data-likes="${likes.length}" data-comments="${comments.length}" data-time="${esc(post.created_at || '')}">
    <div class="post-card__head">
      <a href="${author ? `#/participant/${author.id}` : '#/feed'}">${author ? avatar(author) : '<span class="avatar"></span>'}</a>
      <div class="post-card__id">
        <div class="post-card__name">${esc(post.author)}</div>
        <div class="post-card__user">@${esc(post.username)} · ${author ? esc(author.title) : 'CONTESTANT'}</div>
      </div>
      <span class="post-card__time">${relTime(post.created_at)}</span>
    </div>
    <div class="post-card__text">${esc(post.content)}</div>
    ${(post.tags || []).length ? `<div class="post-card__tags tags">${post.tags.map((t) => `<span class="tag">#${esc(t)}</span>`).join('')}</div>` : ''}
    <div class="post-card__footer">
      <span class="post-action">${icon('heart')} ${likes.length}</span>
      <span class="post-action">${icon('comment')} ${comments.length}</span>
      <span class="post-action" style="margin-left:auto">${clockTime(post.created_at)}</span>
    </div>
    ${comments.slice(-3).map((c) => commentRow(state, c)).join('')}
  </article>`;
}

function trendList(state) {
  const people = state.participants
    .filter((p) => p.status !== 'eliminated')
    .slice()
    .sort((a, b) => b.reputation - a.reputation)
    .slice(0, 6);
  return people.map((p, i) => `
    <div class="trending__item">
      <span class="trending__rank">${i + 1}</span>
      <a class="trending__name" href="#/participant/${p.id}">${esc(p.name)}</a>
      <span class="trending__count">${p.reputation} REP</span>
    </div>`).join('');
}

function skullWatch(state) {
  if (!state.top_skulled.length) {
    return '<div class="empty" style="padding:16px 8px">No skulls on the board yet.</div>';
  }
  return state.top_skulled.slice(0, 6).map((p) => `
    <div class="trending__item">
      <span class="trending__rank" style="color:#df5b5b">${icon('skull')}</span>
      <a class="trending__name" href="#/participant/${p.id}">${esc(p.name)}</a>
      <span class="trending__count">${p.skulls == null ? 'SEALED' : `${p.skulls} SKULLS`}</span>
    </div>`).join('');
}

export function render(state) {
  const posts = state.posts;
  const categories = new Set();
  posts.forEach((post) => (post.tags || []).forEach((t) => categories.add(t)));
  return `
    <div class="page-head">
      <div class="page-head__left">
        <div class="eyebrow">THE FEED · ${posts.length} POSTS</div>
        <h1 class="page-title">What the room <em>says out loud.</em></h1>
        <p class="page-sub">Posts are public. The feed is where contestants perform confidence, test the room, and accidentally reveal what they actually think.</p>
      </div>
      <div class="page-head__aside">
        <span class="chip chip--green">${posts.length} POSTS</span>
        <span class="chip">${state.stats.online} ONLINE</span>
      </div>
    </div>

    <div class="feed-layout">
      <div>
        <div class="cast-toolbar">
          <div class="filter-tabs" id="feed-sort">
            <button class="filter-tab ${feedSort === 'recent' ? 'is-active' : ''}" data-sort="recent" type="button">LATEST</button>
            <button class="filter-tab ${feedSort === 'likes' ? 'is-active' : ''}" data-sort="likes" type="button">MOST LIKED</button>
            <button class="filter-tab ${feedSort === 'comments' ? 'is-active' : ''}" data-sort="comments" type="button">MOST DISCUSSED</button>
          </div>
          <div class="cast-toolbar__right"><span class="panel__meta">${categories.size} TOPICS IN PLAY</span></div>
        </div>
        <div class="feed-list" id="feed-list">
          ${posts.length ? posts.map((post) => postCard(state, post)).join('') : `<div class="empty"><strong>The feed is empty.</strong>No one has posted yet. The simulation will fill it as the room settles.</div>`}
        </div>
      </div>

      <aside class="feed-aside">
        <div class="panel">
          <div class="panel__head"><span class="panel__title">MOST TRUSTED</span><span class="panel__meta">REPUTATION</span></div>
          <div class="panel__body" style="padding-top:6px;padding-bottom:8px">${trendList(state)}</div>
        </div>
        <div class="panel" style="margin-top:14px">
          <div class="panel__head"><span class="panel__title">SKULL WATCH</span><a class="section-link" href="#/voting">BOARD</a></div>
          <div class="panel__body" style="padding-top:6px;padding-bottom:8px">${skullWatch(state)}</div>
        </div>
        <div class="panel" style="margin-top:14px">
          <div class="panel__head"><span class="panel__title">THE BOARD SAYS</span></div>
          <div class="panel__body" style="padding-top:6px;padding-bottom:8px">
            ${state.announcements.slice(0, 4).map((a) => `<div class="announcement"><div class="announcement__meta"><span class="announcement__kind">${esc((a.kind || '').toUpperCase())}</span><span class="announcement__time">${relTime(a.created_at)}</span></div><div class="announcement__title">${esc(a.title)}</div></div>`).join('') || '<div class="dim mono" style="font-size:8px">No announcements.</div>'}
          </div>
        </div>
        <div class="observer-note" style="margin-top:14px">${icon('eye')} OBSERVER FEED. ${store.host ? 'HOST CLEARANCE IS ACTIVE.' : 'HOST CLEARANCE UNLOCKS PRIVATE CONTEXT.'}</div>
      </aside>
    </div>`;
}

function applySort(root, sort) {
  const list = root.querySelector('#feed-list');
  if (!list) return;
  const cards = Array.from(list.querySelectorAll('.post-card'));
  cards.sort((a, b) => {
    if (sort === 'likes') return Number(b.dataset.likes) - Number(a.dataset.likes);
    if (sort === 'comments') return Number(b.dataset.comments) - Number(a.dataset.comments);
    return new Date(b.dataset.time).getTime() - new Date(a.dataset.time).getTime();
  });
  cards.forEach((card) => list.appendChild(card));
}

export function mount(root) {
  applySort(root, feedSort);
  root.querySelectorAll('#feed-sort .filter-tab').forEach((button) => {
    button.addEventListener('click', () => {
      feedSort = button.dataset.sort;
      root.querySelectorAll('#feed-sort .filter-tab').forEach((b) => b.classList.toggle('is-active', b === button));
      applySort(root, feedSort);
    });
  });
  return undefined;
}
