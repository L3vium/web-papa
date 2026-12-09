# Règles de travail (Claude)

## Git et déploiement
- Remote : `git@github.com:L3vium/web-papa.git`.
- **Chaque feature** est committée puis poussée sur la branche **`dev`**, une par une, dès qu'elle est terminée et vérifiée (typecheck, tests concernés).
- **À la fin de chaque prompt**, `dev` est fusionnée dans **`main`** et `main` est poussée.
- Un push sur `main` déclenche le déploiement automatique sur Firebase, projet **`bank-risk-formation`** (« bank risk formation »), via `.github/workflows/deploy.yml`. Authentification sans clé : Workload Identity Federation, limitée au dépôt `L3vium/web-papa` et à la branche `main`.
- Après le push sur `main`, suivre le run GitHub Actions jusqu'au bout, vérifier le site en ligne, puis **donner le lien** à l'utilisateur : https://bank-risk-formation.web.app
- Ne jamais pousser de secret. La configuration Web Firebase (`web/.env.production`) et les variables non secrètes des Functions (`functions/.env.bank-risk-formation`) sont publiques et versionnées ; les secrets vivent dans Secret Manager (`firebase functions:secrets:set …`).

## Projet Firebase
- ID : `bank-risk-formation` (`.firebaserc`). Région des Functions : `europe-west1`. Firestore : `eur3`.
- Le site est rendu côté serveur par la fonction `ssr` : le forfait **Blaze** est obligatoire pour que les pages s'affichent.
- Compte administrateur : `baptiste.vuliem@outlook.com` (claim `admin`, MFA TOTP exigée pour /admin).

## Leçons
Voir [tasks/lessons.md](tasks/lessons.md).
