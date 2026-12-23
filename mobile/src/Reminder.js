import React, { useEffect, useState } from "react";
import { View, Text, TouchableOpacity, Platform } from "react-native";
import { C } from "./game";
import { dailyReward } from "./series.mjs";
import { getPeriodStart } from "./game";
const id = "garage-daily";
export function Reminder({ completions }) {
  const [active, set] = useState(false),
    [busy, b] = useState(true),
    [error, m] = useState("");
  useEffect(() => {
    if (Platform.OS === "web") return;
    async function read() {
      const N = require("expo-notifications");
      set(
        (await N.getAllScheduledNotificationsAsync()).some(
          (n) => n.identifier === id,
        ),
      );
    }
    read()
      .catch(() => m("Rappels indisponibles."))
      .finally(() => b(false));
  }, []);
  async function toggle() {
    b(true);
    m("");
    try {
      const N = require("expo-notifications");
      if (active) {
        await N.cancelScheduledNotificationAsync(id);
        set(false);
        return;
      }
      if (Platform.OS === "android")
        await N.setNotificationChannelAsync(id, {
          name: "Défis du garage",
          importance: N.AndroidImportance.DEFAULT,
        });
      if (!(await N.requestPermissionsAsync()).granted) {
        m(
          "Notifications refusées. Autorise-les dans les réglages du téléphone.",
        );
        return;
      }
      await N.scheduleNotificationAsync({
        identifier: id,
        content: {
          title: "CarDrive TCG",
          body: "Découvre les défis du jour dans ton garage.",
        },
        trigger: {
          type: N.SchedulableTriggerInputTypes.DAILY,
          hour: 18,
          minute: 0,
          channelId: id,
        },
      });
      set(true);
    } catch {
      m("Impossible de modifier le rappel.");
    } finally {
      b(false);
    }
  }
  const reward = dailyReward(completions, getPeriodStart("daily"));
  const done = completions.find(
    (c) =>
      c.challengeId === "firstScan" &&
      c.periodStart === getPeriodStart("daily"),
  );
  return (
    <View
      style={{
        padding: 16,
        borderRadius: 16,
        backgroundColor: C.card,
        marginBottom: 16,
        gap: 8,
      }}
    >
      <Text style={{ color: C.accent, fontWeight: "900", fontSize: 18 }}>
        Série · Jour {reward?.count || done?.streak || 1}
      </Text>
      <Text style={{ color: C.text }}>
        {reward
          ? "Premier scan IA non corrigé ajouté aujourd’hui : +" +
            reward.points +
            " pts à gagner."
          : "Bonus quotidien obtenu : +" + (done?.bonusScore || 0) + " pts."}
      </Text>
      <Text style={{ color: C.muted }}>
        +5 points par jour consécutif, jusqu’à 55 points.
      </Text>
      {Platform.OS !== "web" && (
        <TouchableOpacity
          accessibilityRole="switch"
          accessibilityState={{ checked: active }}
          disabled={busy}
          onPress={toggle}
          style={{ paddingVertical: 12 }}
        >
          <Text style={{ color: C.accent, fontWeight: "700" }}>
            {active ? "Désactiver" : "Activer"} le rappel quotidien à 18 h sur
            cet appareil
          </Text>
        </TouchableOpacity>
      )}
      {!!error && <Text style={{ color: C.text }}>{error}</Text>}
    </View>
  );
}
