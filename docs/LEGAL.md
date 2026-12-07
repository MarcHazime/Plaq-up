# Légal : à faire avant la publication

Les pages sont dans `backend/public/legal/` et servies à `/legal/` (lien dans l'app via `mobile/constants/legal.ts`). Les textes sont des brouillons rédigés d'après le fonctionnement réel de l'app : à faire relire.

## À compléter (surlignés en jaune dans les pages)
- Identité de l'éditeur (nom, adresse, SIRET) : après création de la micro-entreprise. Pages `index.html`, `privacy.html`, `terms.html`.
- Médiateur de la consommation (`terms.html`).

## Choix à confirmer
- Âge minimum 15 ans (`privacy.html`). Les magasins demandent une classification d'âge : cohérente avec ce choix.
- Copies de signalements conservées après décision, sans durée fixée.
- Dès qu'un hébergeur ou prestataire change (ex. Sentry désactivé, publicité), mettre à jour la liste des destinataires.

## Quand les textes changent
Changer `TERMS_VERSION` dans `backend/src/account/terms.ts`. Chaque compte garde la date et la version acceptées. Au prochain lancement, tout compte qui n'a pas accepté cette version voit un écran bloquant (`mobile/app/terms.tsx`) : « J'accepte » ou déconnexion. Les comptes créés avant les conditions y passent aussi. Hors ligne, l'écran n'apparaît pas.

## Pour les magasins
Adresses à renseigner : politique de confidentialité = `/legal/privacy.html`, suppression de compte = `/legal/delete-account.html`. À terme, recopier les pages sur plaq-up.fr et changer `LEGAL_ORIGIN`.

## 2026-12-07 : éditeur particulier
Les trois champs jaunes sont remplis pour un test entre voisins : « Marc Hazime, particulier, éditeur non professionnel », contact `contact@plaq-up.fr`, sans adresse postale, sans SIRET, sans médiateur (service gratuit d'un particulier).
À reprendre avant la publication sur les magasins et avant l'abonnement (v1.1, activité professionnelle) : micro-entreprise, SIRET, adresse, médiateur de la consommation. À faire confirmer par un juriste ou une source officielle : l'identité du responsable de traitement attendue par le RGPD et l'adresse éventuellement exigée d'un éditeur identifiable.
