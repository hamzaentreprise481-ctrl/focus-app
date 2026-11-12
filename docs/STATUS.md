# FOCUS — état courant

Dernière vérification : **12 novembre 2026**, par Claude Code, en lecture seule (aucune migration appliquée, aucun déploiement, aucune écriture en base).

Ce document remplace, pour l'état courant, les statuts d'octobre de `docs/handoffs/` (conservés comme historique). Règle : chaque ligne porte sa preuve ; sans accès, écrire « non vérifié ».

## Ce qui a été inspecté

| Élément | Référence |
| --- | --- |
| Dépôt | `hamzaentreprise481-ctrl/focus-app`, après `git fetch` du 12 novembre |
| Copie locale | branche `work/local-setup` à `ce302b0` (17 commits derrière `origin/work/student-director-portals` à `1d9be27`), deux composants modifiés non commités |
| Supabase | projet live `wznqeofsvbutbvbyxfab` (`focus-app`, eu-west-3) : historique des migrations, catalogue des politiques, advisors de sécurité |
| Vercel | **non vérifié** : le connecteur n'a pas accès à l'équipe |
| GitHub (PR, CI) | références git et API publique GitHub (état, base et taille des PR) ; commentaires de PR et exécutions CI non lus (`gh` absent) |

## Bilan du pack de synchronisation ChatGPT (12 novembre)

Le pack rapportait un état issu d'une conversation ChatGPT, sans vérification. Résultat du recoupement :

| Sujet | État rapporté | Verdict | Preuve |
| --- | --- | --- | --- |
| PR #10 et #19 | Fusionnées dans `development`, pas dans `main` | **Contredit en partie** | Aucune branche `development` n'existe. #10 est fusionnée dans `claude/finish-focus-v1` (`33763de`), #19 dans `work/student-director-portals` (`1d9be27`). Aucune n'est dans `main` (`6a88301`, V0, 313 commits derrière). |
| Migrations | 26 sur 29 appliquées | **Confirmé** | 29 fichiers dans `supabase/migrations/`, 26 dans l'historique live, tête `20261004090000`. |
| Migrations manquantes | `20261007090000`, `20261007130000`, `20261009120000` | **Confirmé** | Absentes de l'historique live. |
| RLS | 41 tables sur 41 | **Confirmé** | 41/41 tables `public` avec RLS. Deux sans politique : `curriculum_catalogue_imports`, `curriculum_import_runs` (advisor niveau INFO). L'activation ne prouve pas l'efficacité. |
| Désactivation des enseignants | À examiner | **Faille confirmée sur le live** | `teaches_class` et `teaches_class_subject` ne vérifient que l'affectation, pas une adhésion active. Correctif : migration `20261007090000_active_teacher_membership`, non appliquée. |
| Écritures de la Direction | À examiner | **Faille confirmée sur le live** | Le rôle `admin` peut écrire évaluations, résultats, niveaux, réponses, questions, adhésions et affectations (politiques `is_school_admin` en INSERT/UPDATE/DELETE) ; zéro politique restrictive. Correctif : `supabase/proposals/20261010100000_direction_read_only_official_data.sql`, non appliqué. |
| Mots de passe compromis | Protection désactivée | **Confirmé** | Advisor `auth_leaked_password_protection`, 12 novembre. |
| Tests | 396 réussites, 3 échecs, 7 ignorés | **Non reproduit** | `npm test` sur `ce302b0` (avec les deux fichiers locaux modifiés) : 406 réussites, 0 échec, 0 ignoré. `test:routes` et `test:e2e` non relancés ; le chiffre rapporté peut venir d'un autre commit ou inclure ces suites. |
| Analyse IA réelle | Validation demandée | **Non vérifiable** | Jamais prouvée sur modèle réel selon `docs/handoffs/CLAUDE_STATUS.md` ; non tentée ici. |
| V1 | Non validée pour la production | **Confirmé** | Voir les blocages ci-dessous. |

## Autres constats du 12 novembre

- **Pile de PR, toutes ouvertes et en brouillon sauf #7** : `main` ← #14 `work/use-gpt-6-astra` ← #15 `work/fiabiliser-analyse-ia` ← #16 `work/student-v0` ← #18 `work/student-director-portals` (#19 y est fusionnée). En parallèle : #7 `claude/finish-focus-v1` → `main` (#8 et #10 y sont fusionnées).
- **Deux lignes divergentes** : le contenu de #10 (`3d998be`) est déjà dans `work/student-director-portals` ; il ne lui manque que le commit de fusion `33763de` et `bb5cecd` (CI épinglée sur Ubuntu 24.04, car Playwright 1.56 n'installe pas Chromium sur `ubuntu-latest` = 26.04 depuis le 19 octobre). Elle a 136 commits de plus. La branche canonique reste à désigner par le propriétaire ; `work/student-director-portals` est la plus avancée.
- **Stockage des scans** : aucun bucket sur le live, cohérent avec `20261007130000_scan_import_storage` non appliquée. L'import de copies scannées ne peut donc pas fonctionner sur le live.
- **Advisors de sécurité** : 12 fonctions `SECURITY DEFINER` exécutables par `authenticated` (par conception pour les fonctions `focus_*` et d'autorisation, à revoir une par une) ; `focus_schema_version()` exécutable par `anon`.
- Les deux fichiers modifiés localement (`components/evaluations/scan-stack-import.tsx`, `student-evidence-editor.tsx`) ne viennent pas de cette session et n'ont pas été touchés.

## Blocages avant production

1. Trois migrations non appliquées, dont le correctif de désactivation des enseignants.
2. Rôle `admin` en écriture en base (proposition non appliquée).
3. Protection contre les mots de passe compromis désactivée.
4. Analyse IA et Assistant élève jamais prouvés sur modèle réel.
5. Aucun environnement de staging (procédure : `docs/STAGING.md`).
6. Vercel non vérifié : projet lié, branche et commit servis, variables d'environnement.
7. Branche canonique non désignée ; `main` est toujours la V0.

## Ordre proposé (chaque étape demande l'accord du propriétaire)

1. Désigner la branche canonique et réconcilier les deux lignes.
2. Créer le staging selon `docs/STAGING.md` et y appliquer les trois migrations, après lecture de leur contenu et de leurs retours arrière.
3. Examiner puis appliquer sur staging la proposition « Direction en lecture seule ».
4. Activer la protection contre les mots de passe compromis.
5. Lancer une analyse IA réelle de bout en bout sur staging, avec des données fictives.
6. Relancer `typecheck`, `lint`, `test`, `test:routes`, `test:e2e`, `build` sur le commit candidat.
7. Seulement ensuite : live, puis `main`.

**Prochaine action concrète** : accorder l'accès Vercel au connecteur pour lever le point 6, et trancher l'étape 1.

## Format de preuve

Pour chaque point : résultat observé, date, environnement, référence (commit, PR, chemin, rapport), limite éventuelle, prochaine action. Si un accès manque, dire lequel.

## Origine du pack

Conversation ChatGPT « Comparer Claude et Focus » (trois tours, sans pièce jointe), compilée le 12 novembre 2026 sans accès au code. Ses affirmations n'étaient pas des preuves ; ce document les remplace.
