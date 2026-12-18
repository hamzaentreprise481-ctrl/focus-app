# FOCUS — état courant

Dernière mise à jour : **18 décembre 2026**. Deux volets ce jour : décisions du propriétaire et exécution sur `focus-app-staging` (section suivante) ; git et GitHub seulement (section d'après). Audit du live du **12 novembre 2026** : lecture seule (aucune migration appliquée sur le live, aucun déploiement, aucune écriture sur le live). Les 29 migrations et la proposition `20261010100000` n'ont été appliquées que sur `focus-app-staging`.

Ce document remplace, pour l'état courant, les statuts d'octobre de `docs/handoffs/` (conservés comme historique). Règle : chaque ligne porte sa preuve ; sans accès, écrire « non vérifié ».

## Mise à jour du 18 décembre 2026 — Décisions validées et exécution staging

Décisions validées par le propriétaire le **18 décembre 2026** :
- **Branche canonique** : `work/verify-v1-20261113` (`8d43031`, PR #22).
- **Projet Supabase de staging** : `focus-app-staging` (ref `cckjuyjuraxfayuwtdct`, région `eu-west-3`, 0 $/mois, statut `ACTIVE_HEALTHY`, URL `https://cckjuyjuraxfayuwtdct.supabase.co`), strictement séparé du projet live `wznqeofsvbutbvbyxfab`.

### Vérifications effectuées sur `focus-app-staging` (`cckjuyjuraxfayuwtdct`)

| Contrôle | Résultat observé | Détail / limite |
| --- | --- | --- |
| 29 migrations (`20260910164313` → `20261009120000`) | **Appliquées (29/29)** | Base créée vierge ; historique `supabase_migrations.schema_migrations` normalisé aux versions canoniques des fichiers (l'outil `apply_migration` générant des timestamps UTC courants). |
| `public.focus_schema_version()` | **`20261009120000`** | Conforme à `REQUIRED_SCHEMA_VERSION` (`lib/deployment-health.ts`). |
| Contrôles `supabase/staging/verify.sql` (par section) | **Schéma, programme, RLS, fonctions et garde-fous IA : OK** | 41/41 tables `public` avec RLS ; 0 privilège `anon` ; seule `focus_schema_version` exécutable par `anon` ; 0 politique `auth.uid()` par ligne ; 0 `TRUNCATE` pour `authenticated` ; 18/18 fonctions applicatives présentes ; 99 nœuds Seconde, 330 relations, 272 objectifs, 99 erreurs types, 99 remédiations ; 3 politiques Storage `focus_scan_imports_*`. **3 écarts attendus sur staging vierge** : (1) 44 UUIDs historiques live générés à neuf (arrête `verify.sql` verbatim à l'étape 2), (2) bucket privé `focus-scan-imports` non encore provisionné (`npm run setup:scan-storage -- --commit`), (3) `focus_private.engine_keys` vide (clé neuve à installer). |
| Proposition `20261010100000_direction_read_only_official_data.sql` | **Vérifiée (aller-retour UP / DOWN / UP) et laissée active sur staging** | 26 politiques `RESTRICTIVE` présentes dans `pg_policies` ; rollback `.down.sql` vérifié (0 politique `RESTRICTIVE`) puis réappliquée ; `focus_schema_version()` reste `20261009120000` ; non déplacée dans `supabase/migrations/` sur GitHub. |
| Sondes RLS SQL réelles (transaction `ROLLBACK`, données fictives) | **OK (`RLS_PROBE_OK`, 0 ligne résiduelle)** | Confirmé : `admin` (Direction) lit les données établissement, ne peut ni modifier/supprimer `assessments` / `assessment_results` ni s'auto-élever dans `school_memberships` / `teacher_assignments`, et conserve la gestion des autres comptes ; le professeur propriétaire conserve ses écritures ; un professeur `disabled` (`20261007090000`) perd `teaches_class_subject`. (`supabase/staging/rls-probe.sql` non exécutable tel quel sans jeu de données préalable.) |
| Advisors Supabase (`get_advisors`) | **Aucun nouvel avertissement** | Sécurité : 3 `INFO` `rls_enabled_no_policy` (`focus_private.engine_keys`, `curriculum_catalogue_imports`, `curriculum_import_runs`), 1 `WARN` `focus_schema_version` pour `anon`, 12 `WARN` fonctions `SECURITY DEFINER` pour `authenticated` (tous attendus). Performance : 81 `INFO` `unused_index` (base vierge), 0 `auth_rls_initplan`, 0 FK non indexée. |

### Points ouverts / non vérifiés au 18 décembre 2026

- **Vercel Preview (`focus-app-nhkt`)** : **non vérifié** — le connecteur Vercel reçoit un `403` sur l'équipe `hamzaentreprise481-8876s-projects`. Variables d'environnement Preview/Production non lues et non modifiées.
- **Clé de signature et stockage scans sur staging** : clé neuve `FOCUS_ANALYSIS_SIGNING_KEY` (à installer dans `focus_private.engine_keys` et en variable Preview) et bucket privé `focus-scan-imports` (`npm run setup:scan-storage -- --commit`) restent à provisionner.
- **Mots de passe compromis** : dernière preuve le 12 novembre, protection désactivée sur le live (advisor `auth_leaked_password_protection`). Non revérifié le 18 décembre (ni sur le live, ni dans les advisors de staging cités ci-dessus).
- **Analyse IA réelle** : jamais prouvée sur modèle réel ; aucun essai le 18 décembre.
- **Copie locale** : `/Users/hamza/Documents/ChatGPT/focus/focus-app` (à `b6be926` avec diff local non commité selon le relevé précédent) reste en attente d'accord local de Hamza avant resynchronisation sur `work/verify-v1-20261113` (`8d43031`).
- **Observation projet live** : `list_projects` signale le projet live `wznqeofsvbutbvbyxfab` (`focus-app`) avec le statut `INACTIVE` (non interrogé, zéro contact avec le live).
- **Aucune fusion dans `main`** et **aucun déploiement en production**.

## Mise à jour du 18 décembre 2026 (git et GitHub uniquement)

Sources : `git fetch` du dépôt, `gh pr list`, `gh issue list`, `gh run view`, API GitHub du dépôt. **Non revérifiés ce jour** : base live Supabase (migrations, politiques, advisors, inventaire des données), Vercel (projet, branche servie, variables), crédit du modèle. Pour ces points, la section du 12 novembre reste la dernière preuve.

### Têtes de branche

| Branche | Tête | Date | Position |
| --- | --- | --- | --- |
| `main` | `6a88301` | 10 sept. | V0 à données fictives ; rien fusionné |
| `work/student-director-portals` | `1d9be27` | 12 nov. | inchangée ; base commune des branches ci-dessous |
| `work/verify-v1-20261113` | `8d43031` | 14 nov. | 10 commits sur `1d9be27` (PR #22) |
| `feature/visual-pedagogy-20261122` | `8fdd7a3` | 22 nov. | 13 commits sur `1d9be27` ; aucune PR ; **pas** incluse dans la branche APEX |
| `apex/focus-teacher-lessons-20261217` | `b385b03` | 17 déc. | 26 commits sur `8d43031` ; aucune PR |
| `claude/finish-focus-v1` | `bb5cecd` | 12 nov. | inchangée (PR #7 → `main`) |
| `docs/focus-sync-knowledge-base` | ce document | 18 déc. | poussée sur GitHub le 18 décembre (elle n'existait qu'en local) ; contient seulement la documentation, sur `1d9be27` |

### PR #22 (`work/verify-v1-20261113` → `work/student-director-portals`)

Ouverte, pas en brouillon, tête `8d43031`. Exécutions du 14 novembre sur ce commit :

| Contrôle | Résultat | Référence |
| --- | --- | --- |
| FOCUS checks (`verify`) | réussi | run `43580593470` |
| FOCUS isolated Supabase (`supabase`) | réussi | run `43580593511` |
| FOCUS Preview verification (`verify-preview`) | **échec** : verdict `NOT READY`, HTTP 503, `schemaVersion` `20261004090000`, `schemaUpToDate: false`, version requise `20261009120000` | run `43580641451` |
| FOCUS Preview E2E (real) (`e2e`) | **échec** : non exécuté car la Preview n'est pas prête | run `43580641448` |

Le détail des étapes du job `verify` (typecheck, lint, tests, build, routes, E2E) n'a pas été relu ce jour : seul le résultat global du job est vérifié. Les échecs de Preview viennent du schéma live non migré, pas d'un test applicatif en échec.

### Branche APEX du 17 décembre

- Issue #24 (ouverte par le propriétaire le 17 décembre, 0 commentaire) : missions séparées sur la base de cette branche à la tête `03ed65c`, sans suite de tests à lancer, sans écriture sur la base hébergée, sans déploiement ni fusion. Trois commits ont été ajoutés après `03ed65c` (`7988728`, `dcb7ec0`, `b385b03`). Aucun agent n'a rendu compte dans l'issue.
- Les 26 commits portent `[skip ci]` ; aucun fichier de `tests/` n'est modifié par rapport à `8d43031`.
- Elle copie les deux propositions dans `supabase/migrations/`, avec des écarts : `20261010090000_teacher_lesson_declarations` (2 lignes modifiées) et `20261010100000_direction_read_only_official_data` (70 lignes ajoutées, dont une RPC de revue réservée aux professeurs affectés). Elle ajoute `20261011100000_update_declared_lesson.sql`. Total : **32 migrations**. Les versions de `supabase/proposals/` restent présentes et diffèrent des versions copiées.
- Elle ajoute `/app/seances` (déclaration et correction de séances), la sélection d'établissement côté Direction et une exigence de ce schéma pour la Preview (`lib/deployment-health.ts`).
- Elle **modifie `FOCUS_PRODUCT.md`** (sections Direction et Features) : les séances et la Direction en lecture seule y sont décrites comme « staged in the release candidate », avec la mention qu'elles ne sont pas appliquées sur Supabase hébergé.
- Statut : **non prouvée** (ni CI, ni tests, ni Preview). Ses trois migrations nouvelles ne figurent pas dans `docs/LIVE_MIGRATION_PLAN.md`, qui n'en prévoit que trois (`20261007090000`, `20261007130000`, `20261009120000`).

### GitHub

- 10 PR ouvertes : #22, #21, #20, #18, #17, #16, #15, #14, #11, #7. #20 et #21 sont des films publicitaires (brouillons vers `main`).
- 1 issue ouverte : #24. Le compteur GitHub « 11 issues ouvertes » additionne les 10 PR et cette issue.
- Dernières fusions : #19 et #10, le 12 novembre (aucune dans `main`).

### Copies locales (machine du propriétaire)

- `/Users/hamza/Documents/ChatGPT/focus/focus-app` : sur `work/verify-v1-20261113` mais à `b6be926`, pas à `8d43031` comme sur GitHub ; modifications non commitées dans `.github/workflows/`, `tests/` et `scripts/`. Origine non vérifiée ; non touchées.
- `/Users/hamza/Documents/Codex/2026-11-12/new-chat-2/focus-app` : sur `docs/focus-sync-knowledge-base`, avec les deux composants modifiés déjà signalés le 12 novembre (`scan-stack-import.tsx`, `student-evidence-editor.tsx`), non touchés.

### Blocages : changements depuis le 12 novembre

Ce paragraphe enregistre le relevé git et GitHub seulement. La section « Décisions validées et exécution staging » ci-dessus lève la désignation de branche et le staging ; elle ne modifie pas le constat live du 14 novembre.

- Le live était encore à `20261004090000` le 14 novembre (run `43580641451`) ; non revérifié depuis. Aucune écriture sur le live le 18 décembre.
- Branche canonique tranchée le 18 décembre : `work/verify-v1-20261113`. Les autres lignes restent ouvertes : `apex/focus-teacher-lessons-20261217` contient `8d43031` mais ni `feature/visual-pedagogy-20261122` ni `claude/finish-focus-v1`.
- La version de `FOCUS_PRODUCT.md` diffère selon la branche ; celle de la branche APEX n'est pas validée.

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

État au **18 décembre 2026**. Ce qui est levé ce jour n'est plus un blocage. Ce qui reste ouvert garde la date de sa dernière preuve. L'audit du 12 novembre, plus haut, n'est pas réécrit.

Levés le 18 décembre 2026 :
- Branche canonique désignée : `work/verify-v1-20261113` (`8d43031`, PR #22).
- Staging créé : `focus-app-staging` (`cckjuyjuraxfayuwtdct`), 29/29 migrations appliquées, `focus_schema_version()` = `20261009120000`.
- Proposition « Direction en lecture seule » (`20261010100000`) vérifiée sur ce staging (aller-retour UP / DOWN / UP) et laissée active. Elle n'est pas dans `supabase/migrations/` sur GitHub et n'est pas sur le live.

Encore ouverts :
1. Live `wznqeofsvbutbvbyxfab` non migré et non interrogé le 18 décembre (`list_projects` : `INACTIVE`, zéro contact). Dernière preuve de schéma : `20261004090000` le 14 novembre (run `43580641451`). Les migrations `20261007090000`, `20261007130000`, `20261009120000` et la proposition `20261010100000` n'y sont pas appliquées. `main` reste la V0 (`6a88301`). Aucune fusion dans `main`, aucun déploiement en production.
2. Vercel Preview (`focus-app-nhkt`) : connecteur en `403` sur l'équipe `hamzaentreprise481-8876s-projects`. Variables Preview et Production non lues, non modifiées.
3. Clé neuve `FOCUS_ANALYSIS_SIGNING_KEY` absente : `focus_private.engine_keys` vide sur le staging ; variable Preview non créée.
4. Bucket privé `focus-scan-imports` non provisionné sur le staging (`npm run setup:scan-storage -- --commit` non lancé). Sur le live, aucun bucket au 12 novembre.
5. Protection contre les mots de passe compromis : désactivée sur le live au 12 novembre (advisor `auth_leaked_password_protection`). Non revérifiée le 18 décembre.
6. Analyse IA et Assistant élève jamais prouvés sur modèle réel. Aucun essai payant le 18 décembre.

## Ordre proposé (chaque étape demande l'accord du propriétaire)

Fait le 18 décembre 2026 :
1. Branche canonique : `work/verify-v1-20261113`. Le sort des autres lignes (`claude/finish-focus-v1`, `feature/visual-pedagogy-20261122`, `apex/focus-teacher-lessons-20261217`) reste à décider ; aucune n'est fusionnée.
2. Staging `focus-app-staging` créé ; les 29 migrations de la branche canonique y sont appliquées.
3. Proposition `20261010100000` vérifiée sur ce staging et laissée active. Adoption dans `supabase/migrations/`, puis promotion sur le live : non faite.

À faire :
4. Sur le staging seulement : installer `FOCUS_ANALYSIS_SIGNING_KEY` et créer le bucket privé `focus-scan-imports`. Ne pas toucher au live ni à la Production Vercel.
5. Débloquer l'accès Vercel (403) et faire pointer la Preview vers `focus-app-staging`, sans modifier la Production.
6. Activer la protection contre les mots de passe compromis (dernière preuve : désactivée sur le live, 12 novembre).
7. Analyse IA réelle de bout en bout sur le staging, données fictives. Étape payante : budget et moment non décidés. Non lancée.
8. Les contrôles hors Preview du commit `8d43031` ont réussi le 14 novembre (`verify` `43580593470`, `supabase` `43580593511`). `verify-preview` (`43580641451`) et `e2e` (`43580641448`) ont échoué parce que la Preview parlait au schéma live `20261004090000`. Les relancer une fois la Preview branchée sur le staging.
9. Seulement ensuite, et par une validation explicite séparée : live `wznqeofsvbutbvbyxfab`, puis `main`.

**Prochaine action concrète** : provisionner la clé de signature et le bucket `focus-scan-imports` sur `focus-app-staging`, et accorder l'accès Vercel au connecteur pour lever le 403. Ne pas fusionner dans `main`. Ne pas modifier `work/verify-v1-20261113`.

## Format de preuve

Pour chaque point : résultat observé, date, environnement, référence (commit, PR, chemin, rapport), limite éventuelle, prochaine action. Si un accès manque, dire lequel.

## Origine du pack

Conversation ChatGPT « Comparer Claude et Focus » (trois tours, sans pièce jointe), compilée le 12 novembre 2026 sans accès au code. Ses affirmations n'étaient pas des preuves ; ce document les remplace.
