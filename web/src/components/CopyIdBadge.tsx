"use client";

import { Check, Copy } from "lucide-react";
import { useState } from "react";

export function CopyIdBadge({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);

  async function handleCopy(e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard fallback ignored
    }
  }

  return (
    <button
      type="button"
      onClick={handleCopy}
      title="Copy Template ID"
      className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 font-mono text-xs font-semibold text-[#1D4ED8] transition hover:bg-blue-100"
    >
      <span>{code}</span>
      {copied ? (
        <Check className="h-3 w-3 text-emerald-600" />
      ) : (
        <Copy className="h-3 w-3 opacity-70" />
      )}
    </button>
  );
}
