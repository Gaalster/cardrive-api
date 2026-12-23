import { randomBytes, scrypt } from "node:crypto";
import { promisify } from "node:util";
import { fail, tokenHash } from "./store.mjs";
function check(ok) {
  if (!ok) throw fail(400, "Données invalides.");
}
export async function recover(store, body, limit) {
  const { RESET_FROM, RESEND_API_KEY } = process.env;
  if (!store.rpc || !RESET_FROM || !RESEND_API_KEY)
    throw fail(503, "Récupération indisponible. Contacte le support.");
  if (body.code !== undefined) {
    check(
      typeof body.code === "string" &&
        /^[a-f0-9]{32}$/.test(body.code) &&
        typeof body.password === "string" &&
        body.password.length >= 12 &&
        body.password.length <= 128,
    );
    const salt = randomBytes(16).toString("hex");
    const hash = await promisify(scrypt)(body.password, salt, 64);
    await store.rpc(
      "reset",
      {
        digest: tokenHash(body.code),
        password: salt + ":" + hash.toString("hex"),
      },
      "cardrive_v04",
    );
    return { ok: true };
  }
  const email = String(body.email || "")
    .trim()
    .toLowerCase();
  check(
    email.length <= 254 && /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(email),
  );
  limit("reset:" + tokenHash(email), 3, 3600000);
  const code = randomBytes(16).toString("hex");
  const issued = await store.rpc(
    "issue",
    { email, digest: tokenHash(code) },
    "cardrive_v04",
  );
  if (issued)
    void fetch("https://api.resend.com/emails", {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(12000),
      headers: {
        Authorization: "Bearer " + RESEND_API_KEY,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: RESET_FROM,
        to: [email],
        subject: "CarDrive TCG · récupération",
        text:
          "Code à coller dans CarDrive sous 15 minutes :\n" +
          code +
          "\nNe le partage pas. Ignore cet e-mail si tu n’as rien demandé.",
      }),
    })
      .then((r) => {
        if (!r.ok) console.error("Reset delivery failed", r.status);
      })
      .catch(() => console.error("Reset delivery unavailable"));
  return { ok: true };
}
export function backup(store, id, body) {
  if (!store.rpc) throw fail(503, "Sauvegarde non disponible");
  check(body.owner === id && ["save", "read", "erase"].includes(body.action));
  const payload = { id, revision: body.revision ?? null };
  if (body.action === "save") {
    const d = body.doc;
    check(
      d?.schema === 1 &&
        typeof d.name === "string" &&
        typeof d.avatar === "string" &&
        Array.isArray(d.garage) &&
        Array.isArray(d.completions),
    );
    check(
      d.garage.every(
        (c) =>
          typeof c?.id === "string" &&
          typeof c.make === "string" &&
          typeof c.model === "string" &&
          ["COMMON", "UNCOMMON", "RARE", "EPIC", "LEGENDARY"].includes(
            c.rarity?.id,
          ),
      ),
    );
    check(d.completions.every((c) => c && typeof c.bonusScore === "number"));
    const raw = JSON.stringify(d);
    check(
      Buffer.byteLength(raw) < 900000 &&
        !/"(imageUri|password|token|base64)"\s*:/.test(raw),
    );
    payload.doc = d;
  }
  return store.rpc(body.action, payload, "cardrive_v04");
}
