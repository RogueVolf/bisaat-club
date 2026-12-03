"use client";

import { useEffect, useRef } from "react";

const menu = () => document.getElementById("menu") as HTMLDialogElement | null;

/** Opens the server-rendered #menu dialog, closes it when a link is followed, and takes focus back when it closes. */
export function MenuButton() {
  const ref = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const dialog = menu();
    if (!dialog) return;
    const onClose = () => ref.current?.focus();
    // Links navigate on the client, so close the menu ourselves (a link to the current page would leave it open)
    const onClick = (e: MouseEvent) => {
      if (e.target instanceof Element && e.target.closest("a")) dialog.close();
    };
    dialog.addEventListener("close", onClose);
    dialog.addEventListener("click", onClick);
    return () => {
      dialog.removeEventListener("close", onClose);
      dialog.removeEventListener("click", onClick);
    };
  }, []);
  return (
    <button
      id="menubtn"
      ref={ref}
      type="button"
      aria-label="Menu"
      aria-haspopup="dialog"
      aria-controls="menu"
      onClick={() => {
        const dialog = menu();
        if (dialog && !dialog.open) dialog.showModal();
      }}
    >
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
        <path d="M4 7h16M4 12h16M4 17h16"></path>
      </svg>
    </button>
  );
}
