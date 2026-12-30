export interface AvatarOption {
  id: string;
  name: string;
  description?: string;
  file: string;
  thumb?: string;
  author?: string;
  license?: string;
  license_url?: string;
  source_url?: string;
  format?: string;
}

export const DEFAULT_AVATAR_ID = 'vivi';

export const FALLBACK_AVATARS: AvatarOption[] = [
  {
    id: DEFAULT_AVATAR_ID,
    name: 'Vivi',
    description: 'Warm, classic VRoid companion',
    file: 'model.vrm',
    thumb: 'thumb.jpg',
    author: 'VRoid Project (pixiv Inc.)',
    license: 'CC0-1.0'
  }
];

export function isAvatarOption(value: unknown): value is AvatarOption {
  if (!value || typeof value !== 'object') return false;
  const item = value as Record<string, unknown>;
  return (
    typeof item.id === 'string' &&
    /^[a-z0-9-]+$/.test(item.id) &&
    typeof item.name === 'string' &&
    item.name.trim().length > 0 &&
    typeof item.file === 'string' &&
    /^[A-Za-z0-9._-]+$/.test(item.file)
  );
}

export async function fetchAvatars(): Promise<AvatarOption[]> {
  try {
    const response = await fetch('/avatars/catalog.json', { cache: 'no-store' });
    if (!response.ok) return FALLBACK_AVATARS;
    const data = (await response.json()) as unknown;
    const list = Array.isArray(data)
      ? data
      : Array.isArray((data as { avatars?: unknown }).avatars)
        ? ((data as { avatars: unknown[] }).avatars)
        : [];
    const valid = list.filter(isAvatarOption).map((item) => ({
      ...item,
      thumb: item.thumb && /^[A-Za-z0-9._-]+$/.test(item.thumb) ? item.thumb : 'thumb.png'
    }));
    if (valid.length === 0) return FALLBACK_AVATARS;
    return valid.some((item) => item.id === DEFAULT_AVATAR_ID)
      ? valid
      : [...FALLBACK_AVATARS, ...valid];
  } catch {
    return FALLBACK_AVATARS;
  }
}

export function avatarUrl(avatar: AvatarOption): string {
  return `/avatars/${avatar.id}/${avatar.file}`;
}

export function avatarThumbUrl(avatar: AvatarOption): string {
  return `/avatars/${avatar.id}/${avatar.thumb || 'thumb.png'}`;
}

export function initialAvatarId(): string {
  try {
    const fromQuery = new URLSearchParams(window.location.search).get('avatar');
    if (fromQuery && /^[a-z0-9-]+$/.test(fromQuery)) return fromQuery;
    const stored = window.localStorage.getItem('duckbot.avatar');
    if (stored && /^[a-z0-9-]+$/.test(stored)) return stored;
  } catch {
    // localStorage can be blocked; fall back to the default.
  }
  return DEFAULT_AVATAR_ID;
}
