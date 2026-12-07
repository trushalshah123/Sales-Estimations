'use client';

export const API_URL = (process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:9002/api').replace(/\/$/, '');
/** Origin of the API (for `/uploads/...` URLs). */
export const API_ORIGIN = API_URL.replace(/\/api$/, '');

const TOKEN_KEY = 'gruen-field-token';

export const tokenStore = {
  get: () => (typeof window === 'undefined' ? null : window.localStorage.getItem(TOKEN_KEY)),
  set: (t: string) => window.localStorage.setItem(TOKEN_KEY, t),
  clear: () => window.localStorage.removeItem(TOKEN_KEY),
};

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const headers: Record<string, string> = {};
  const token = tokenStore.get();
  if (token) headers.Authorization = `Bearer ${token}`;
  let payload: BodyInit | undefined;
  if (body instanceof FormData) payload = body;
  else if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }
  const res = await fetch(`${API_URL}${path}`, { method, headers, body: payload });
  if (res.status === 401 && typeof window !== 'undefined' && !path.startsWith('/auth/login')) {
    tokenStore.clear();
    window.location.href = '/';
  }
  const text = await res.text();
  const data = text ? JSON.parse(text) : null;
  if (!res.ok) {
    const msg = Array.isArray(data?.message) ? data.message.map((m: { message?: string } | string) => (typeof m === 'string' ? m : m.message)).join(', ') : data?.message;
    throw new ApiError(res.status, msg || `Request failed (${res.status})`);
  }
  return data as T;
}

/** Typed fetch helpers. Paths are relative to `/api`, e.g. `api.get<JobSummary[]>('/jobs/today')`. */
export const api = {
  get: <T>(path: string) => request<T>('GET', path),
  post: <T>(path: string, body?: unknown) => request<T>('POST', path, body ?? {}),
  patch: <T>(path: string, body?: unknown) => request<T>('PATCH', path, body ?? {}),
  put: <T>(path: string, body?: unknown) => request<T>('PUT', path, body ?? {}),
  del: <T>(path: string) => request<T>('DELETE', path),
  /** Upload one file to `/files`; returns `{url,name,mime}` (url relative to API origin). */
  upload: (file: File | Blob, name = 'upload.bin') => {
    const fd = new FormData();
    fd.append('file', file, file instanceof File ? file.name : name);
    return request<{ url: string; name: string; mime: string }>('POST', '/files', fd);
  },
};

/** Absolute URL for a file path returned by the API (`/uploads/...`). */
export const fileUrl = (url: string) => (url.startsWith('http') || url.startsWith('data:') ? url : `${API_ORIGIN}${url}`);
