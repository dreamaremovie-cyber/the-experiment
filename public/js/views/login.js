/* THE EXPERIMENT — host clearance login. */

import { icon, esc, toast, experimentState } from '../ui.js';
import { store } from '../store.js';

export function render(state) {
  const host = store.host;
  const stats = state.stats;
  const live = experimentState(state.experiment);
  const room = state.room || {};
  const roomCode = room.code || store.roomCode || '—';
  return `
  <div class="login">
    <div class="login__left">
      <div class="login__brand">
        <img src="assets/logo.svg" alt="">
        <div class="login__brand-text">
          <strong>THE EXPERIMENT</strong>
          <span>PRIVATE EXPERIMENTAL PLATFORM</span>
        </div>
      </div>

      <div class="login__hero">
        <div class="login__eyebrow">${esc(roomCode)} · FORMAT: STARFALLEN</div>
        <h1 class="login__title">THE<br><span>EXPERIMENT</span></h1>
        <div class="login__rule"></div>
        <p class="login__copy">Thirty contestants. One board. Every mind in the room is simulated with its own memories, loyalties and grudges. The public can watch. Only the host can move the board.</p>
      </div>

      <div class="login__bottom">
        <div class="login__stat">
          <div class="login__stat-item"><strong>${stats.total}</strong><span>INVITED</span></div>
          <div class="login__stat-item"><strong>${stats.active + stats.jury}</strong><span>REMAINING</span></div>
          <div class="login__stat-item"><strong>${stats.online}</strong><span>ONLINE</span></div>
        </div>
        <div class="login__warning">THE BOARD DOES NOT EXPLAIN ITSELF. NO TRIAL. NO DEFENSE. THE EXPERIMENT ONLY COUNTS.</div>
      </div>
    </div>

    <div class="login__right">
      <div class="login__card">
        <div class="login__card-mark">
          <span>HOST CLEARANCE · ${esc(roomCode)}</span>
          <span class="live-pill ${live.live}"><span class="pulse-dot"></span>${live.label}</span>
        </div>
        ${host ? `
          <h2>You are the host.</h2>
          <p>This device already holds a valid host token. The room is open. Private thoughts, votes and the control room are available.</p>
          <div class="form-stack">
            <a class="btn btn--red btn--wide" href="#/home">${icon('arrow')} ENTER THE ROOM</a>
            <a class="btn btn--wide" href="#/control">EXPERIMENT CONTROL</a>
            <a class="btn btn--wide" href="#/admin">ADMINISTRATOR PANEL</a>
            <button class="btn btn--ghost btn--wide" type="button" id="login-logout">${icon('logout')} SIGN OUT</button>
          </div>
          <div class="login__note">Signed in with the server-configured host token. Tokens last seven days on this device.</div>
        ` : `
          <h2>Enter the room.</h2>
          <p>The four-letter host code unlocks announcements, challenges, twists, voting, dismissals and every private thought in the experiment.</p>
          <form id="login-form">
            <div class="code-input" id="code-input">
              <input type="text" inputmode="text" maxlength="1" autocomplete="off" autocapitalize="characters" spellcheck="false" aria-label="Host code letter 1">
              <input type="text" inputmode="text" maxlength="1" autocomplete="off" autocapitalize="characters" spellcheck="false" aria-label="Host code letter 2">
              <input type="text" inputmode="text" maxlength="1" autocomplete="off" autocapitalize="characters" spellcheck="false" aria-label="Host code letter 3">
              <input type="text" inputmode="text" maxlength="1" autocomplete="off" autocapitalize="characters" spellcheck="false" aria-label="Host code letter 4">
            </div>
            <div class="login__error" id="login-error"></div>
            <button class="btn btn--red btn--wide" type="submit" id="login-submit">${icon('lock')} UNLOCK HOST ACCESS</button>
          </form>
          <div class="login__note">The host code is <strong>four letters</strong>, configured server-side by whoever started the experiment. It works from any device on this network.</div>
          <div class="login__back"><a class="section-link" href="#/home">CONTINUE AS OBSERVER</a></div>
        `}
      </div>
    </div>
  </div>

  <footer class="site-footer">
    <div class="site-footer__made">Made by <strong>Mychal and Arsema</strong></div>
    <div class="site-footer__meta">ROOM ${esc(roomCode)} · FORMAT STARFALLEN · OBSERVER ACCESS IS ALWAYS FREE</div>
  </footer>`;
}

export function mount(root) {
  const logout = root.querySelector('#login-logout');
  if (logout) {
    logout.addEventListener('click', async () => {
      await store.logout();
      toast('Host access closed.', 'ok');
      location.hash = '#/home';
    });
    return undefined;
  }

  const form = root.querySelector('#login-form');
  if (!form) return undefined;
  const inputs = Array.from(root.querySelectorAll('#code-input input'));
  const error = root.querySelector('#login-error');
  const submit = root.querySelector('#login-submit');

  const value = () => inputs.map((input) => input.value.trim().toUpperCase()).join('');

  inputs.forEach((input, index) => {
    input.addEventListener('input', () => {
      input.value = input.value.replace(/[^a-zA-Z]/g, '').toUpperCase().slice(-1);
      if (input.value && index < inputs.length - 1) inputs[index + 1].focus();
      error.textContent = '';
    });
    input.addEventListener('keydown', (event) => {
      if (event.key === 'Backspace' && !input.value && index > 0) {
        inputs[index - 1].focus();
        inputs[index - 1].value = '';
        event.preventDefault();
      }
      if (event.key === 'ArrowLeft' && index > 0) inputs[index - 1].focus();
      if (event.key === 'ArrowRight' && index < inputs.length - 1) inputs[index + 1].focus();
      if (event.key === 'Enter') {
        event.preventDefault();
        form.requestSubmit();
      }
    });
    input.addEventListener('paste', (event) => {
      event.preventDefault();
      const text = (event.clipboardData?.getData('text') || '').replace(/[^a-zA-Z]/g, '').toUpperCase();
      if (!text) return;
      text.slice(0, inputs.length).split('').forEach((char, i) => {
        if (inputs[i]) inputs[i].value = char;
      });
      const next = inputs[Math.min(text.length, inputs.length - 1)];
      next?.focus();
      error.textContent = '';
    });
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const code = value();
    if (code.length !== 4) {
      error.textContent = 'Enter all four letters of the host code.';
      return;
    }
    submit.disabled = true;
    error.textContent = '';
    try {
      await store.login(code);
      toast('Host clearance granted.', 'ok');
      location.hash = '#/home';
    } catch (err) {
      error.textContent = err.message;
      inputs.forEach((input) => { input.value = ''; });
      inputs[0].focus();
      submit.disabled = false;
    }
  });

  setTimeout(() => inputs[0]?.focus(), 120);
  return undefined;
}
