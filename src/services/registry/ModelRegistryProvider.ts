import {
  RegistryConfig,
  RegistryModelDetail,
  RegistrySearchResult,
} from '@/types';

/**
 * Abstraction over a model community website (ModelScope, HuggingFace, ...).
 * Implementations translate a repo into a list of downloadable GGUF files.
 */
export interface ModelRegistryProvider {
  readonly config: RegistryConfig;

  /** Full-text search for models. Should bias toward GGUF where possible. */
  search(query: string, page?: number): Promise<RegistrySearchResult[]>;

  /** Fetch a repo's detail incl. downloadable file list + readme. */
  getDetail(repoId: string): Promise<RegistryModelDetail>;

  /** Web URL for "open in browser". */
  webUrl(repoId: string): string;
}

/**
 * ModelScope rejects requests without a browser-like User-Agent (HTTP 403 on
 * the repo download endpoint), so every registry request sends one.
 */
export const REGISTRY_USER_AGENT =
  'Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';

/** HTTP helper with timeout + optional bearer token. */
export async function httpJson<T>(
  url: string,
  init: RequestInit = {},
  timeoutMs = 20000,
): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      ...init,
      headers: {'User-Agent': REGISTRY_USER_AGENT, ...(init.headers ?? {})},
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} for ${url}`);
    }
    const text = await res.text();
    try {
      return JSON.parse(text) as T;
    } catch {
      throw new Error(
        `Expected JSON but got non-JSON response from ${url} (maybe blocked / redirected).`,
      );
    }
  } finally {
    clearTimeout(timer);
  }
}
