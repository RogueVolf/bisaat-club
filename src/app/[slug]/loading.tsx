import { PageShell } from "@/components/PageShell";
import { PageSkeleton } from "@/components/PageSkeleton";
import { getSiteContent } from "@/server/content/repository";

/**
 * Shown the moment a page link is tapped when only the page's shell has been prefetched, until the page
 * arrives. The same shell as the page, so the header and the heading line do not move when it is
 * replaced; the colours come from the mode variables, so it follows night mode.
 */
export default async function Loading() {
  const { content } = await getSiteContent();
  return (
    <PageShell settings={content.settings} footer={false}>
      <PageSkeleton />
    </PageShell>
  );
}
