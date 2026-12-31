export const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? '/api';

interface ApiErrorBody {
  message?: string;
}

export const UNAUTHORIZED_EVENT = 'fo:unauthorized';

export async function apiRequest<T>(
  path: string,
  init?: RequestInit & { skipUnauthorizedBroadcast?: boolean },
): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers as Record<string, string> | undefined),
    },
  });

  if (!response.ok) {
    if (
      response.status === 401 &&
      !init?.skipUnauthorizedBroadcast &&
      !path.startsWith('/auth/login') &&
      !path.startsWith('/auth/me')
    ) {
      window.dispatchEvent(new CustomEvent(UNAUTHORIZED_EVENT));
    }

    let errorMessage = `Lỗi kết nối máy chủ (HTTP ${response.status}).`;
    try {
      const errorBody = (await response.json()) as ApiErrorBody;
      if (errorBody.message) {
        errorMessage = errorBody.message;
      }
    } catch {
      // keep default HTTP error message
    }
    throw new Error(errorMessage);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return (await response.json()) as T;
}
