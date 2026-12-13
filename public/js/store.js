/* THE EXPERIMENT — API client, room selection, auth tokens and shared state. */

const TOKEN_PREFIX = 'te_host_token:';
const ROOM_KEY = 'te_room';
const listeners = new Set();

function readToken(code) {
  if (!code) return '';
  return localStorage.getItem(TOKEN_PREFIX + code) || '';
}

export const store = {
  token: '',
  roomCode: '',
  room: null,
  rooms: [],
  roomsSignature: '',
  officialCode: 'MAIN',
  state: null,
  host: false,
  screen: 'landing', // landing | lobby | app
  ready: false,
  loading: false,
  loadError: '',

  subscribe(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  },

  emit(meta = {}) {
    listeners.forEach((fn) => {
      try {
        fn(this.state, meta);
      } catch (error) {
        console.error(error);
      }
    });
  },

  setRoom(code) {
    this.roomCode = String(code || '').trim().toUpperCase();
    if (this.roomCode) localStorage.setItem(ROOM_KEY, this.roomCode);
    else localStorage.removeItem(ROOM_KEY);
    this.token = readToken(this.roomCode);
  },

  clearRoom() {
    this.roomCode = '';
    localStorage.removeItem(ROOM_KEY);
    localStorage.removeItem('te_host_token');
    this.token = '';
    this.room = null;
    this.state = null;
    this.host = false;
  },

  setTokenFor(code, token) {
    code = String(code || '').trim().toUpperCase();
    if (!code) return;
    if (token) localStorage.setItem(TOKEN_PREFIX + code, token);
    else localStorage.removeItem(TOKEN_PREFIX + code);
    if (code === this.roomCode) this.token = token || '';
  },

  setToken(token) {
    this.setTokenFor(this.roomCode, token);
  },

  async request(path, { method = 'GET', body = null, auth = false, room = true } = {}) {
    let url = path;
    if (room && this.roomCode) {
      url += (url.includes('?') ? '&' : '?') + 'room=' + encodeURIComponent(this.roomCode);
    }
    const headers = { Accept: 'application/json' };
    if (body != null) headers['Content-Type'] = 'application/json';
    if (auth && this.token) headers.Authorization = `Bearer ${this.token}`;
    let response;
    try {
      response = await fetch(url, {
        method,
        headers,
        body: body == null ? undefined : JSON.stringify(body),
        cache: 'no-store',
      });
    } catch (error) {
      throw new Error('The room is unreachable. Is the server running?');
    }
    let payload = null;
    const text = await response.text();
    if (text) {
      try {
        payload = JSON.parse(text);
      } catch (error) {
        payload = null;
      }
    }
    if (!response.ok) {
      if (response.status === 401 && auth) {
        this.setToken('');
        this.host = false;
      }
      const error = new Error((payload && (payload.error || payload.message)) || `Request failed (${response.status}).`);
      error.status = response.status;
      error.payload = payload || {};
      throw error;
    }
    return payload;
  },

  /* ---------------------------------------------------------------- */
  /* Lobby and rooms                                                   */
  /* ---------------------------------------------------------------- */

  async loadRooms({ silent = false } = {}) {
    const data = await this.request('/api/rooms', { room: false });
    this.rooms = (data && data.rooms) || [];
    this.officialCode = (data && data.official) || this.officialCode;
    const signature = this.rooms.map((room) => `${room.code}:${room.status}:${room.name}:${room.stats ? room.stats.round + '/' + room.stats.active : ''}`).join('|');
    const changed = signature !== this.roomsSignature;
    this.roomsSignature = signature;
    if (!silent || changed) this.emit({ type: 'rooms' });
    return this.rooms;
  },

  async loadRoomDetail(code = this.roomCode) {
    code = String(code || '').trim().toUpperCase();
    const data = await this.request(`/api/rooms/${encodeURIComponent(code)}`, { auth: true, room: false });
    const room = data && data.room;
    if (code === this.roomCode) this.room = room;
    return room;
  },

  async boot() {
    this.ready = false;
    await this.loadRooms({ silent: true });
    const queryRoom = new URLSearchParams(location.search).get('room');
    const saved = localStorage.getItem(ROOM_KEY) || '';
    const wanted = String(queryRoom || saved || '').trim().toUpperCase();
    if (wanted) {
      this.setRoom(wanted);
      try {
        await this.openRoom(wanted, { silent: true, quiet: true });
      } catch (error) {
        // A stale saved room should not trap the visitor.
        this.clearRoom();
        this.screen = 'landing';
        this.loadError = error.status === 404 ? '' : error.message;
      }
    } else {
      this.screen = 'landing';
    }
    this.ready = true;
    this.emit({ type: 'boot' });
    return this.screen;
  },

  async openRoom(code, { silent = false, quiet = false } = {}) {
    code = String(code || '').trim().toUpperCase();
    if (!/^[A-Z0-9]{4}$/.test(code)) throw new Error('Room codes are four letters or numbers.');
    this.setRoom(code);
    this.state = null;
    this.host = false;
    this.screen = 'lobby';
    this.loadError = '';
    let room;
    try {
      room = await this.loadRoomDetail(code);
    } catch (error) {
      if (error.status === 404) this.clearRoom();
      throw error;
    }
    if (room.status === 'live') {
      const state = await this.loadState({ silent: true });
      if (!state) return this.room;
      this.screen = 'app';
    } else {
      this.screen = 'lobby';
    }
    if (!silent) this.emit({ type: 'room' });
    if (!quiet) this.loadRooms({ silent: true }).catch(() => {});
    return this.room;
  },

  async createRoom(name, hostCode) {
    const result = await this.request('/api/rooms/create', {
      method: 'POST',
      body: { name, host_code: hostCode || '' },
      room: false,
    });
    if (!result || !result.ok) throw new Error((result && result.error) || 'The room could not be created.');
    const room = result.room;
    this.setRoom(room.code);
    this.setTokenFor(room.code, result.token);
    this.room = { ...room, host_code: result.host_code || room.host_code };
    this.state = null;
    this.host = false;
    this.screen = 'lobby';
    this.loadRooms({ silent: true }).catch(() => {});
    this.emit({ type: 'room' });
    return this.room;
  },

  async hostLogin(code, roomCode) {
    roomCode = String(roomCode || this.roomCode || this.officialCode).trim().toUpperCase();
    const result = await this.request('/api/admin/login', {
      method: 'POST',
      body: { code, room: roomCode },
      room: false,
    });
    if (!result || !result.ok) throw new Error((result && result.error) || 'Host code rejected.');
    this.setTokenFor(roomCode, result.token);
    await this.openRoom(roomCode);
    return result;
  },

  async login(code) {
    return this.hostLogin(code, this.roomCode);
  },

  async logout() {
    try {
      await this.request('/api/admin/logout', { method: 'POST', auth: true });
    } catch (error) {
      /* token is cleared locally regardless */
    }
    this.setTokenFor(this.roomCode, '');
    this.token = '';
    this.host = false;
    if (this.room && this.room.status === 'live') {
      try { await this.loadState({ silent: true }); } catch (error) { /* observer fallback */ }
    } else {
      try { await this.loadRoomDetail(); } catch (error) { /* keep last detail */ }
    }
    this.emit({ type: 'host' });
  },

  async startRoom() {
    if (!this.roomCode) throw new Error('Choose a room first.');
    const result = await this.request('/api/rooms/start', {
      method: 'POST',
      body: { room: this.roomCode },
      auth: true,
      room: false,
    });
    if (!result || !result.ok) throw new Error((result && result.error) || 'The room could not start.');
    this.room = result.room || this.room;
    const state = await this.loadState({ silent: true });
    if (state) this.screen = 'app';
    this.loadRooms({ silent: true }).catch(() => {});
    this.emit({ type: 'started' });
    return this.room;
  },

  async leaveRoom() {
    this.clearRoom();
    this.screen = 'landing';
    this.loadError = '';
    try {
      await this.loadRooms({ silent: true });
    } catch (error) {
      /* offline landing still renders */
    }
    if (location.search) history.replaceState({}, '', location.pathname + '#/');
    else location.hash = '#/';
    this.emit({ type: 'leave' });
  },

  async refreshLobby() {
    if (!this.roomCode) return this.screen;
    try {
      const before = JSON.stringify(this.room && {
        status: this.room.status,
        host_code: this.room.host_code,
        name: this.room.name,
        started_at: this.room.started_at,
      });
      const detail = await this.loadRoomDetail();
      const after = JSON.stringify(detail && {
        status: detail.status,
        host_code: detail.host_code,
        name: detail.name,
        started_at: detail.started_at,
      });
      if (detail && detail.status === 'live' && this.screen !== 'app') {
        const state = await this.loadState({ silent: true });
        if (state) {
          this.screen = 'app';
          this.emit({ type: 'room-live' });
        }
      } else if (this.screen === 'lobby' && before !== after) {
        this.emit({ type: 'lobby' });
      }
    } catch (error) {
      if (error.status === 404) {
        this.clearRoom();
        this.screen = 'landing';
        await this.loadRooms({ silent: true }).catch(() => {});
        this.emit({ type: 'room-gone' });
      }
    }
    return this.screen;
  },

  async poll() {
    if (this.screen === 'app') return this.loadState({ silent: true });
    if (this.screen === 'lobby') return this.refreshLobby();
    return this.loadRooms({ silent: true });
  },

  /* ---------------------------------------------------------------- */
  /* Live experiment state                                             */
  /* ---------------------------------------------------------------- */

  async loadState({ silent = false } = {}) {
    if (this.loading) return this.state;
    this.loading = true;
    if (!silent) this.emit({ type: 'loading' });
    try {
      const data = await this.request('/api/state', { auth: true });
      const previousVersion = this.state ? this.state.version : null;
      const wasHost = this.host;
      this.state = data;
      this.host = Boolean(data && data.host);
      if (data && data.room) this.room = data.room;
      this.screen = 'app';
      this.loadError = '';
      if (!this.host && wasHost && this.token) {
        this.setToken('');
      }
      // Avoid rebuilding the whole page when a poll returns the exact same room.
      if (previousVersion === null || previousVersion !== data.version || wasHost !== this.host) {
        this.emit({ type: 'state' });
      }
      return data;
    } catch (error) {
      const payload = error.payload || {};
      if (payload.code === 'ROOM_NOT_STARTED') {
        if (!this.room) this.room = payload.room;
        else this.room = { ...this.room, ...payload.room };
        this.state = null;
        this.host = false;
        this.screen = 'lobby';
        this.loadError = '';
        this.emit({ type: 'lobby' });
        return null;
      }
      if (payload.code === 'ROOM_NOT_FOUND') {
        this.clearRoom();
        this.screen = 'landing';
        this.loadRooms({ silent: true }).catch(() => {});
        this.emit({ type: 'room-gone' });
        return null;
      }
      this.loadError = error.message;
      this.emit({ type: 'error', error });
      throw error;
    } finally {
      this.loading = false;
    }
  },

  async action(action, payload = {}) {
    const result = await this.request('/api/admin/action', {
      method: 'POST',
      body: { action, payload, room: this.roomCode },
      auth: true,
      room: false,
    });
    if (!result || !result.ok) throw new Error((result && result.error) || 'The board rejected that action.');
    await this.loadState({ silent: true });
    return result;
  },

  async dossier(id) {
    return this.request(`/api/dossier/${encodeURIComponent(id)}`, { auth: true });
  },

  async hostMeta() {
    return this.request('/api/host/meta', { auth: true });
  },

  participant(id) {
    if (!this.state) return null;
    return this.state.participants.find((p) => p.id === Number(id)) || null;
  },

  conversation(id) {
    if (!this.state) return null;
    return this.state.conversations.find((c) => c.id === Number(id)) || null;
  },
};
