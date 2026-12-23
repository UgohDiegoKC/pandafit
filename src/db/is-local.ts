/** True for a SQLite file or a libSQL server on this machine. Anything else could be a shared or production database. */
export function isLocalDatabase(url: string) {
  if (url === ":memory:" || url.startsWith("file:")) return true;
  try {
    return ["localhost", "127.0.0.1", "[::1]"].includes(new URL(url).hostname);
  } catch {
    return false;
  }
}
