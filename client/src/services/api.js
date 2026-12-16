/** One fetch wrapper for every API call. The session lives in an HttpOnly cookie. */
export class ApiError extends Error {
  constructor(status, message, fields = {}) {
    super(message);
    this.status = status;
    this.fields = fields;
  }
}

/* A small log of real requests, shown on the Home page (carried over from Assignment 2). */
let log = [];
const listeners = new Set();
export const subscribeLog = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
export const readLog = () => log;
function record(entry) {
  log = [{ ...entry, key: `${Date.now()}-${Math.random()}` }, ...log].slice(0, 8);
  listeners.forEach((fn) => fn());
}

async function request(method, path, body) {
  const isForm = body instanceof FormData;
  const headers = { Accept: 'application/json', 'X-Requested-With': 'XMLHttpRequest' };
  if (body !== undefined && !isForm) headers['Content-Type'] = 'application/json';

  const started = performance.now();
  let response;
  try {
    response = await fetch(`/api${path}`, {
      method, headers, credentials: 'same-origin',
      body: body === undefined ? undefined : isForm ? body : JSON.stringify(body)
    });
  } catch {
    record({ method, path: `/api${path}`, status: 0, ms: Math.round(performance.now() - started) });
    throw new ApiError(0, 'Cannot reach the server. Check that the API is running and try again.');
  }
  record({ method, path: `/api${path}`, status: response.status, ms: Math.round(performance.now() - started) });

  const payload = await response.json().catch(() => null);
  if (response.ok && payload) return payload.data;

  if (response.status === 401 && !path.startsWith('/auth/')) window.dispatchEvent(new Event('session-ended'));
  throw new ApiError(response.status,
    payload?.error?.message || 'The server is not responding correctly. Is the API running?',
    payload?.error?.fields);
}

export const api = {
  get: (path, query) => {
    const params = new URLSearchParams(Object.entries(query || {}).filter(([, v]) => v !== '' && v != null));
    return request('GET', params.size ? `${path}?${params}` : path);
  },
  post: (path, body = {}) => request('POST', path, body),
  put: (path, body) => request('PUT', path, body),
  patch: (path, body = {}) => request('PATCH', path, body),
  delete: (path) => request('DELETE', path)
};

export const photoUrl = (version) => `/api/profile/me/photo?v=${version}`;
