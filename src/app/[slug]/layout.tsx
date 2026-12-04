import { notFound } from "next/navigation";
import { PAGE_SLUGS } from "@/content/pages";
import { isBookingConfirmedSlug } from "@/server/hidden/BookingConfirmed";

/**
 * Rejects unknown slugs before loading.tsx can start the response. loading.tsx wraps the page in a
 * Suspense boundary, and once its fallback streams the status is fixed at 200, so a notFound() in the
 * page alone would no longer give a 404. A layout renders outside its own segment's loading boundary.
 */
export default async function SlugLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ slug: string }>;
}) {
  const slug = (await params).slug;
  if (!(PAGE_SLUGS as readonly string[]).includes(slug) && !isBookingConfirmedSlug(slug)) notFound();
  return children;
}
