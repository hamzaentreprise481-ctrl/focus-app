# FOCUS — décisions

Les décisions produit durables sont dans `FOCUS_PRODUCT.md` (contrat). Ce journal date les décisions et liste celles qui restent à prendre. Ne pas transformer une hypothèse du code ou une recommandation d'assistant en décision du propriétaire.

## Format

Date, statut (proposée / acceptée / remplacée), contexte, choix, justification, conséquences, références.

## Journal

### 2026-12-18 — Branche canonique FOCUS : `work/verify-v1-20261113` — acceptée
Contexte : plusieurs lignes divergentes coexistaient (`work/student-director-portals`, `work/verify-v1-20261113`, `claude/finish-focus-v1`, `feature/visual-pedagogy-20261122`, `apex/focus-teacher-lessons-20261217`). Choix du propriétaire : désigner `work/verify-v1-20261113` (`8d43031`, PR #22) comme branche canonique FOCUS. Conséquences : toutes les vérifications staging s'appuient sur cette branche ; aucune fusion dans `main` sans validation explicite et séparée. Référence : PR #22, `docs/STATUS.md`.

### 2026-12-18 — Projet Supabase de staging séparé : `focus-app-staging` — acceptée
Contexte : aucun environnement de staging séparé n'existait pour rejouer les migrations et propositions sans toucher au live (`wznqeofsvbutbvbyxfab`). Choix du propriétaire : créer le projet `focus-app-staging` (ref `cckjuyjuraxfayuwtdct`, région `eu-west-3`, 0 $/mois), distinct du live, et y appliquer les 29 migrations de `work/verify-v1-20261113` puis tester la proposition « Direction en lecture seule » (`20261010100000`). Conséquences : le live reste intouché ; la proposition reste dans `supabase/proposals/` sur GitHub en attendant une décision d'adoption. Référence : `docs/STAGING.md`, `supabase/staging/RUNBOOK.md`, `docs/STATUS.md`.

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

- Sort des autres branches divergentes (`claude/finish-focus-v1`, `feature/visual-pedagogy-20261122`, `apex/focus-teacher-lessons-20261217`).
- Adoption dans `supabase/migrations/` (puis promotion sur le live) de la proposition « Direction en lecture seule » (`20261010100000`), vérifiée sur `focus-app-staging`.
- Configuration Vercel Preview pour pointer vers `focus-app-staging` sans toucher à la Production, et création de la clé neuve `FOCUS_ANALYSIS_SIGNING_KEY` + bucket `focus-scan-imports`.
- Resynchronisation locale de `/Users/hamza/Documents/ChatGPT/focus/focus-app` sur `work/verify-v1-20261113` (`8d43031`).
- Activation de la protection contre les mots de passe compromis.
- Budget et moment des essais payants sur modèle réel.
- Adresse de contact de la page publique (point ouvert dans `docs/handoffs/CLAUDE_STATUS.md`).

## Historique non disponible

Les justifications détaillées des choix de modèle IA, de tarification et de design antérieurs aux documents du dépôt n'ont pas été récupérées. Ne pas les reconstituer.
