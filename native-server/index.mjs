import {play} from './play.mjs';
import {backup,recover} from './v04.mjs';
import {createSupabaseStore} from "./supabase-store.mjs";
import {createPrivacy, privacyPortal, portalScript, adminPortal, adminScript} from "./privacy.mjs";
import http from "node:http";
import { createAds } from "./ads.mjs";
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import Stripe from "stripe";
import { createStore, fail } from "./store.mjs";
import { createBilling } from "./billing.mjs";
import { recognize } from "./recognition.mjs";

export function createApplication({
  store,
  stripe,
  recognizeCar = recognize,
  publicUrl = process.env.PUBLIC_URL || "http://localhost:4242",
}) {
  const remote = store.kind === 'supabase';
  if (remote && process.env.ENABLE_PAYMENTS === 'true') throw Error('Les paiements restent désactivés sur la base Supabase de test.');
  const billing = remote ? {syncPremium:async()=>{},catalog:async()=>[]} : createBilling(stripe, store, publicUrl.replace(/\/$/, ""));
  const ads = createAds(store);
  const privacy = createPrivacy(store);
  const locks = new Set();
  const limits = new Map();
  const allowedOrigins = (
    process.env.ALLOWED_ORIGINS || "http://localhost:8081"
  ).split(",");
  function rateLimit(key, max, duration) {
    const now = Date.now();
    if (limits.size > 10000)
      for (const [k, v] of limits) if (v.expires <= now) limits.delete(k);
    const state = limits.get(key) || { count: 0, expires: now + duration };
    if (state.expires <= now) {
      state.count = 0;
      state.expires = now + duration;
    }
    if (++state.count > max)
      throw fail(429, "Trop de demandes. Réessaie plus tard.");
    limits.set(key, state);
  }
  async function locked(key, fn) {
    if (locks.has(key)) throw fail(409, "Une opération est déjà en cours.");
    locks.add(key);
    try {
      return await fn();
    } finally {
      locks.delete(key);
    }
  }
  return http.createServer(async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    const send = (status, data) => {
      res.writeHead(status, {
        "Content-Type": "application/json; charset=utf-8",
      });
      res.end(JSON.stringify(data));
    };
    try {
      const origin = req.headers.origin;
      if (origin && origin !== publicUrl.replace(/\/$/, "") && !allowedOrigins.includes(origin))
        throw fail(403, "Origine non autorisée");
      if (origin) {
        res.setHeader("Access-Control-Allow-Origin", origin);
        res.setHeader("Vary", "Origin");
      }
      if (req.method === "OPTIONS") {
        res.setHeader(
          "Access-Control-Allow-Headers",
          "Authorization, Content-Type",
        );
        res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
        res.writeHead(204);
        return res.end();
      }
      const path = new URL(req.url, "http://localhost").pathname;
      if (["/play","/checkout","/portal","/ads/ticket"].includes(path)) throw fail(503,"Transactions suspendues.");
      if (req.method === "GET" && ['/support','/delete-account','/account-tools.js','/support-admin','/support-admin.js'].includes(path)) {
        res.writeHead(200, {'Content-Type':path.endsWith('.js')?'application/javascript; charset=utf-8':'text/html; charset=utf-8', 'Referrer-Policy':'no-referrer', 'Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'"});
        return res.end(path === '/support-admin.js' ? adminScript : path === '/support-admin' ? adminPortal : path.endsWith('.js') ? portalScript : privacyPortal);
      }
      if (req.method === "GET" && path.startsWith("/payment/")) {
        const label =
          path === "/payment/cancel"
            ? "Paiement annulé"
            : path === "/payment/success"
              ? "Merci ! Ton paiement est en cours de confirmation."
              : "Gestion du compte terminée";
        res.writeHead(200, {
          "Content-Type": "text/html; charset=utf-8",
          "Content-Security-Policy":
            "default-src 'none'; style-src 'unsafe-inline'",
        });
        return res.end(
          `<!doctype html><html lang="fr"><meta name="viewport" content="width=device-width,initial-scale=1"><title>CarDrive</title><body style="background:#08080f;color:#eee;font:18px system-ui;padding:40px"><h1 style="color:#fbbf24">CarDrive TCG</h1><h2>${label}</h2><p>Reviens dans CarDrive, puis ouvre la boutique et appuie sur « Actualiser mes achats ».</p></body></html>`,
        );
      }
      if (["/checkout", "/portal", "/webhooks/stripe"].includes(path) && (remote || process.env.ENABLE_PAYMENTS !== "true"))
        throw fail(503, "Achats désactivés pendant la bêta connectée.");
      if (req.method === "GET" && path === "/ads/ssv") return send(200, await ads.callback(req.url));
      let raw = Buffer.alloc(0);
      if (req.method === "POST") {
        const chunks = [];
        let size = 0;
        for await (const chunk of req) {
          size += chunk.length;
          if (size > 4_200_000) throw fail(413, "Photo trop volumineuse");
          chunks.push(chunk);
        }
        raw = Buffer.concat(chunks);
      }
      if (req.method === "POST" && path === "/webhooks/stripe")
        return send(
          200,
          await billing.webhook(raw, req.headers["stripe-signature"]),
        );
      rateLimit(`ip:${req.socket.remoteAddress}`, 300, 60000);
      let body = {};
      if (raw.length) {
        try {
          body = JSON.parse(raw.toString());
        } catch {
          throw fail(400, "JSON invalide");
        }
      }
      if (req.method === "GET" && path === "/health") {
        if (store.health) await store.health();
        return send(200, {ok:true,service:'cardrive-native',version:2,database:remote?'supabase':'sqlite'});
      }
      if (req.method === "GET" && path === "/catalog")
        return send(200, { products: stripe ? await billing.catalog() : [] });
      if (
        req.method === "POST" &&
        ["/auth/register", "/auth/login"].includes(path)
      ) {
        rateLimit(`auth:${req.socket.remoteAddress}`, 15, 15 * 60000);
        const email = String(body.email || "")
          .trim()
          .toLowerCase();
        if (
          email.length > 254 ||
          !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
          typeof body.password !== "string" ||
          body.password.length < 12 ||
          body.password.length > 128
        )
          throw fail(
            400,
            "Adresse e-mail ou mot de passe invalide (12 à 128 caractères).",
          );
        const id = path.endsWith("register")
          ? await store.register(email, body.password)
          : await store.login(email, body.password);
        return send(200, { token: await store.session(id) });
      }
      if (req.method === 'POST' && path === '/support/tickets') {
        rateLimit(`support:${req.socket.remoteAddress}`,5,3600000);
        if (!process.env.SUPPORT_ADMIN_ACCOUNT_ID) throw fail(503,'Le support est en cours de configuration. Réessayez plus tard.');
        return send(201,await privacy.createTicket(body));
      }
      if (req.method === 'POST' && path === '/support/read') return send(200,await privacy.readTicket(body));
      if(path==='/auth/recover'&&req.method==='POST'){
        rateLimit('recovery:'+req.socket.remoteAddress,20,900000);
        return send(200,await recover(store,body,rateLimit));
      }
      const token = req.headers.authorization?.replace(/^Bearer /, "") || "";
      const id = await store.authenticate(token);
      if(path==='/play' && req.method==='POST'){rateLimit('play:'+id,25,60000);return send(200,await play(store,id,body));}
      if(path==='/club' && req.method==='POST' && store.rpc){
        rateLimit('club:'+id,40,60000);
        const {action,cards,badge,target}=body||{};
        const payload={id};
        if(action==='share' && Array.isArray(cards) && cards.length<=92 && cards.every(n=>Number.isInteger(n)&&n>=0&&n<92)) payload.cards=[...new Set(cards)];
        else if(action==='badge' && ['🏁','🏎️','⚡','🔥','🏆'].includes(badge)) payload.badge=badge;
        else if(action==='compare' && typeof target==='string' && target.length===36) payload.target=target;
        else if(!['state','hide'].includes(action)) throw fail(400,'Option de club invalide.');
        return send(200,await store.rpc(action,payload,'cardrive_club'));
      }
      if(path==='/duel'&&req.method==='POST'&&store.rpc){
        rateLimit('duel:'+id,40,60000);
        if(!['state','invite','accept','cancel'].includes(body.action)||typeof body.target!=='string'||body.target.length>40)throw fail(400,'Défi invalide.');
        return send(200,await store.rpc(body.action,{id,target:body.target},'cardrive_duel'));
      }
      if(path==='/backup'&&req.method==='POST'){
        rateLimit('backup:'+id,20,60000);
        return send(200,await backup(store,id,body));
      }
      if (path === '/community' && ['GET','POST'].includes(req.method)) {
        if (!store.community) throw fail(503,'Communauté indisponible.');
        rateLimit(`community:${id}`,60,60000);
        const action = req.method === 'GET' ? 'state' : body.action;
        if (!['state','join','leave','request','accept','decline','remove','block','unblock','report'].includes(action)) throw fail(400,'Action invalide.');
        if (action === 'join' && (body.consent !== true || typeof body.name !== 'string' || !/^[\p{L}\p{N} _-]{3,24}$/u.test(body.name.trim()))) throw fail(400,'Choisis un pseudo de 3 à 24 lettres, chiffres, espaces ou tirets et accepte les règles.');
        return send(200,await store.community(id,action,{name:typeof body.name==='string'?body.name.trim():'',target:typeof body.target==='string'?body.target.slice(0,64):'',consent:body.consent===true}));
      }
      if (req.method === 'POST' && path === '/support/admin') return send(200,await privacy.admin(id,body));
      if (req.method === 'POST' && path === '/account/delete') {
        rateLimit(`delete:${id}`,5,900000);
        return send(200,await locked(`scan:${id}`,()=>privacy.removeAccount(id,body.password,body.confirmation)));
      }
      if (req.method === "POST" && path === "/ads/ticket") {
        rateLimit(`ads:${id}`, 10, 60000);
        return send(200, await ads.ticket(id));
      }
      if (req.method === "POST" && path === "/auth/logout") {
        await store.logout(token);
        return send(200, { ok: true });
      }
      if (req.method === "GET" && path === "/me") {
        await billing.syncPremium(id);
        return send(200, { ...(await store.entitlements(id)), accountId: id });
      }
      if (req.method === "POST" && path === "/checkout")
        return send(
          200,
          await locked(`checkout:${id}`, () =>
            billing.checkout(id, body.productId),
          ),
        );
      if (req.method === "POST" && path === "/portal")
        return send(200, await billing.portal(id));
      if (req.method === "POST" && path === "/recognize") {
        if(process.env.REQUIRE_MASKED_REVIEW==="true" && body?.review!=="masked-v09")
          throw fail(426,"Mets à jour CarDrive pour vérifier les photos avant envoi.");
        rateLimit(`scan:${id}`, 20, 60000);
        const result = await locked(`scan:${id}`, async () => {
          await billing.syncPremium(id);
          const current = await store.entitlements(id);
          if (!current.isPremium && current.remaining <= 0)
            throw fail(402, "Plus de scans disponibles. Ouvre la boutique.");
          const car = await recognizeCar(body);
          await store.consume(id);
          return { car, entitlements: await store.entitlements(id) };
        });
        return send(200, result);
      }
      throw fail(404, "Route inconnue");
    } catch (error) {
      if (req.url?.split('?')[0] === '/ads/ssv') {
        const reason = error.status ? error.message : 'Erreur interne';
        console.warn('[AdMob SSV v2]', error.status || 500, reason);
      }
      if (!error.status)
        console.error("Request failed:", error.type || error.name);
      if (!res.headersSent)
        send(error.status || 500, {
          error: error.status
            ? error.message
            : "Service indisponible. Réessaie plus tard.",
        });
      else res.end();
    }
  });
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(resolve(process.argv[1])).href
) {
  const driver = process.env.DATABASE_DRIVER || 'sqlite';
  if (!['sqlite','supabase'].includes(driver)) throw Error('DATABASE_DRIVER invalide.');
  let store;
  if (driver === 'supabase') {
    store = createSupabaseStore();
    await store.health(); // Fail closed; never fall back to ephemeral SQLite.
  } else {
    const dbPath = resolve(process.env.DATABASE_PATH || './data/cardrive.sqlite');
    mkdirSync(dirname(dbPath), {recursive:true});
    store = createStore(dbPath);
  }
  const stripe = process.env.STRIPE_SECRET_KEY
    ? new Stripe(process.env.STRIPE_SECRET_KEY, {
        maxNetworkRetries: 2,
        timeout: 20000,
      })
    : null;
  const server = createApplication({ store, stripe });
  server.requestTimeout = 100000;
  server.listen(Number(process.env.PORT || 4242), "0.0.0.0", () =>
    console.log("CarDrive API ready"),
  );
  const stop = () =>
    server.close(() => {
      store.db?.close();
      process.exit(0);
    });
  process.on("SIGTERM", stop);
  process.on("SIGINT", stop);
}
