export interface LoginIdentifierSuggestion {
  readonly value: string;
  readonly label?: string;
  readonly group: 'recent' | 'sandbox';
  readonly devPassword?: string;
}

export const RECENT_LOGIN_IDENTIFIERS_KEY = 'owbd_recent_login_identifiers';
export const MAX_RECENT_LOGIN_IDENTIFIERS = 5;

function getSafeStorage(): Storage | null {
  try {
    return typeof window !== 'undefined' && window.localStorage ? window.localStorage : null;
  } catch {
    return null;
  }
}

export function sanitizeStoredLoginIdentifier(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 120) return null;
  if (/\s/.test(trimmed)) return null;
  // Never persist anything resembling an opaque token or JWT
  if (trimmed.includes('eyJ') || trimmed.split('.').length > 4) return null;
  return trimmed;
}

export function loadRecentLoginIdentifiers(storage: Storage | null = getSafeStorage()): string[] {
  if (!storage) return [];
  try {
    const raw = storage.getItem(RECENT_LOGIN_IDENTIFIERS_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const unique: string[] = [];
    const seen = new Set<string>();
    for (const item of parsed) {
      if (typeof item !== 'string') continue;
      const clean = sanitizeStoredLoginIdentifier(item);
      if (!clean) continue;
      const key = clean.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      unique.push(clean);
      if (unique.length >= MAX_RECENT_LOGIN_IDENTIFIERS) break;
    }
    return unique;
  } catch {
    return [];
  }
}

export function saveRecentLoginIdentifier(
  identifier: string,
  storage: Storage | null = getSafeStorage()
): string[] {
  const clean = sanitizeStoredLoginIdentifier(identifier);
  if (!clean) return loadRecentLoginIdentifiers(storage);
  const existing = loadRecentLoginIdentifiers(storage).filter(
    (entry) => entry.toLowerCase() !== clean.toLowerCase()
  );
  const next = [clean, ...existing].slice(0, MAX_RECENT_LOGIN_IDENTIFIERS);
  if (storage) {
    try {
      storage.setItem(RECENT_LOGIN_IDENTIFIERS_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota or privacy-mode errors cleanly
    }
  }
  return next;
}

export function removeRecentLoginIdentifier(
  identifier: string,
  storage: Storage | null = getSafeStorage()
): string[] {
  const target = identifier.trim().toLowerCase();
  const next = loadRecentLoginIdentifiers(storage).filter(
    (entry) => entry.toLowerCase() !== target
  );
  if (storage) {
    try {
      if (next.length === 0) {
        storage.removeItem(RECENT_LOGIN_IDENTIFIERS_KEY);
      } else {
        storage.setItem(RECENT_LOGIN_IDENTIFIERS_KEY, JSON.stringify(next));
      }
    } catch {
      // Ignore storage errors cleanly
    }
  }
  return next;
}

export function buildLoginSuggestions(
  recentIdentifiers: readonly string[],
  sandboxSuggestions: readonly LoginIdentifierSuggestion[] = []
): LoginIdentifierSuggestion[] {
  const seen = new Set<string>();
  const combined: LoginIdentifierSuggestion[] = [];

  for (const s of sandboxSuggestions) {
    const key = s.value.trim().toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    combined.push(s);
  }

  for (const id of recentIdentifiers) {
    const clean = sanitizeStoredLoginIdentifier(id);
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    combined.push({ value: clean, group: 'recent' });
  }

  return combined;
}
