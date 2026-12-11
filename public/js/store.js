/* THE EXPERIMENT — API client, auth token and shared state store. */

const TOKEN_KEY = 'te_host_token';
const listeners = new Set();

export const store = {
  token: localStorage.getItem(TOKEN_KEY) || '',
  state: null,
  host: false,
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

  setToken(token) {
    this.token = token || '';
    if (this.token) localStorage.setItem(TOKEN_KEY, this.token);
    else localStorage.removeItem(TOKEN_KEY);
  },

  async request(path, { method = 'GET', body = null, auth = false } = {}) {
    const headers = { Accept: 'application/json' };
    if (body != null) headers['Content-Type'] = 'application/json';
    if (auth && this.token) headers.Authorization = `Bearer ${this.token}`;
    let response;
    try {
      response = await fetch(path, {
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
      const message = (payload && (payload.error || payload.message)) || `Request failed (${response.status}).`;
      throw new Error(message);
    }
    return payload;
  },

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
      this.loadError = '';
      if (!this.host && wasHost && this.token) {
        // The server restarted or the token expired.
        this.setToken('');
      }
      // Avoid rebuilding the whole page when a poll returns the exact same
      // room. This keeps open menus, focus, and controls stable between ticks.
      if (previousVersion === null || previousVersion !== data.version || wasHost !== this.host) {
        this.emit({ type: 'state' });
      }
      return data;
    } catch (error) {
      this.loadError = error.message;
      this.emit({ type: 'error', error });
      throw error;
    } finally {
      this.loading = false;
    }
  },

  async login(code) {
    const result = await this.request('/api/admin/login', {
      method: 'POST',
      body: { code },
    });
    if (!result || !result.ok) throw new Error((result && result.error) || 'Host code rejected.');
    this.setToken(result.token);
    await this.loadState({ silent: true });
    return result;
  },

  async logout() {
    try {
      await this.request('/api/admin/logout', { method: 'POST', auth: true });
    } catch (error) {
      /* token is cleared locally regardless */
    }
    this.setToken('');
    this.host = false;
    await this.loadState({ silent: true });
  },

  async action(action, payload = {}) {
    const result = await this.request('/api/admin/action', {
      method: 'POST',
      body: { action, payload },
      auth: true,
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
