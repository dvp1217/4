/** Версия приложения «Авторский надзор» (репозиторий dvp1217/4) */
export const APP_VERSION = "1.0.7";
export const APP_REPO = "dvp1217/4";

/**
 * Получить owner/repo из короткого имени или любой страницы GitHub этого репозитория.
 * В старых настройках мог сохраниться URL релиза, например
 * https://github.com/dvp1217/4/releases/tag/v1.0.6 — для API нужны только первые два сегмента.
 */
export function normalizeGitHubRepo(value: unknown, fallback = APP_REPO): string {
  const parse = (input: unknown): string | null => {
    let path = String(input ?? "").trim();
    if (!path) return null;
    if (/^git@github\.com:/i.test(path)) {
      path = path.replace(/^git@github\.com:/i, "");
    } else if (/^https?:\/\//i.test(path)) {
      try {
        const url = new URL(path);
        if (!/^(www\.)?github\.com$/i.test(url.hostname)) return null;
        path = url.pathname;
      } catch {
        return null;
      }
    } else {
      path = path.replace(/^github\.com[/:]/i, "").replace(/^\/+/, "");
    }
    path = path.split(/[?#]/, 1)[0] || "";
    try { path = decodeURIComponent(path); } catch {}
    const parts = path.replace(/\.git$/i, "").split("/").filter(Boolean);
    const repo = `${parts[0] || ""}/${parts[1] || ""}`;
    return /^[\w.-]+\/[\w.-]+$/.test(repo) ? repo : null;
  };
  return parse(value) || parse(fallback) || APP_REPO;
}
