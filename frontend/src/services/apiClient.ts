/**
 * API Client Layer — Connects NUVEE frontend to the FastAPI backend.
 */

const rawApiBaseUrl = import.meta.env.VITE_API_BASE_URL?.trim();
export const API_BASE_URL = (rawApiBaseUrl || 'http://localhost:8000/api/v1').replace(/\/+$/, '');

const API_ORIGIN = API_BASE_URL.replace(/\/api\/v1$/, '');

/**
 * Resolves backend-served `/uploads/...` URLs against the configured API origin
 * in production (Vercel -> Render), while leaving static `/images/...` assets
 * and absolute URLs untouched.
 */
export function resolveAssetUrl(url: string): string {
  if (!url) return url;
  if (url.startsWith('/uploads/')) {
    return `${API_ORIGIN}${url}`;
  }
  return url;
}

export interface ApiRequestOptions extends RequestInit {
  token?: string | null;
}

export async function apiRequest<T>(
  endpoint: string,
  options: ApiRequestOptions = {}
): Promise<T> {
  const { token, headers, ...rest } = options;

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${endpoint}`, {
      ...rest,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...headers,
      },
    });
  } catch {
    throw new Error('Unable to reach the NUVEE server. Please try again in a moment.');
  }

  if (!response.ok) {
    let message = `Request failed with status ${response.status}`;
    try {
      const data = await response.json();
      if (typeof data?.detail === 'string') {
        message = data.detail;
      } else if (Array.isArray(data?.detail) && data.detail.length > 0) {
        message = data.detail[0]?.msg ?? message;
      }
    } catch {
      const text = await response.text().catch(() => '');
      if (text) message = text;
    }
    throw new Error(message);
  }

  return response.json() as Promise<T>;
}
