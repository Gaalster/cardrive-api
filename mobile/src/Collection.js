import React, { useState, useRef, useEffect } from "react";
import {
  View,
  Text,
  Animated,
  TouchableOpacity,
  TextInput,
  AccessibilityInfo,
} from "react-native";
import { C } from "./game";
import { key, norm, stats, event } from "./collection.mjs";
const box = {
  backgroundColor: C.card,
  borderRadius: 16,
  padding: 16,
  marginBottom: 14,
  gap: 10,
};
const gold = { color: C.accent, fontWeight: "800", fontSize: 16 };
const copy = { color: C.text, lineHeight: 21 };
const link = (title, fn) => (
  <TouchableOpacity
    accessibilityRole="button"
    onPress={fn}
    style={{ paddingVertical: 10 }}
  >
    <Text style={gold}>{title}</Text>
  </TouchableOpacity>
);
export function Reveal({ children, foil }) {
  const value = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    let active = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((reduced) => {
        if (active && !reduced)
          Animated.timing(value, {
            toValue: 1,
            duration: 950,
            useNativeDriver: true,
          }).start();
      })
      .catch(() => {});
    return () => {
      active = false;
      value.stopAnimation();
    };
  }, []);
  return (
    <Animated.View
      style={{
        overflow: "hidden",
        borderRadius: 16,
        transform: [
          {
            scale: value.interpolate({
              inputRange: [0, 0.48, 1],
              outputRange: [1, 1.035, 1],
            }),
          },
        ],
      }}
    >
      {children}
      {foil && (
        <Animated.View
          pointerEvents="none"
          style={{
            position: "absolute",
            top: -200,
            bottom: -200,
            flexDirection: "row",
            transform: [
              {
                translateX: value.interpolate({
                  inputRange: [0, 1],
                  outputRange: [-300, 900],
                }),
              },
              { rotate: "20deg" },
            ],
          }}
        >
          {["#74fff644", "#fff8", "#f899ff55"].map((color) => (
            <View key={color} style={{ backgroundColor: color, width: 32 }} />
          ))}
        </Animated.View>
      )}
    </Animated.View>
  );
}
export function Review({ car, garage, save, cancel }) {
  const [edit, toggle] = useState(false),
    [draft, set] = useState(car),
    [busy, b] = useState(false);
  const next = {
    ...draft,
    make: draft.make.trim(),
    model: draft.model.trim(),
    year: String(draft.year || "").trim(),
  };
  const changed =
    key(car) !== key(next) || String(car.year || "") !== next.year;
  const dup = garage.find((x) => key(x) === key(next));
  return (
    <View style={box}>
      <Text style={copy}>
        {car.confidence < 70
          ? "Identification incertaine. Vérifie le modèle."
          : "Vérifie la fiche avant de la conserver."}
      </Text>
      {link(edit ? "Revenir au résultat IA" : "Corriger la fiche", () => {
        set(car);
        toggle(!edit);
      })}
      {edit &&
        [
          ["make", "Marque"],
          ["model", "Modèle"],
          ["year", "Année"],
        ].map(([k, label]) => (
          <View key={k}>
            <Text style={copy}>{label}</Text>
            <TextInput
              style={{ ...copy, backgroundColor: C.bg, padding: 12 }}
              accessibilityLabel={label}
              maxLength={k === "year" ? 16 : 80}
              value={String(draft[k] || "")}
              onChangeText={(v) => set({ ...draft, [k]: v })}
            />
          </View>
        ))}
      <Text style={copy}>
        {dup
          ? "Déjà dans le garage · exemplaire n° " +
            ((dup.count || 1) + 1) +
            " · fiche existante conservée"
          : changed
            ? "Fiche personnelle · les caractéristiques IA et la rareté estimée seront retirées."
            : "Nouvelle carte"}
      </Text>
      {norm(next.make) && norm(next.model) && !busy ? (
        link(dup ? "Compter ce doublon" : "Ajouter au garage", async () => {
          b(true);
          try {
            await save(next, changed, dup);
          } finally {
            b(false);
          }
        })
      ) : (
        <Text style={copy}>
          {busy ? "Enregistrement…" : "Renseigne la marque et le modèle."}
        </Text>
      )}
      {!busy && link("Annuler", cancel)}
    </View>
  );
}
export function Journal({ player }) {
  const [tab, set] = useState(""),
    [make, pick] = useState("");
  const cards = player.garage,
    rows = stats(cards),
    month = event(cards);
  const badges = [
    cards.length && "Premier scan",
    cards.length >= 10 && "Collectionneur",
    cards.some((c) => c.rarity.stars >= 3) && "Chasseur de raretés",
    rows.some((r) => r.pct === 100) && "Série complète",
    month.count === 3 && "Trio du mois",
  ].filter(Boolean);
  return (
    <View style={box}>
      <Text style={gold}>Trio du mois · {month.count}/3</Text>
      <Text style={copy}>
        Ajoute une voiture de chaque marque avant la fin du mois (UTC) :{" "}
        {month.makes.join(" · ")}
      </Text>
      <Text style={copy}>
        Badges · {badges.join("  /  ") || "Ajoute ta première carte"}
      </Text>
      <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
        {["Catalogue", "Historique"].map((t) => (
          <View key={t}>
            {link(tab === t ? "Fermer" : t, () => set(tab === t ? "" : t))}
          </View>
        ))}
      </View>
      {tab === "Catalogue" && (
        <>
          <Text style={copy}>
            Sélection de {rows.reduce((n, r) => n + r.models.length, 0)}{" "}
            modèles. Les variantes hors liste restent dans le garage.
          </Text>
          {rows.map((r) => (
            <View key={r.make}>
              {link(
                r.make +
                  " · " +
                  r.found.length +
                  "/" +
                  r.models.length +
                  " · " +
                  r.pct +
                  " %",
                () => pick(make === r.make ? "" : r.make),
              )}
              {make === r.make && (
                <Text style={copy}>
                  {r.models
                    .map((m) => (r.found.includes(m) ? "✓ " : "○ ") + m)
                    .join("   ")}
                </Text>
              )}
            </View>
          ))}
        </>
      )}
      {tab === "Historique" && (
        <>
          <Text style={copy}>
            100 derniers ajouts, doublons inclus, depuis la mise à jour.
          </Text>
          {(player.history || []).map((h) => (
            <Text key={h.id} style={copy}>
              {new Date(h.at).toLocaleDateString("fr-FR")} · {h.label}
              {h.dup ? " · doublon" : ""}
            </Text>
          ))}
        </>
      )}
    </View>
  );
}
