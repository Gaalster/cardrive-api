export const catalog = {
  Peugeot: ["106", "205", "206", "207", "208", "308", "3008", "508"],
  Renault: [
    "Clio",
    "Mégane",
    "Twingo",
    "Captur",
    "Scénic",
    "Espace",
    "Zoé",
    "Kangoo",
  ],
  Citroën: ["C1", "C2", "C3", "C4", "C5", "Berlingo"],
  MINI: [
    "Cooper",
    "Cooper S",
    "John Cooper Works",
    "Countryman",
    "Clubman",
    "Paceman",
  ],
  BMW: ["Série 1", "Série 3", "M2", "M3", "M4", "Z4", "X1", "X3"],
  Audi: ["A1", "A3", "A4", "TT", "R8", "Q3", "RS3", "RS6"],
  Porsche: [
    "911",
    "Boxster",
    "Cayman",
    "Cayenne",
    "Macan",
    "Taycan",
    "Panamera",
    "718",
  ],
  Volkswagen: ["Golf", "Polo", "Passat", "Tiguan", "Touran", "Scirocco"],
  Toyota: ["Yaris", "Corolla", "Supra", "GT86", "GR86", "RAV4"],
  Mazda: ["MX-5", "RX-7", "RX-8", "CX-5", "2", "3"],
  Ford: ["Mustang", "Fiesta", "Focus", "Puma", "Kuga", "GT"],
  Tesla: ["Model 3", "Model Y", "Model S", "Model X"],
  Ferrari: ["F40", "F50", "Roma", "California", "458 Italia", "488 GTB"],
  Lamborghini: [
    "Gallardo",
    "Huracán",
    "Aventador",
    "Urus",
    "Diablo",
    "Revuelto",
  ],
};
export const norm = (x) =>
  String(x ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
const model = (x) => (norm(x) === "jcw" ? "johncooperworks" : norm(x));
export const key = (c) => norm(c.make) + ":" + model(c.model);
export function stats(cards) {
  const keys = new Set(cards.map(key));
  return Object.entries(catalog)
    .map(([make, models]) => {
      const found = models.filter((m) => keys.has(key({ make, model: m })));
      return {
        make,
        models,
        found,
        pct: Math.round((100 * found.length) / models.length),
      };
    })
    .sort((a, b) => b.pct - a.pct);
}
export function event(cards, now = new Date()) {
  const month = now.getUTCMonth();
  const makes = Object.keys(catalog).slice(month, month + 3);
  const found = new Set(
    cards
      .filter(
        (c) =>
          Number.isFinite(c.scannedAt) &&
          new Date(c.scannedAt).getUTCFullYear() === now.getUTCFullYear() &&
          new Date(c.scannedAt).getUTCMonth() === month,
      )
      .map((c) => norm(c.make)),
  );
  return { makes, count: makes.filter((m) => found.has(norm(m))).length };
}
export function add(cards, car) {
  const dup = cards.find((c) => key(c) === key(car));
  return dup
    ? cards.map((c) =>
        c === dup
          ? {
              ...c,
              count: (c.count || 1) + 1,
              scannedAt: car.scannedAt,
              imageUri: c.imageUri || car.imageUri,
            }
          : c,
      )
    : [car, ...cards];
}
