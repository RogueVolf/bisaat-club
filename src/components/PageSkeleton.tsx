/** Placeholder for an inner page's content while it loads: an h1-sized bar then a few text lines. */
export function PageSkeleton() {
  return (
    <div className="pending" role="status" aria-busy="true">
      <span className="vh">Loading</span>
      <div className="bar h1bar"></div>
      <div className="bar"></div>
      <div className="bar"></div>
      <div className="bar short"></div>
    </div>
  );
}
