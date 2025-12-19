// Helper centralizado para construir la URL del backend y hacer fetch
// En producción (Render): usa VITE_API_HOST (viene del render.yaml)
// En desarrollo: usa el proxy de Vite con prefijo /api

const RAW_HOST = import.meta.env?.VITE_API_HOST;

// Si viene un host sin esquema, anteponer https://
const API_BASE = RAW_HOST
  ? (RAW_HOST.startsWith('http') ? RAW_HOST : `https://${RAW_HOST}`)
  : '/api';

export function apiUrl(path = '') {
  const p = String(path || '');
  return `${API_BASE}${p.startsWith('/') ? '' : '/'}${p}`;
}

export function apiFetch(path, options) {
  return fetch(apiUrl(path), options);
}

export function apiDownload(path) {
  window.location.href = apiUrl(path);
}

export { API_BASE };
