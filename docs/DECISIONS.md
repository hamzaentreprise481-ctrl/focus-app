# FOCUS — décisions

Les décisions produit durables sont dans `FOCUS_PRODUCT.md` (contrat). Ce journal date les décisions et liste celles qui restent à prendre. Ne pas transformer une hypothèse du code ou une recommandation d'assistant en décision du propriétaire.

## Format

Date, statut (proposée / acceptée / remplacée), contexte, choix, justification, conséquences, références.

## Journal

### 2026-11-12 — Mémoire commune versionnée dans le dépôt — acceptée
Contexte : le travail alterne entre ChatGPT, Codex et Claude Code. Choix du propriétaire : `CLAUDE.md` à la racine et `docs/PRODUCT.md`, `ARCHITECTURE.md`, `DECISIONS.md`, `STATUS.md`, mis à jour après chaque tâche significative ou PR fusionnée. But : continuité entre assistants, sans prétendre copier leur mémoire interne.

### 2026-11-12 — Le pack ChatGPT est fusionné, pas substitué — acceptée
Contexte : le dépôt contenait déjà un contrat produit et des statuts détaillés ; le pack, compilé sans accès au code, était plus pauvre et erroné sur un point (branche `development`). Choix : conserver `FOCUS_PRODUCT.md` et `docs/handoffs/` ; ajouter la méthode du pack à `CLAUDE.md` ; écrire `docs/STATUS.md` à partir des vérifications. Référence : `docs/STATUS.md`.

### Octobre 2026 — Trois espaces, Parent hors dépôt — acceptée
Teacher, Student, Direction dans ce dépôt ; Direction sur le rôle `admin`. Référence : `FOCUS_PRODUCT.md`.

### Octobre 2026 — Fusion dans `main`, production et migrations live réservées au propriétaire — acceptée
Après vérification des migrations, de l'authentification réelle et du modèle réel sur une Preview. Référence : `FOCUS_PRODUCT.md`, « Changes requiring explicit approval ».

## Orientations proposées, non confirmées comme décisions

Issues de la réponse de ChatGPT reprise dans le pack : préserver l'interface et l'architecture existantes, exiger des preuves avant de déclarer la V1 prête. Elles sont cohérentes avec le contrat produit.

## À décider par le propriétaire

- Branche canonique : `work/student-director-portals` ou `claude/finish-focus-v1`, et sort de l'autre.
- Création du projet Supabase de staging.
- Application des trois migrations en attente et de la proposition « Direction en lecture seule ».
- Activation de la protection contre les mots de passe compromis.
- Budget et moment des essais payants sur modèle réel.
- Adresse de contact de la page publique (point ouvert dans `docs/handoffs/CLAUDE_STATUS.md`).

## Historique non disponible

Les justifications détaillées des choix de modèle IA, de tarification et de design antérieurs aux documents du dépôt n'ont pas été récupérées. Ne pas les reconstituer.
