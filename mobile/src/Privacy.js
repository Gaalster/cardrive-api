import React, { useState } from "react";
import { View, Text, ScrollView, Button, Linking } from "react-native";
const copy = { color: "#eee", fontSize: 16, lineHeight: 24 };
export function Notice() {
  return (
    <View style={{ gap: 14 }}>
      <Text style={{ ...copy, fontWeight: "900", fontSize: 22 }}>
        CarDrive TCG · Test gratuit
      </Text>
      <Text style={copy}>
        PRAE Conseils · France. Test réservé aux personnes de 19 ans ou plus.
        Aucun achat ni publicité. Utilise uniquement tes propres photos à
        l’arrêt, sans personne, plaque lisible ni donnée privée. Les résultats
        IA sont indicatifs.
      </Text>
      <Text style={copy}>
        Compte : e-mail, empreinte du mot de passe, sessions et quotas pour
        assurer le service sur Render et Supabase (Paris pour la base).
        Récupération facultative par Resend. Ne partage jamais ton mot de passe.
      </Text>
      <Text style={copy}>
        Scanner facultatif : après vérification, l’image masquée est envoyée à
        Render puis Anthropic pour identification. Des traitements hors UE et
        hors Québec sont possibles. La suppression du garage ne supprime pas les
        copies techniques des prestataires.
      </Text>
      <Text style={copy}>
        Les photos du garage restent locales. La sauvegarde en ligne facultative
        contient ton profil, tes cartes, tes défis et ton historique jusqu’à
        suppression de la copie ou du compte. Restaurer remplace le garage
        local.
      </Text>
      <Text style={copy}>
        Club facultatif : pseudo, emblème et scores visibles des membres. Le
        partage de modèles avec tes amis est distinct et révocable. Pas de
        coordonnées personnelles, harcèlement ou usurpation. Signale ou bloque
        les abus dans Social.
      </Text>
      <Text style={copy}>
        Compte : suppression dans l’application ou via le lien ci-dessous. Pour
        accéder à tes données, les rectifier, les exporter, retirer un accord ou
        signaler un incident : kevin.deoliveira@praeconseils.com. Tes droits
        légaux restent applicables.
      </Text>
      <Button
        title="Politique de confidentialité"
        onPress={() =>
          Linking.openURL(
            "https://cardrive.kiki2823.chatgpt.site/confidentialite.html",
          )
        }
      />
      <Button
        title="Suppression du compte"
        onPress={() =>
          Linking.openURL("https://cardrive-native.onrender.com/delete-account")
        }
      />
    </View>
  );
}
export function Gate({ children }) {
  const [state, set] = useState(0);
  if (state === 1) return children;
  return (
    <ScrollView
      style={{ backgroundColor: "#10151b" }}
      contentContainerStyle={{
        paddingHorizontal: 22,
        paddingVertical: 64,
        gap: 20,
      }}
    >
      {state === 2 ? (
        <Text style={copy}>Accès fermé. Aucune connexion au compte.</Text>
      ) : (
        <>
          <Notice />
          <Button
            title="J’ai 19 ans ou plus et j’accepte les règles du test"
            onPress={() => set(1)}
          />
          <Button title="Refuser et quitter le test" onPress={() => set(2)} />
        </>
      )}
    </ScrollView>
  );
}

export function LocalRights({ player, restore }) {
  const { Alert, Share } = require("react-native");
  const [message, set] = useState("");
  const clean = player.garage.map(({ imageUri, ...card }) => card);
  const run = async (fn) => {
    try {
      await fn();
    } catch {
      set("Opération incomplète. Vérifie ton garage et réessaie.");
    }
  };
  return (
    <View style={{ gap: 12, paddingVertical: 14 }}>
      <Text style={copy}>
        Données sur ce téléphone · La copie en ligne est gérée séparément.
      </Text>
      <Button
        title="Exporter ma progression sans photos"
        onPress={() =>
          Alert.alert(
            "Exporter le fichier texte ?",
            "Le destinataire choisi pourra lire ton pseudo, tes cartes et ton historique.",
            [
              { text: "Annuler" },
              {
                text: "Partager",
                onPress: () =>
                  run(() =>
                    Share.share({
                      message: JSON.stringify({
                        name: player.name,
                        avatar: player.avatar,
                        garage: clean,
                        history: player.history,
                        completions: player.completions,
                      }),
                    }),
                  ),
              },
            ],
          )
        }
      />
      <Button
        title="Effacer les photos du garage"
        onPress={() =>
          Alert.alert(
            "Effacer les photos locales ?",
            "Les cartes restent dans le garage. Action définitive.",
            [
              { text: "Annuler" },
              {
                text: "Effacer",
                onPress: () =>
                  run(async () => {
                    await require("./photos").clearLocalPhotos(player.garage);
                    await restore({ ...player, garage: clean });
                    set("Photos du garage retirées.");
                  }),
              },
            ],
          )
        }
      />
      <Button
        title="Effacer mon historique local"
        onPress={() =>
          Alert.alert(
            "Effacer les derniers ajouts ?",
            "Le garage et les défis seront conservés.",
            [
              { text: "Annuler" },
              {
                text: "Effacer",
                onPress: () =>
                  run(async () => {
                    await restore({ ...player, history: [] });
                    set("Historique retiré.");
                  }),
              },
            ],
          )
        }
      />
      {!!message && <Text style={copy}>{message}</Text>}
    </View>
  );
}
