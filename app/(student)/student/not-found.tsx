import Link from "next/link";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/feedback";

export default function StudentNotFound() {
  return (
    <EmptyState
      title="Page introuvable"
      description="Ce lien ne correspond à aucune page de votre espace élève. Revenez à l’accueil pour retrouver vos résultats."
      action={
        <Button variant="secondary" asChild>
          <Link href="/student">Retour à l’accueil élève</Link>
        </Button>
      }
    />
  );
}
