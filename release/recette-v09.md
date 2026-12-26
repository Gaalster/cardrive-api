# CarDrive TCG 0.9.0 — remise aux testeurs
Branche prep/v0.9.0, dossier mobile, profil play-internal, Android, environnement preview, soumission automatique désactivée. Ne pas utiliser production. Conserver la clé Android habituelle et com.gaalster.cardrivetcg. Vérifier le numéro de version distant.
## Avant diffusion
- Tester avec une API isolée (remplacer EXPO_PUBLIC_API_URL du profil pour cette cible). Installer le schéma initial puis les migrations communauté, v04, duels et club si absentes. Aucune migration commerciale nécessaire. Tester la récupération uniquement avec un expéditeur Resend vérifié et des secrets serveur.
- Sur cette API activer REQUIRE_MASKED_REVIEW=true. Les clients antérieurs recevront 426 sans reconnaissance ni débit. Ce marqueur vérifie le parcours déclaré, pas le contenu du JPEG. Ne pas l’activer sur le serveur partagé avant migration des anciens testeurs.
- Comparer la politique publiée et la déclaration Play avec le registre v09.md. Ne pas déclarer les photos anonymes ou éphémères sans preuve. Documenter les traitements du SDK ML Kit sur appareil. Vérifier les flux avec données fictives.
## Scénarios bloquants sur Android
1. Refus du test : aucune ouverture de session. Acceptation puis refus caméra : garage accessible.
2. Cliché synthétique avec visage et plaque : masque visible, aucun envoi avant confirmation. Annulation, mise en arrière-plan, panne du détecteur et nouveau cliché : aucune photo brute transmise. Contrôler EXIF/GPS et purge du cache.
3. Mise à jour sans désinstallation : garage existant lisible. Sauvegarder puis restaurer sur deuxième téléphone, contrôler le changement de compte, l’export sans photo, l’effacement local et distant, la déconnexion et le retrait du partage.
4. Tester erreur réseau, doublon, cinq scans puis quota épuisé. Aucun achat ni annonce. Vérifier zéro crédit perdu après un échec.
5. Conserver pour chaque essai : date, version Android, code de version, attendu, constat et anomalie sans identifiant personnel. En cas d’échec suspendre la diffusion.
## Texte de version
Test gratuit réservé aux 19 ans et plus. Vérifie les zones masquées avant de transmettre une photo. Exporte ta progression et gère séparément les photos et l’historique de ton garage. Sauvegarde en ligne facultative sans photos.
