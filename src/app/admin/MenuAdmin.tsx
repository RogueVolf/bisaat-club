"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { MenuItem } from "@/server/menu/repository";

/**
 * The Food & Drinks editor on /admin. The owner adds, edits, hides and removes items; the public /food page
 * shows the ones marked available. Writes go through the session-gated /api/admin/menu routes. `items` is null
 * when the menu can't be read (not configured, or the database is down).
 */

type Res = { status: number; data: Record<string, unknown> };

async function postJson(url: string, body: unknown): Promise<Res> {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    credentials: "same-origin",
    cache: "no-store",
  });
  return { status: res.status, data: (await res.json().catch(() => ({}))) as Record<string, unknown> };
}

const OFFLINE = "We couldn't reach the server. Check the connection and try again.";
const DOWN = "The menu is unavailable right now. Try again in a minute.";
const SIGNED_OUT = "Your session has ended. Sign in again, then retry.";
const REMOVED = "This item was already removed. The list has been refreshed.";

function messageFor(status: number): string {
  if (status === 401) return SIGNED_OUT;
  if (status === 400) return "Check the item and try again.";
  if (status === 404) return REMOVED;
  return DOWN;
}

export function MenuAdmin({ items }: { items: MenuItem[] | null }) {
  const router = useRouter();

  if (items === null) {
    return (
      <section className="adm-menu" aria-labelledby="adm-menu-h">
        <h3 id="adm-menu-h" className="bk-legend">
          Food &amp; drinks
        </h3>
        <p className="bk-notice" role="alert">
          The food menu can&apos;t be edited right now. It needs the bookings database user to have access to the menu.
        </p>
      </section>
    );
  }

  return (
    <section className="adm-menu" aria-labelledby="adm-menu-h">
      <h3 id="adm-menu-h" className="bk-legend">
        Food &amp; drinks
      </h3>
      <p className="bk-hint">
        What shows on the food and drinks page. Untick <b>Available</b> to hide an item without deleting it.
      </p>
      <ul className="adm-menu-list">
        {items.length === 0 ? <li className="adm-empty">No items yet. Add the first one below.</li> : null}
        {items.map((item) => (
          <MenuRow key={item.id} item={item} onChange={() => router.refresh()} />
        ))}
      </ul>
      <AddItem onAdded={() => router.refresh()} />
    </section>
  );
}

function MenuRow({ item, onChange }: { item: MenuItem; onChange: () => void }) {
  const [name, setName] = useState(item.name);
  const [category, setCategory] = useState(item.category);
  const [price, setPrice] = useState(item.price);
  const [available, setAvailable] = useState(item.available);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const dirty = name !== item.name || category !== item.category || price !== item.price || available !== item.available;

  async function save() {
    if (busy || !name.trim()) {
      if (!name.trim()) setError("Enter a name.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const r = await postJson(`/api/admin/menu/${item.id}`, { name: name.trim(), category: category.trim(), price: price.trim(), available });
      if (r.status === 200) onChange();
      else {
        // 404 means the row is gone (another tab/owner removed it): surface that and refresh so it disappears.
        if (r.status === 404) onChange();
        setError(messageFor(r.status));
      }
    } catch {
      setError(OFFLINE);
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const r = await postJson(`/api/admin/menu/${item.id}/delete`, {});
      if (r.status === 200 || r.status === 404) onChange();
      else setError(messageFor(r.status));
    } catch {
      setError(OFFLINE);
    } finally {
      setBusy(false);
    }
  }

  return (
    <li className="adm-menu-item">
      <div className="adm-menu-fields">
        <label>
          <span>Name</span>
          <input value={name} maxLength={80} onChange={(e) => setName(e.target.value)} />
        </label>
        <label>
          <span>Category</span>
          <input value={category} maxLength={40} placeholder="e.g. Coffee" onChange={(e) => setCategory(e.target.value)} />
        </label>
        <label>
          <span>Price</span>
          <input value={price} maxLength={40} placeholder="e.g. ₹80" onChange={(e) => setPrice(e.target.value)} />
        </label>
        <label className="adm-menu-avail">
          <input type="checkbox" checked={available} onChange={(e) => setAvailable(e.target.checked)} />
          <span>Available</span>
        </label>
      </div>
      <div className="adm-menu-actions">
        <button type="button" className="bk-secondary" onClick={() => void save()} aria-busy={busy} disabled={!dirty}>
          {busy ? "Saving…" : "Save"}
        </button>
        <button type="button" className="bk-secondary adm-danger" onClick={() => void remove()} aria-label={`Remove ${item.name}`}>
          Remove
        </button>
      </div>
      {error ? (
        <p className="bk-error" role="alert">
          {error}
        </p>
      ) : null}
    </li>
  );
}

function AddItem({ onAdded }: { onAdded: () => void }) {
  const [name, setName] = useState("");
  const [category, setCategory] = useState("");
  const [price, setPrice] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    if (busy) return;
    if (!name.trim()) {
      setError("Enter a name.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const r = await postJson("/api/admin/menu", { name: name.trim(), category: category.trim(), price: price.trim() });
      if (r.status === 201) {
        setName("");
        setCategory("");
        setPrice("");
        onAdded();
      } else {
        setError(messageFor(r.status));
      }
    } catch {
      setError(OFFLINE);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      className="adm-menu-add"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <h4>Add an item</h4>
      <div className="adm-menu-fields">
        <label>
          <span>Name</span>
          <input value={name} maxLength={80} onChange={(e) => setName(e.target.value)} />
        </label>
        <label>
          <span>Category</span>
          <input value={category} maxLength={40} placeholder="e.g. Coffee" onChange={(e) => setCategory(e.target.value)} />
        </label>
        <label>
          <span>Price</span>
          <input value={price} maxLength={40} placeholder="e.g. ₹80" onChange={(e) => setPrice(e.target.value)} />
        </label>
      </div>
      <button type="submit" className="bk-primary" aria-busy={busy}>
        {busy ? "Adding…" : "Add item"}
      </button>
      {error ? (
        <p className="bk-error" role="alert">
          {error}
        </p>
      ) : null}
    </form>
  );
}
