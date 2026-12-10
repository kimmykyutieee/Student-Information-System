// API client. The server address comes from config.js. The token is kept in memory only,
// so closing the app logs you out.
import { SERVER_URL } from './config';

const base = SERVER_URL.trim().replace(/\/+$/, '');
let token = null;

export const setToken = (t) => { token = t; };

export async function api(method, path, body) {
  let res;
  try {
    res = await fetch(base + '/api' + path, {
      method,
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new Error('Cannot reach the server. Check your internet or Wi-Fi connection and try again.');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Request failed.');
  return data;
}
