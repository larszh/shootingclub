import { dictFile } from "@/lib/i18n/dict-files";

/** Wörterbuch einer Sprache für den Browser (siehe src/lib/i18n/dictionaries.tsx). Öffentlich, ohne Vereinsdaten. */
export async function GET(_req: Request, { params }: { params: Promise<{ file: string }> }) {
  const f = dictFile((await params).file);
  if (!f) return new Response("Not found", { status: 404 });
  return new Response(f.body, {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      // Alte Adresse (Seite von vor dem Update noch offen): Inhalt liefern, aber nicht unter ihr aufheben
      "Cache-Control": f.current ? "public, max-age=31536000, immutable" : "no-store",
    },
  });
}
