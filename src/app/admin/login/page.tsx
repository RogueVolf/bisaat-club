import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/server/admin/session";
import { getSiteContent } from "@/server/content/repository";
import { AdminShell } from "../AdminShell";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Owner sign-in · Bisaat Club",
  robots: { index: false, follow: false, nocache: true },
};

const ERRORS: Record<string, string> = {
  "1": "That passkey didn't match. Check it and try again.",
  "2": "Sign-in is unavailable right now. Try again in a minute.",
};

/** A plain form post to /api/admin/login, so it works before (and without) JavaScript. */
export default async function AdminLogin({ searchParams }: { searchParams: Promise<{ e?: string | string[] }> }) {
  if (await requireAdmin()) redirect("/admin");
  const { e } = await searchParams;
  const error = typeof e === "string" ? ERRORS[e] : undefined;
  const { settings } = (await getSiteContent()).content;
  return (
    <AdminShell settings={settings}>
      <h1>Owner sign-in</h1>
      <p>Bookings are for the club&apos;s owner. Enter the passkey to see and manage them.</p>
      <form method="post" action="/api/admin/login" className="adm-login">
        <div className="bk-field">
          <label htmlFor="adm-passkey">Passkey</label>
          <input
            id="adm-passkey"
            name="passkey"
            type="password"
            autoComplete="current-password"
            required
            maxLength={512}
            aria-invalid={error === ERRORS["1"]}
            aria-describedby="adm-login-error"
            autoFocus
          />
          <p className="bk-error" id="adm-login-error" role={error ? "alert" : undefined}>
            {error}
          </p>
        </div>
        <div className="bk-actions">
          <button type="submit" className="bk-primary">
            Sign in
          </button>
        </div>
      </form>
    </AdminShell>
  );
}
