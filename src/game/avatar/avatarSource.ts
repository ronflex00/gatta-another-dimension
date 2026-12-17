/**
 * Loads the first url of the list that works: the avatar, then the previous one kept as a fallback.
 * Rejects with the last error when none loads (the caller then shows the procedural avatar).
 */
export function firstLoadable<T>(urls: readonly string[], load: (url: string) => Promise<T>): Promise<T> {
  return urls.reduce<Promise<T>>((prev, url) => prev.catch(() => load(url)), Promise.reject(new Error('no avatar url')))
}
