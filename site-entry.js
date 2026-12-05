// Direct links also open within the same soundtrack player.
export function enterSite(view) {
  if (window !== window.top) return false;

  const url = new URL('./', import.meta.url);
  url.search = location.search;
  url.searchParams.set('view', view);
  location.replace(url);
  return true;
}
