// Food database lookups.
// - USDA FoodData Central: everyday, unbranded foods ("banana", "chicken breast"). Needs a free key
//   in VITE_USDA_API_KEY (api.data.gov/signup); falls back to the heavily rate-limited DEMO_KEY.
// - Open Food Facts: packaged products, searchable by name and by barcode. No key needed.
//
// Every lookup returns foods in the app's shape, with values per serving:
//   { id, name, brand, servingG, servingLabel, unit ("g" | "ml"), kcal, p, c, f, fiber, sugar, satFat, sodium, source }
// fiber, sugar, satFat (g) and sodium (mg) are null when the database doesn't list them.

const USDA_KEY = import.meta.env.VITE_USDA_API_KEY || "DEMO_KEY";
const USDA_URL = "https://api.nal.usda.gov/fdc/v1/foods/search";
const OFF_SEARCH_URL = "https://search.openfoodfacts.org/search";
const OFF_PRODUCT_URL = "https://world.openfoodfacts.org/api/v2/product/";
const OFF_FIELDS = "code,product_name,brands,nutriments,serving_size,serving_quantity,quantity,product_quantity_unit";

const r1 = (n) => Math.round(n * 10) / 10;
const num = (v) => (v === null || v === undefined || v === "" || isNaN(+v) ? null : +v);

// Scale per-100 values to one serving and round for display
function perServing(per100, servingG) {
  const k = servingG / 100;
  const scale = (v, round = r1) => (v === null ? null : round(v * k));
  return {
    kcal: Math.round((per100.kcal || 0) * k),
    p: scale(per100.p) ?? 0,
    c: scale(per100.c) ?? 0,
    f: scale(per100.f) ?? 0,
    fiber: scale(per100.fiber),
    sugar: scale(per100.sugar ?? null),
    satFat: scale(per100.satFat ?? null),
    sodium: scale(per100.sodium, Math.round),
  };
}

// ---------- USDA ----------

const USDA_NUTRIENTS = {
  kcal: [1008, 2047, 2048],   // Energy (kcal); Foundation foods often only have the Atwater values
  p: [1003], c: [1005], f: [1004], fiber: [1079], sodium: [1093], sugar: [2000, 1063], satFat: [1258],
};

function fromUsda(item) {
  const byId = {};
  for (const n of item.foodNutrients || []) {
    if (n.unitName && n.unitName.toUpperCase() === "KJ") continue;
    byId[n.nutrientId] = n.value;
  }
  const pick = (ids) => {
    for (const id of ids) if (num(byId[id]) !== null) return +byId[id];
    return null;
  };
  const per100 = Object.fromEntries(Object.entries(USDA_NUTRIENTS).map(([k, ids]) => [k, pick(ids)]));
  if (per100.kcal === null) return null;
  return {
    id: `usda:${item.fdcId}`,
    name: tidyUsdaName(item.description),
    brand: "Generic",
    servingG: 100,
    servingLabel: "100g",
    unit: "g",
    ...perServing(per100, 100),
    source: "usda",
  };
}

// "CHICKEN, BREAST, RAW" → "Chicken, breast, raw"
function tidyUsdaName(s = "") {
  return s === s.toUpperCase() ? s.charAt(0) + s.slice(1).toLowerCase() : s;
}

async function searchUsda(query, signal) {
  const params = new URLSearchParams({
    api_key: USDA_KEY, query, pageSize: "25",
    dataType: "Foundation,SR Legacy",
  });
  const res = await fetch(`${USDA_URL}?${params}`, { signal });
  if (res.status === 429) throw new Error("rate-limited");
  if (!res.ok) throw new Error(`USDA ${res.status}`);
  const json = await res.json();
  return rankByName((json.foods || []).map(fromUsda).filter(Boolean), query).slice(0, 12);
}

// ---------- Open Food Facts ----------

