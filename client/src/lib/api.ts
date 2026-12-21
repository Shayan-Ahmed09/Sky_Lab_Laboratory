const API_BASE = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/+$/, '');

export class ApiError extends Error {
  status: number;
  code: string;
  details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

type TokenProvider = () => Promise<string | null> | string | null;

let tokenProvider: TokenProvider = () => {
  try {
    return localStorage.getItem('skylab.token');
  } catch {
    return null;
  }
};

let unauthorizedHandler: (() => void) | null = null;

export function setTokenProvider(provider: TokenProvider): void {
  tokenProvider = provider;
}

export function setUnauthorizedHandler(handler: (() => void) | null): void {
  unauthorizedHandler = handler;
}

export function clearStoredToken(): void {
  try {
    localStorage.removeItem('skylab.token');
  } catch {
    /* storage may be unavailable */
  }
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: unknown;
  signal?: AbortSignal;
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const token = await tokenProvider();
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;

  let body: BodyInit | undefined;
  if (options.body instanceof FormData) {
    body = options.body;
  } else if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(options.body);
  }

  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      method: options.method ?? 'GET',
      headers,
      body,
      signal: options.signal,
    });
  } catch (error) {
    if ((error as Error).name === 'AbortError') throw error;
    throw new ApiError(
      0,
      'NETWORK_ERROR',
      'We could not reach the SkyLab server. Check your connection and try again.',
    );
  }

  if (response.status === 204) return undefined as T;

  let payload: any = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (!response.ok) {
    const code = payload?.error?.code ?? 'REQUEST_FAILED';
    const message =
      payload?.error?.message ??
      (response.status >= 500
        ? 'The SkyLab server could not complete this request. Please try again.'
        : 'This request could not be completed.');
    if (response.status === 401) {
      clearStoredToken();
      unauthorizedHandler?.();
    }
    throw new ApiError(response.status, code, message, payload?.error?.details);
  }

  return (payload?.data ?? payload) as T;
}

export function qs(params: Record<string, string | number | boolean | undefined | null>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === '') continue;
    search.set(key, String(value));
  }
  const result = search.toString();
  return result ? `?${result}` : '';
}

function parseApiError(status: number, payload: any): ApiError {
  const code = payload?.error?.code ?? 'REQUEST_FAILED';
  const message =
    payload?.error?.message ??
    (status >= 500
      ? 'The SkyLab server could not complete this request. Please try again.'
      : 'This request could not be completed.');
  if (status === 401) {
    clearStoredToken();
    unauthorizedHandler?.();
  }
  return new ApiError(status, code, message, payload?.error?.details);
}

function fileNameFromDisposition(header: string | null, fallback: string): string {
  if (!header) return fallback;
  const match = /filename\*?=(?:UTF-8'')?["']?([^"';]+)["']?/i.exec(header);
  if (!match?.[1]) return fallback;
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return match[1];
  }
}

/**
 * Download an authenticated binary response (CSV export) as a Blob and hand
 * back the server-provided file name.
 */
export async function apiDownload(
  path: string,
  fallbackName: string,
): Promise<{ blob: Blob; fileName: string }> {
  const token = await tokenProvider();
  const headers: Record<string, string> = { Accept: '*/*' };
  if (token) headers.Authorization = `Bearer ${token}`;
  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, { headers });
  } catch {
    throw new ApiError(
      0,
      'NETWORK_ERROR',
      'We could not reach the SkyLab server. Check your connection and try again.',
    );
  }
  if (!response.ok) {
    let payload: any = null;
    try {
      payload = await response.json();
    } catch {
      payload = null;
    }
    throw parseApiError(response.status, payload);
  }
  const blob = await response.blob();
  return {
    blob,
    fileName: fileNameFromDisposition(response.headers.get('Content-Disposition'), fallbackName),
  };
}

/**
 * Multipart upload using XMLHttpRequest so callers can display real upload
 * progress. Falls back to the exact same error contract as apiRequest.
 */
export async function apiUpload<T>(
  path: string,
  form: FormData,
  onProgress?: (percent: number) => void,
): Promise<T> {
  const token = await tokenProvider();
  return new Promise<T>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${API_BASE}${path}`);
    xhr.setRequestHeader('Accept', 'application/json');
    if (token) xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && onProgress) {
        onProgress(Math.min(100, Math.round((event.loaded / event.total) * 100)));
      }
    };
    xhr.onerror = () => {
      reject(
        new ApiError(
          0,
          'NETWORK_ERROR',
          'We could not reach the SkyLab server. Check your connection and try again.',
        ),
      );
    };
    xhr.onload = () => {
      let payload: any = null;
      try {
        payload = xhr.responseText ? JSON.parse(xhr.responseText) : null;
      } catch {
        payload = null;
      }
      if (xhr.status < 200 || xhr.status >= 300) {
        reject(parseApiError(xhr.status, payload));
        return;
      }
      onProgress?.(100);
      resolve((payload?.data ?? payload) as T);
    };
    xhr.send(form);
  });
}
