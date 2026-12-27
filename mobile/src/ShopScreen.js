import {Notice,LocalRights} from "./Privacy";
import {Vault,Recovery} from './Vault';
import { clearLocalPhotos } from "./photos";
import { loadPlayer, clearLocalPlayer } from "./playerStore";
import { DEMO_MODE } from "./config";
import React, { useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  TextInput,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  Linking,
  AppState,
  ActivityIndicator, Alert,
  Platform,
} from "react-native";
import { api, setToken } from "./api";

const PlayTest=null;
const checkoutAllowed = DEMO_MODE;
const money = (product) =>
  new Intl.NumberFormat("fr-FR", {
    style: "currency",
    currency: product.currency,
  }).format(product.amount / 100);

export function ShopScreen({ player, restore, entitlements, onRefresh, initialMode = "register", onAuthenticated, accountOnly = false, onDeleted, onSessionEnded }) {
  const [deleting, setDeleting] = useState(false);
  const [deletePassword, setDeletePassword] = useState("");
  const [deleteConfirmation, setDeleteConfirmation] = useState("");
  const [products, setProducts] = useState([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [email, setEmail] = useState("");
  const [recovering, setRecovering] = useState(false);
  const [password, setPassword] = useState("");
  const [register, setRegister] = useState(initialMode === "register");
  const lock = useRef(false);
  const connected = Boolean(entitlements.email);

  const run = async (action) => {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setMessage("");
    try {
      await action();
    } catch (error) {
      setMessage(error.message);
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };

  useEffect(() => {
    let live = true;
    if (!accountOnly && checkoutAllowed) api("/catalog")
      .then((data) => {
        if (live) setProducts(data.products);
      })
      .catch((error) => {
        if (live) setMessage(error.message);
      });
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") onRefresh().catch(() => {});
    });
    return () => {
      live = false;
      sub.remove();
    };
  }, [onRefresh, accountOnly]);

  const authenticate = () =>
    run(async () => {
      const data = await api(register ? "/auth/register" : "/auth/login", {
        email: email.trim(),
        password,
      });
      await setToken(data.token);
      setPassword("");
      await onRefresh();
      setMessage("Compte connecté. Tu peux commencer à scanner.");
      onAuthenticated?.();
    });

  const openPayment = (product) =>
    run(async () => {
      const data = await api("/checkout", { productId: product.id });
      if (data.demo) {
        await onRefresh();
        setMessage("Achat fictif validé : aucun paiement effectué.");
        return;
      }
      if (!data.url.startsWith("https://checkout.stripe.com/"))
        throw new Error("Adresse de paiement invalide");
      await Linking.openURL(data.url);
      setMessage(
        "Après le paiement, reviens ici et appuie sur « Actualiser mes achats ».",
      );
    });

  return (
    <ScrollView
      style={styles.page}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      <Text style={styles.eyebrow}>
        CARDRIVE TCG {DEMO_MODE ? "· DÉMO" : ""}
      </Text>
      <Text style={styles.title}>{accountOnly ? "Mon compte" : "Le stand"}</Text>
      {DEMO_MODE && (
        <Text style={styles.message}>
          Démonstration locale : prix illustratifs, achats fictifs, aucune
          connexion à Stripe.
        </Text>
      )}
      <Text style={styles.description}>
        {checkoutAllowed ? "Recharge tes scans ou découvre le CarDrive Pass." : "Retrouve ton compte et tes scans gratuits du jour."}
      </Text>
      {(accountOnly || !connected) && <View style={styles.card}>
        <Text style={styles.heading}>
          {connected ? "Mon compte" : "Ton compte CarDrive"}
        </Text>
        {connected ? (
          <>
            <Text style={styles.text}>{entitlements.email.replace(/^(.).*@/,'$1•••@')}</Text>
            {player&&!DEMO_MODE&&<Vault key={player.accountId} player={player} restore={restore}/>}
            {player&&!DEMO_MODE&&<LocalRights player={player} restore={restore}/> }
            <Text style={styles.balance}>
              {entitlements.isPremium
                ? "👑 CarDrive Pass actif"
                : `${entitlements.remaining || 0} scans disponibles`}
            </Text>
            <Text style={styles.description}>
              {entitlements.freeRemaining || 0}/5 gratuits aujourd’hui ·{" "}
              {entitlements.credits || 0} scans bonus ou achetés en réserve
            </Text>
            <Action
              label="Actualiser mon solde"
              disabled={busy}
              onPress={() =>
                run(async () => {
                  await onRefresh();
                  setMessage(
                    "Achats actualisés. Un paiement en cours de confirmation peut prendre quelques instants.",
                  );
                })
              }
            />
            {checkoutAllowed && <Action
              label={
                DEMO_MODE
                  ? "Désactiver le Pass fictif"
                  : "Gérer mon abonnement et mes factures"
              }
              disabled={busy}
              secondary
              onPress={() =>
                run(async () => {
                  const data = await api("/portal", {});
                  if (data.demo) {
                    await onRefresh();
                    setMessage("Pass fictif désactivé.");
                    return;
                  }
                  if (!data.url.startsWith("https://billing.stripe.com/"))
                    throw new Error("Adresse invalide");
                  await Linking.openURL(data.url);
                })
              }
            />
            }
            <Action
              label={
                DEMO_MODE ? "Réinitialiser les scans démo" : "Me déconnecter"
              }
              disabled={busy}
              secondary
              onPress={() =>
                run(async () => {
                  if (DEMO_MODE) {
                    await api("/demo/reset", {});
                    await onRefresh();
                    return;
                  }
                  const logout = api("/auth/logout", {}).catch(() => {});
                  await setToken(null);
                  onSessionEnded?.();
                  await logout;
                  await onRefresh().catch(() => {});
                })
              }
            />
            {!DEMO_MODE && <>
              <Action label="Supprimer mon compte" secondary disabled={busy} onPress={()=>setDeleting(!deleting)} />
              {deleting && <View>
                <Text style={styles.description}>Suppression définitive du compte, de ses crédits gratuits ou publicitaires et du garage sur cet appareil. Confirme avec ton mot de passe et le mot SUPPRIMER.</Text>
                <TextInput style={styles.input} value={deletePassword} onChangeText={setDeletePassword} secureTextEntry placeholder="Mot de passe actuel" placeholderTextColor="#aaa" autoCapitalize="none" />
                <TextInput style={styles.input} value={deleteConfirmation} onChangeText={setDeleteConfirmation} placeholder="SUPPRIMER" placeholderTextColor="#aaa" autoCapitalize="characters" />
                <Action label="Confirmer la suppression définitive" disabled={busy || !deletePassword || deleteConfirmation !== 'SUPPRIMER'} onPress={()=>run(async()=>{
                  await api('/account/delete',{password:deletePassword,confirmation:deleteConfirmation});
                  let incomplete=false;
                  try {
                    await setToken(null);
                    const local=await loadPlayer(entitlements.accountId);
                    await clearLocalPhotos(local?.garage||[]);
                  } catch { incomplete=true; }
                  try {await clearLocalPlayer(entitlements.accountId)} catch {incomplete=true}
                  setDeleting(false);setDeletePassword('');
                  onSessionEnded?.();onDeleted?.();
                  if(incomplete)Alert.alert("Compte supprimé","Effacement local incomplet. Efface les données de l’application dans les réglages Android.");
                })} />
                <Action label="Annuler" secondary disabled={busy} onPress={()=>{setDeleting(false);setDeletePassword('');setDeleteConfirmation('');}} />
              </View>}
            </>}
          </>
        ) : (
          <>
            <Text style={styles.description}>
              Connecte-toi pour scanner et retrouver tes achats sur un autre
              appareil. Ton garage reste sur cet appareil.
            </Text>
            <TextInput
              style={styles.input}
              value={email}
              onChangeText={v=>{setEmail(v);setMessage("")}}
              editable={recovering !== 2}
              placeholder="Adresse e-mail"
              placeholderTextColor="#85859c"
              autoCapitalize="none"
              keyboardType="email-address"
              autoComplete="email"
            />
            {!recovering && <TextInput
              style={styles.input}
              value={password}
              onChangeText={v=>{setPassword(v);setMessage("")}}
              placeholder="Mot de passe (12 caractères minimum)"
              placeholderTextColor="#85859c"
              secureTextEntry
              autoCapitalize="none"
              autoComplete={register ? "new-password" : "current-password"}
            />}
            <Text style={styles.text}>Ton e-mail identifie ton compte. Le serveur conserve une empreinte de ton mot de passe.</Text>
            <Text accessibilityRole="link" style={{color:'#F4C95D',paddingVertical:12}} onPress={()=>Linking.openURL('https://cardrive.kiki2823.chatgpt.site/confidentialite.html')}>Politique de confidentialité</Text>
            {!register&&!DEMO_MODE&&<Recovery email={email} disabled={busy} onActive={setRecovering} clear={()=>{setPassword('');setMessage('')}}/>}
            {!recovering && <>
            <Action
              label={register ? "Créer mon compte" : "Me connecter"}
              disabled={busy || !email || password.length < 12}
              onPress={authenticate}
            />
            <Action
              label={register ? "J’ai déjà un compte" : "Créer un compte"}
              secondary
              disabled={busy}
              onPress={() => {setPassword("");setMessage("");setRegister(!register)}}
            />
            </>}
          </>
        )}
      </View>
      }
      {!!message && (
        <Text accessibilityRole="alert" style={styles.message}>
          {message}
        </Text>
      )}
      {busy && <ActivityIndicator color="#F4C95D" />}
      {accountOnly && <Action label="Contacter le support" secondary onPress={()=>Linking.openURL("https://cardrive-native.onrender.com/support").catch(()=>setMessage("Impossible d’ouvrir le support."))} />}
      {accountOnly&&<Notice/>}
      <Action label="Confidentialité" secondary onPress={()=>Linking.openURL('https://cardrive.kiki2823.chatgpt.site/confidentialite.html').catch(()=>setMessage('Impossible d’ouvrir la page.'))} />
      {!accountOnly && <>
      {PlayTest && connected && <PlayTest refresh={onRefresh}/> }
      {!checkoutAllowed && !PlayTest && (
        <Text style={styles.message}>
          Les achats dans cette version mobile ne sont pas encore disponibles.
        </Text>
      )}
      {checkoutAllowed && ["payment", "subscription"].map((mode) => (
        <View key={mode}>
          <Text style={styles.section}>
            {mode === "payment" ? "Packs de scans" : "CarDrive Pass"}
          </Text>
          {products
            .filter((product) => product.mode === mode)
            .map((product) => (
              <View key={product.id} style={styles.card}>
                <Text style={styles.heading}>{product.name}</Text>
                <Text style={styles.price}>
                  {money(product)}
                  {product.interval === "month"
                    ? " / mois"
                    : product.interval === "year"
                      ? " / an"
                      : ""}
                </Text>
                <Text style={styles.description}>
                  {product.mode === "payment"
                    ? `${product.credits} scans, sans expiration. Les scans gratuits sont utilisés en premier.`
                    : "Scans illimités pendant la durée de l’abonnement. Renouvellement automatique, résiliable depuis ton compte."}
                </Text>
                <Action
                  disabled={
                    busy ||
                    !connected ||
                    !checkoutAllowed ||
                    (mode === "subscription" && entitlements.isPremium)
                  }
                  label={
                    mode === "payment"
                      ? DEMO_MODE
                        ? "Simuler ce pack — gratuit"
                        : "Acheter ce pack"
                      : entitlements.isPremium
                        ? "Pass actif"
                        : DEMO_MODE
                          ? "Simuler ce Pass — gratuit"
                          : "Choisir ce Pass"
                  }
                  onPress={() => openPayment(product)}
                />
              </View>
            ))}
        </View>
      ))}
      {checkoutAllowed && !products.length && (
        <Action
          label="Recharger les offres"
          disabled={busy}
          onPress={() =>
            run(async () => setProducts((await api("/catalog")).products))
          }
        />
      )}
      {checkoutAllowed && <Text style={styles.description}>
        {DEMO_MODE
          ? "Les achats démo sont simulés sur cet appareil. Aucun paiement, aucune carte bancaire."
          : "Paiement sécurisé par Stripe. Les achats sont activés après confirmation du paiement. Les codes de réduction se saisissent sur la page de paiement."}
      </Text>}
      </>}
    </ScrollView>
  );
}
function Action({ label, onPress, disabled, secondary }) {
  return (
    <TouchableOpacity
      accessibilityRole="button"
      accessibilityState={{ disabled: Boolean(disabled) }}
      onPress={onPress}
      disabled={disabled}
      style={[
        styles.button,
        secondary && styles.secondary,
        disabled && { opacity: 0.4 },
      ]}
    >
      <Text style={[styles.buttonText, secondary && { color: "#F4C95D" }]}>
        {label}
      </Text>
    </TouchableOpacity>
  );
}
const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: "#090C10" },
  content: { padding: 20, paddingBottom: 48 },
  eyebrow: {
    color: "#F4C95D",
    letterSpacing: 3,
    fontSize: 10,
    fontWeight: "800",
  },
  title: {
    color: "#f0f0f8",
    fontSize: 32,
    fontWeight: "900",
    marginVertical: 10,
  },
  description: {
    color: "#aaaabe",
    fontSize: 13,
    lineHeight: 20,
    marginBottom: 12,
  },
  text: { color: "#f0f0f8", fontSize: 14 },
  balance: {
    color: "#F4C95D",
    fontSize: 18,
    marginVertical: 12,
    fontWeight: "700",
  },
  card: {
    padding: 18,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "#303943",
    backgroundColor: "#151B22",
    marginBottom: 16,
  },
  heading: {
    color: "#f0f0f8",
    fontSize: 18,
    fontWeight: "800",
    marginBottom: 12,
  },
  section: {
    color: "#f0f0f8",
    fontSize: 20,
    fontWeight: "800",
    marginVertical: 16,
  },
  price: {
    color: "#F4C95D",
    fontSize: 28,
    fontWeight: "900",
    marginBottom: 12,
  },
  input: {
    color: "#f0f0f8",
    padding: 14,
    borderRadius: 10,
    backgroundColor: "#090C10",
    marginBottom: 10,
  },
  button: {
    backgroundColor: "#F4C95D",
    borderRadius: 12,
    padding: 14,
    alignItems: "center",
    marginTop: 8,
  },
  secondary: { backgroundColor: "#242019" },
  buttonText: { color: "#090C10", fontWeight: "800", textAlign: "center" },
  message: {
    color: "#F4C95D",
    backgroundColor: "#242019",
    padding: 14,
    borderRadius: 12,
    marginBottom: 16,
    lineHeight: 20,
  },
});
