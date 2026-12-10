// Tiny API client. The token lives in sessionStorage, so closing the tab logs you out.
let token = null;
try { token = sessionStorage.getItem('sis_token'); } catch { /* storage blocked */ }

export const setToken = (t) => {
  token = t;
  try { t ? sessionStorage.setItem('sis_token', t) : sessionStorage.removeItem('sis_token'); } catch { /* ignore */ }
};
export const hasToken = () => !!token;

export async function api(method, path, body) {
  const res = await fetch('/api' + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || 'Request failed.');
    err.status = res.status;
    throw err;
  }
  return data;
}