function fromOff(prod) {
  if (!prod || !prod.product_name) return null;
  const n = prod.nutriments || {};
  let kcal = num(n["energy-kcal_100g"]);
  if (kcal === null) {
    const kj = num(n["energy-kj_100g"]) ?? num(n["energy_100g"]);
    if (kj !== null) kcal = kj / 4.184;
  }
  if (kcal === null) return null;

  const qty = String(prod.quantity || "");
  const unit = prod.product_quantity_unit === "ml" || /\d\s*(ml|cl|l)\b/i.test(qty) ? "ml" : "g";
  const sq = num(prod.serving_quantity);
  const hasServing = sq !== null && sq > 0 && sq <= 2000;
  const servingG = hasServing ? Math.round(sq) : 100;
  const servingLabel = hasServing && prod.serving_size ? prod.serving_size : `${servingG}${unit}`;

  const sodiumG = num(n["sodium_100g"]);
  const per100 = {
    kcal,
    p: num(n["proteins_100g"]),
    c: num(n["carbohydrates_100g"]),
    f: num(n["fat_100g"]),
    fiber: num(n["fiber_100g"]),
    sugar: num(n["sugars_100g"]),
    satFat: num(n["saturated-fat_100g"]),
    sodium: sodiumG === null ? null : sodiumG * 1000,
  };
  const brands = Array.isArray(prod.brands) ? prod.brands : String(prod.brands || "").split(",");
  const brand = brands.map(tidyBrand).filter(Boolean)[0] || "Packaged";
  return {
    id: `off:${prod.code}`,
    name: prod.product_name.trim(),
    brand,
    servingG,
    servingLabel,
    unit,
    ...perServing(per100, servingG),
    barcode: prod.code,
    source: "off",
  };
}

// The search index returns brand tags ("xx:butcher-s-speciality"); product lookups return real names
function tidyBrand(b) {
  let s = String(b || "").replace(/^[a-z]{2}:/, "").trim();
  if (!s) return "";
  if (/^[a-z0-9-]+$/.test(s)) {
    s = s.replace(/-s-/g, "'s ").replace(/-s$/, "'s").replace(/-/g, " ")
      .replace(/(^|\s)\w/g, ch => ch.toUpperCase());
  }
  return s;
}

// Put the closest name matches first: names starting with the query, then containing every word, then shorter
function rankByName(foods, query) {
  const q = query.toLowerCase();
  const words = q.split(/\s+/).filter(Boolean);
  const score = (f) => {
    const name = f.name.toLowerCase();
    return [
      name.startsWith(q) ? 0 : name.startsWith(words[0]) ? 1 : 2,
      words.every(w => name.includes(w)) ? 0 : 1,
      name.length,
    ];
  };
  return foods
    .map((f, i) => ({ f, s: score(f), i }))
    .sort((a, b) => a.s[0] - b.s[0] || a.s[1] - b.s[1] || a.s[2] - b.s[2] || a.i - b.i)
    .map(x => x.f);
}

async function searchOff(query, signal) {
  const params = new URLSearchParams({ q: query, page_size: "20", fields: OFF_FIELDS, langs: "en" });
  const res = await fetch(`${OFF_SEARCH_URL}?${params}`, { signal });
  if (!res.ok) throw new Error(`Open Food Facts ${res.status}`);
  const json = await res.json();
  const seen = new Set();
  return (json.hits || []).map(fromOff).filter(f => {
    if (!f) return false;
    const key = `${f.name.toLowerCase()}|${f.brand.toLowerCase()}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

// ---------- Public ----------

// Search both databases at once. Each half fails on its own, so one being down still shows the other.
// Returns { everyday: [...], packaged: [...], errors: { usda?, off? } }
async function searchFoods(query, { signal } = {}) {
  const q = query.trim();
  if (q.length < 2) return { everyday: [], packaged: [], errors: {} };
  const [usda, off] = await Promise.allSettled([searchUsda(q, signal), searchOff(q, signal)]);
  if (signal && signal.aborted) throw new DOMException("Aborted", "AbortError");
  const errors = {};
  if (usda.status === "rejected") errors.usda = usda.reason?.message || "failed";
  if (off.status === "rejected") errors.off = off.reason?.message || "failed";
  return {
    everyday: usda.status === "fulfilled" ? usda.value : [],
    packaged: off.status === "fulfilled" ? off.value : [],
    errors,
  };
}

// Look up a packaged product by barcode. Resolves to a food, or null when the product isn't known
// (or has no nutrition info). Rejects when the database can't be reached.
async function lookupBarcode(code, { signal } = {}) {
  const clean = String(code).replace(/\D/g, "");
  if (!clean) return null;
  const res = await fetch(`${OFF_PRODUCT_URL}${clean}.json?fields=${OFF_FIELDS}`, { signal });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Open Food Facts ${res.status}`);
  const json = await res.json();
  if (json.status === 0 || !json.product) return null;
  return fromOff({ code: clean, ...json.product });
}

const usingDemoKey = USDA_KEY === "DEMO_KEY";

export { searchFoods, lookupBarcode, usingDemoKey };
