import React, { useState, useEffect } from "react";
import { Text, View, TouchableOpacity } from "react-native";
import { api } from "./api";
import { catalog, key } from "./collection.mjs";
import { C } from "./game";
// Freeze this ordering when extending the catalogue: IDs are stored on the server.
const cars = Object.entries(catalog).flatMap(([make, models]) =>
  models.map((model) => ({ make, model })),
);
const gold = { color: C.accent, fontWeight: "800", fontSize: 16 };
const body = { color: C.text, lineHeight: 22 };
export function Club({ player, target }) {
  const [data, set] = useState(null),
    [busy, b] = useState(false),
    [error, m] = useState(""),
    [open, o] = useState(false);
  const keys = new Set(player.garage.map(key));
  const mine = cars.flatMap((c, i) => (keys.has(key(c)) ? [i] : []));
  async function run(action, extra = {}) {
    b(true);
    m("");
    try {
      set(await api("/club", { action, ...extra }));
      if (target) o(true);
    } catch (e) {
      set(null);
      m(e.message);
    } finally {
      b(false);
    }
  }
  useEffect(() => {
    if (!target) run("state");
  }, [target]);
  const btn = (label, fn) => (
    <TouchableOpacity
      accessibilityRole="button"
      disabled={busy}
      onPress={fn}
      style={{ paddingVertical: 12 }}
    >
      <Text style={gold}>{label}</Text>
    </TouchableOpacity>
  );
  const other = data?.cards || [];
  const names = (ids) =>
    ids.map((i) => cars[i].make + " " + cars[i].model).join(" · ") || "—";
  const common = mine.filter((i) => other.includes(i));
  return (
    <View
      style={{
        backgroundColor: C.surface,
        padding: 12,
        borderRadius: 14,
        gap: 6,
      }}
    >
      {!!error && <Text style={body}>{error}</Text>}
      {target ? (
        <>
          {btn(
            open ? "Fermer la comparaison" : "Comparer nos collections",
            () => (open ? o(false) : run("compare", { target })),
          )}
          {open &&
            data &&
            (data.cards ? (
              <>
                <Text style={gold}>
                  {data.badge} Ami {other.length}/92 · Toi {mine.length}/92
                </Text>
                <Text style={body}>
                  En commun ({common.length}) : {names(common)}
                </Text>
                <Text style={body}>
                  Chez ton ami uniquement :{" "}
                  {names(other.filter((i) => !mine.includes(i)))}
                </Text>
                <Text style={body}>
                  Chez toi uniquement :{" "}
                  {names(mine.filter((i) => !other.includes(i)))}
                </Text>
              </>
            ) : (
              <Text style={body}>Cet ami ne partage pas sa collection.</Text>
            ))}
        </>
      ) : (
        <>
          {data && (
            <>
              <Text style={gold}>
                {data.badge} {data.month} · {data.score} scans ·{" "}
                {data.score ? "N° " + data.rank : "Non classé"}
              </Text>
              <Text style={body}>Emblème visible au classement mensuel</Text>
              <View
                style={{ flexDirection: "row", justifyContent: "space-around" }}
              >
                {["🏁", "🏎️", "⚡", "🔥", "🏆"].map((badge) => (
                  <View key={badge}>
                    {btn(badge, () => run("badge", { badge }))}
                  </View>
                ))}
              </View>
              {btn(open ? "Masquer le top 50" : "Classement mensuel", () =>
                o(!open),
              )}
              {open && (
                <>
                  <Text style={body}>
                    Scans validés depuis le lancement ou le début du mois, heure
                    de Paris.
                  </Text>
                  {data.leaders.map((p, i) => (
                    <Text key={i} style={body}>
                      {p.rank}. {p.badge} {p.name} · {p.score}
                    </Text>
                  ))}
                  {!data.leaders.length && (
                    <Text style={body}>Aucun scan ce mois-ci.</Text>
                  )}
                </>
              )}
              <Text style={body}>
                {data.shared ? "Partage actif" : "Privé"} · Seuls tes amis
                actuels et futurs peuvent voir la liste que tu partages. Aucun
                envoi de photo. Mise à jour manuelle.
              </Text>
              {btn(
                (data.shared
                  ? "Actualiser la liste partagée"
                  : "Partager avec mes amis") +
                  " (" +
                  mine.length +
                  "/92)",
                () => run("share", { cards: mine }),
              )}
              {data.shared &&
                btn("Effacer la liste partagée", () => run("hide"))}
            </>
          )}
          {btn(busy ? "Patiente…" : "Actualiser mon classement", () =>
            run("state"),
          )}
        </>
      )}
    </View>
  );
}
