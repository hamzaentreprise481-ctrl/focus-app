# FOCUS — architecture

Repères vérifiés le 12 novembre 2026 sauf mention contraire. L'architecture applicative (routes, gardes, espaces) est décrite dans `FOCUS_PRODUCT.md` et le `README.md` ; ce document ne la répète pas.

## Repères

| Élément | État | Source |
| --- | --- | --- |
| GitHub | `hamzaentreprise481-ctrl/focus-app` | `git remote -v` |
| Pile | Next.js (version à ruptures, lire `AGENTS.md`), Supabase (`@supabase/ssr`, `@supabase/supabase-js`), hébergement Vercel (`vercel.json` : `fluid: true`) | `package.json`, `vercel.json` |
| `main` | `6a88301`, V0 à données fictives. Rien n'y a été fusionné. | `git log origin/main` |
| Lignes de travail | `work/student-director-portals` (`1d9be27`, PR #18, sommet de la pile #14 ← #15 ← #16 ← #18, #19 incluse) et `claude/finish-focus-v1` (`bb5cecd`, PR #7 → `main`, #10 incluse). Divergentes ; canonique à désigner. Détail : `docs/STATUS.md`. | `git branch -r --contains`, API GitHub |
| `development` | **N'existe pas**, contrairement à ce que rapportait le pack ChatGPT. | `git branch -r` |
| Supabase live | `wznqeofsvbutbvbyxfab` (`focus-app`, eu-west-3, Postgres 17). Données fictives uniquement selon `FOCUS_PRODUCT.md` (non revérifié). | connecteur Supabase |
| Staging Supabase | Inexistant. Procédure : `docs/STAGING.md`. | — |
| Vercel | Projet Preview `focus-app-nhkt` mentionné en octobre ; **non vérifié** le 12 novembre (pas d'accès à l'équipe). | `docs/handoffs/CLAUDE_STATUS.md` |
| IA | Modèle de version `gpt-6-astra` (OpenAI) ; enveloppe d'analyse signée HMAC par le serveur. Variables nécessaires : voir `.env.example` et le README. Jamais exercé sur modèle réel. | `FOCUS_PRODUCT.md`, `docs/AI_USAGE.md` |

## Base de données

- Migrations : `supabase/migrations/` (29). Retours arrière : `supabase/rollback/`. Propositions non appliquées : `supabase/proposals/`. Empreinte du schéma live : `supabase/live-schema-fingerprint.tsv`.
- Écart dépôt / live et failles ouvertes : voir `docs/STATUS.md`.
- Plan d'application : `docs/LIVE_MIGRATION_PLAN.md`. Ne jamais appliquer au live avant une copie ou un staging.

## Commandes de contrôle

`npm run typecheck`, `npm run lint`, `npm test` (unitaires et base PGlite, dont RLS), `npm run test:routes`, `npm run test:e2e` (Chromium), `npm run build`. CI : `.github/workflows/ci.yml`, `preview-e2e.yml`, `preview-verify.yml`. Tests sur modèle réel (payants, sur décision du propriétaire) : `npm run test:ai-live`, `npm run test:handwriting-live`.

Les tests à modèle scripté prouvent le câblage, pas la qualité du modèle ni le parcours réel.

## Documents détaillés

`docs/PEDAGOGICAL_AI_VALIDATION.md`, `docs/HANDWRITING_EVALUATION.md`, `docs/AI_USAGE.md`, `docs/GO_LIVE_LOGIN.md`, `docs/SUPABASE_INTEGRATION_HANDOFF.md`, `docs/history/`.
