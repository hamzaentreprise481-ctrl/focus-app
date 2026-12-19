"use client";
import Link from "next/link";
import { Button } from "@/components/ui/button";

/** Layout failures never send a student to the teacher login. */
export default function StudentSpaceErrorPage({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  return (
    <main className="mx-auto max-w-xl space-y-5 px-6 py-20">
      <h1 className="text-2xl font-semibold">Cette page n’a pas pu être chargée</h1>
      <p className="text-ink-soft">
        Réessayez dans quelques instants. Si le problème persiste, revenez à
        l’accueil élève ou à la connexion élève.
      </p>
      {error.digest && (
        <p className="text-xs text-muted">Référence de l’incident : {error.digest}</p>
      )}
      <div className="flex flex-wrap gap-3">
        <Button onClick={() => retry()}>Réessayer</Button>
        <Button variant="secondary" asChild>
          <Link href="/student">Retour à l’accueil élève</Link>
        </Button>
        <Button variant="secondary" asChild>
          <Link href="/connexion-eleve">Connexion élève</Link>
        </Button>
      </div>
    </main>
  );
}
