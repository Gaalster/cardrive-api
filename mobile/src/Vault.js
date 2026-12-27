import React, { useState } from "react";
import { View, Text, TextInput, TouchableOpacity, Alert } from "react-native";
import { api } from "./api";
import { C, RARITIES } from "./game";
const body = { color: C.text, lineHeight: 21 };
const panel = {
  backgroundColor: C.card,
  padding: 14,
  borderRadius: 14,
  gap: 10,
  marginVertical: 8,
};
function Button({ title, onPress, busy }) {
  return (
    <TouchableOpacity
      accessibilityRole="button"
      disabled={busy}
      onPress={onPress}
      style={{ paddingVertical: 12 }}
    >
      <Text style={{ color: C.accent, fontWeight: "800" }}>{title}</Text>
    </TouchableOpacity>
  );
}
export function Recovery({ email, clear, onActive, disabled }) {
  const [step, set] = useState(0),
    [code, c] = useState(""),
    [password, p] = useState(""),
    [confirmation, confirm] = useState(""),
    [msg, m] = useState(""),
    [busy, b] = useState(false);
  async function run() {
    if (step === 2 && confirmation !== password) {
      m("Les deux mots de passe sont différents.");
      return;
    }
    onActive?.(2);
    b(true);
    try {
      await api(
        "/auth/recover",
        step === 1 ? { email } : { code: code.trim(), password },
      );
      clear();
      c("");
      p("");
      confirm("");
      onActive?.(step === 1 ? 2 : false);
      m(
        step === 1
          ? "Si ce compte existe, colle ici le code envoyé par e-mail (15 min)."
          : "Mot de passe modifié. Reconnecte-toi.",
      );
      set(step === 1 ? 2 : 0);
    } catch (e) {
      onActive?.(step);
      m(e.status === 404 ? "Code invalide ou expiré." : e.message);
    } finally {
      b(false);
    }
  }
  return (
    <View style={panel}>
      <Button
        title={step ? "Annuler" : "Mot de passe oublié ?"}
        busy={busy || disabled}
        onPress={() => {
          clear();
          onActive?.(step ? false : 1);
          confirm("");
          set(step ? 0 : 1);
          m("");
          p("");
          c("");
        }}
      />
      {step === 1 && (
        <>
          <Text style={body}>
            Adresse du compte à renseigner ci-dessus. CarDrive utilise Resend
            pour envoyer le code.
          </Text>
          <Button
            busy={busy || !email.trim()}
            title="Envoyer le code"
            onPress={run}
          />
        </>
      )}
      {!!msg && (
        <Text accessibilityRole="alert" style={body}>
          {msg}
        </Text>
      )}
      {step === 2 && (
        <>
          {[
            [code, c, "Code reçu"],
            [password, p, "Nouveau mot de passe (12 à 128 caractères)"],
            [confirmation, confirm, "Confirmer le nouveau mot de passe"],
          ].map(([value, change, label]) => (
            <TextInput
              key={label}
              accessibilityLabel={label}
              placeholder={label}
              placeholderTextColor={C.muted}
              style={{ ...body, padding: 12, backgroundColor: C.bg }}
              secureTextEntry
              autoComplete={change === c ? "off" : "new-password"}
              autoCapitalize="none"
              autoCorrect={false}
              value={value}
              onChangeText={change}
            />
          ))}
          <Button
            busy={
              busy ||
              password.length < 12 ||
              password.length > 128 ||
              !code.trim()
            }
            title="Modifier le mot de passe"
            onPress={run}
          />
        </>
      )}
    </View>
  );
}
export function Vault({ player, restore }) {
  const [snap, set] = useState(null),
    [msg, m] = useState(""),
    [busy, b] = useState(false);
  const owner = player.accountId;
  async function run(action) {
    b(true);
    m("");
    try {
      if (action === "restore") {
        const d = snap.doc;
        if (d.schema !== 1 || d.garage.some((x) => !RARITIES[x.rarity.id]))
          throw Error("Mets à jour CarDrive.");
        const garage = d.garage.map((x) => ({
          ...x,
          rarity: RARITIES[x.rarity.id],
          imageUri: player.garage.find((y) => y.id === x.id)?.imageUri || null,
        }));
        await restore({
          ...player,
          name: d.name,
          avatar: d.avatar,
          garage,
          completions: d.completions,
          history: d.history || [],
        });
        m("Garage restauré.");
        return;
      }
      const { name, avatar, garage, completions, history } = player;
      await (action === "read"
        ? Promise.resolve()
        : api("/backup", {
            owner,
            action,
            revision: snap.revision,
            doc:
              action === "save"
                ? {
                    schema: 1,
                    name,
                    avatar,
                    garage: garage.map(({ imageUri, ...rest }) => rest),
                    completions,
                    history,
                  }
                : undefined,
          }));
      set(await api("/backup", { action: "read", owner }));
      if (action !== "read")
        m(action === "save" ? "Sauvegarde effectuée." : "Copie supprimée.");
    } catch (e) {
      set(null);
      m(
        e.status === 409
          ? "Copie modifiée ailleurs. Actualise avant de continuer."
          : e.message,
      );
    } finally {
      b(false);
    }
  }
  const btn = (title, action, warn) => (
    <Button
      title={title}
      busy={busy}
      onPress={() =>
        warn
          ? Alert.alert(title, warn, [
              { text: "Annuler" },
              { text: "Confirmer", onPress: () => run(action) },
            ])
          : run(action)
      }
    />
  );
  return (
    <View style={panel}>
      <Text style={{ ...body, fontWeight: "800" }}>
        Sauvegarde manuelle · {player.garage.length} cartes locales
      </Text>
      <Text style={body}>
        Copie privée sur Supabase : nom de joueur, avatar, cartes, historique et
        défis. Photos uniquement sur cet appareil. Conservation jusqu’à
        suppression de la copie ou du compte.
      </Text>
      {btn(busy ? "Patiente…" : "Consulter la copie en ligne", "read")}
      {!!msg && <Text style={body}>{msg}</Text>}
      {snap && (
        <>
          <Text style={body}>
            {snap.doc
              ? snap.doc.garage.length +
                " cartes · " +
                new Date(snap.saved).toLocaleString("fr-FR")
              : "Aucune copie en ligne."}
          </Text>
          {btn(
            "Sauvegarder maintenant",
            "save",
            "Envoyer ce garage et remplacer la copie en ligne ?",
          )}
          {snap.doc && (
            <>
              {btn(
                "Restaurer sur cet appareil",
                "restore",
                "Remplacer la progression locale ? Les cartes locales absentes de la copie seront perdues.",
              )}
              {btn(
                "Supprimer la copie en ligne",
                "erase",
                "Suppression définitive de la copie distante uniquement.",
              )}
            </>
          )}
        </>
      )}
    </View>
  );
}
