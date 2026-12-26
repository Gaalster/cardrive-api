import React, { useEffect, useState } from "react";
import { View, Text, Button, Linking } from "react-native";
import * as Play from "expo-iap";
import { api } from "./api";
export function PlayTest({ refresh }) {
  const [items, set] = useState([]),
    [msg, m] = useState("Connexion à Google Play…"),
    [config, c] = useState(null);
  async function validate(p) {
    if (p.purchaseState !== "purchased") return m("Paiement en attente");
    const sku = p.productId;
    await api("/play", { sku, token: p.purchaseToken });
    if (!p.isAcknowledgedAndroid || sku.startsWith("scans_"))
      await Play.finishTransaction({
        purchase: p,
        isConsumable: sku.startsWith("scans_"),
      });
    await refresh();
    m("Achat de test vérifié.");
  }
  useEffect(() => {
    let alive = true;
    const listener = Play.purchaseUpdatedListener((p) =>
      validate(p).catch((e) => m(e.message)),
    );
    const errors = Play.purchaseErrorListener(() =>
      m("Transaction interrompue."),
    );
    async function start() {
      const cfg = await api("/play", { action: "catalog" });
      if (!alive) return;
      await Play.initConnection();
      const packs = await Play.fetchProducts({
        skus: cfg.packs,
        type: "in-app",
      });
      const passes = await Play.fetchProducts({
        skus: cfg.passes,
        type: "subs",
      });
      if (alive) {
        c(cfg);
        set([...(packs || []), ...(passes || [])]);
        m(
          "Compte testeur de licence uniquement. Annule si Google ne propose pas de carte de test.",
        );
      }
    }
    start().catch((e) => m(e.message));
    return () => {
      alive = false;
      listener.remove();
      errors.remove();
      Play.endConnection().catch(() => {});
    };
  }, []);
  async function buy(p) {
    const sub = config.passes.includes(p.id);
    const google = { skus: [p.id], obfuscatedAccountId: config.account };
    if (sub) {
      const offerToken =
        p.subscriptionOffers?.find((o) => !o.id)?.offerTokenAndroid ||
        p.subscriptionOffers?.[0]?.offerTokenAndroid;
      if (!offerToken) return m("Offre indisponible");
      google.subscriptionOffers = [{ sku: p.id, offerToken }];
    }
    await Play.requestPurchase({
      type: sub ? "subs" : "in-app",
      request: { google },
    });
  }
  return (
    <View style={{ gap: 14, paddingVertical: 16 }}>
      <Text style={{ color: "#ffd778" }}>Tests Google Play · {msg}</Text>
      {items.map((p) => (
        <Button
          key={p.id}
          title={p.title + " · " + p.displayPrice}
          onPress={() => buy(p).catch(() => m("Achat indisponible"))}
        />
      ))}
      {config && (
        <Button
          title="Restaurer les achats disponibles"
          onPress={async () => {
            try {
              for (const p of await Play.getAvailablePurchases())
                await validate(p);
            } catch {
              m("Restauration impossible");
            }
          }}
        />
      )}
      <Button
        title="Gérer mes abonnements"
        onPress={() =>
          Linking.openURL("https://play.google.com/store/account/subscriptions")
        }
      />
    </View>
  );
}
