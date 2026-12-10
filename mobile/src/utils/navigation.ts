type Href = string;
type AnyRouter = { back: () => void; replace: (href: Href) => void; push: (href: Href) => void; canGoBack?: () => boolean };

export function safeBack(router: unknown, fallback: string = '/') {
  const r = router as AnyRouter;
  try {
    const canGoBack = typeof r?.canGoBack === 'function' ? r.canGoBack() : false;
    if (canGoBack) {
      r.back();
      return;
    }
  } catch {
    // ignore
  }
  try {
    r.replace(fallback as Href);
  } catch {
    try {
      r.push(fallback as Href);
    } catch {
      // no-op
    }
  }
}
