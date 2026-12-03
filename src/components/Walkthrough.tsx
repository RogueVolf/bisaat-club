'use client';

import { useEffect } from "react";
import { createProceduralRenderer } from "@/scene/procedural/renderer";
import { startWalkthrough, type WalkthroughContent } from "@/walkthrough/controller";

/** Brings the server-rendered stage to life. Renders nothing itself. */
export default function Walkthrough({ content }: { content: WalkthroughContent }) {
  useEffect(() => {
    const stage = document.getElementById('stage');
    if (!stage) return;
    return startWalkthrough(stage, content, createProceduralRenderer());
  }, [content]);
  return null;
}
