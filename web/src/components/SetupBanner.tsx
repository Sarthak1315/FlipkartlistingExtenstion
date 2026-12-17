import { AlertTriangle } from "lucide-react";

export function SetupBanner() {
  return (
    <div className="rounded-2xl border border-amber-300 bg-amber-50 p-5 text-amber-950 shadow-xs">
      <div className="flex items-start gap-3">
        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
        <div className="space-y-2 text-sm">
          <p className="font-display text-base font-bold">
            PostgreSQL database connection required
          </p>
          <p className="text-amber-900">
            Configure your PostgreSQL connection for Prisma to enable login, template persistence, seller accounts, and listing history:
          </p>
          <ol className="list-decimal space-y-1 pl-5 text-xs leading-relaxed text-amber-900">
            <li>
              Copy <code className="rounded bg-amber-100 px-1.5 py-0.5 font-mono">web/.env.example</code> to{" "}
              <code className="rounded bg-amber-100 px-1.5 py-0.5 font-mono">web/.env</code> and{" "}
              <code className="rounded bg-amber-100 px-1.5 py-0.5 font-mono">web/.env.local</code>, and set{" "}
              <code className="rounded bg-amber-100 px-1.5 py-0.5 font-mono">DATABASE_URL</code>,{" "}
              <code className="rounded bg-amber-100 px-1.5 py-0.5 font-mono">DIRECT_URL</code>, and{" "}
              <code className="rounded bg-amber-100 px-1.5 py-0.5 font-mono">AUTH_SECRET</code>.
            </li>
            <li>
              Run <code className="rounded bg-amber-100 px-1.5 py-0.5 font-mono">npx prisma db execute --file ../supabase/schema.sql --schema prisma/schema.prisma</code> inside <code className="rounded bg-amber-100 px-1.5 py-0.5 font-mono">web/</code>.
            </li>
            <li>Restart the Next.js server (or set the same env vars on Vercel).</li>
          </ol>
        </div>
      </div>
    </div>
  );
}
