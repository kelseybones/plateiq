import React from "react";
import { fs } from "./type.js";
import { Icon } from "./icons.jsx";
import { Chip } from "./primitives.jsx";
import { haptic, confirmAction } from "./native.js";
import { searchFoods, lookupBarcode } from "./foods.js";
// Food logging — search (USDA + Open Food Facts), recents, detail/edit, scan, custom, quick-add

// New entries get the current time; app.jsx swaps in the slot's typical time when logging to a past day
const TIME_FOR_SLOT = { breakfast: "08:00", lunch: "13:00", dinner: "19:00", snack: "16:00" };
const nowTime = () => { const d = new Date(); return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; };

// The user's most-logged foods, most frequent first (ties: most recent first)
function recentFoods(mealsByDay = {}, limit = 8) {
  const counts = new Map();
  const days = Object.keys(mealsByDay).sort().reverse();
  days.forEach((day, di) => {
    for (const m of mealsByDay[day] || []) {
      const food = m._food;
      if (!food || !food.name) continue;
      const key = food.id || `${food.name}|${food.brand}`.toLowerCase();
      const hit = counts.get(key);
      if (hit) hit.count++;
      else counts.set(key, { food, count: 1, order: di });
    }
  });
  return [...counts.values()]
    .sort((a, b) => b.count - a.count || a.order - b.order)
    .slice(0, limit)
    .map(x => x.food);
}

// Debounced search against both food databases
function useFoodSearch(q) {
  const [state, setState] = React.useState({ status: "idle", everyday: [], packaged: [], errors: {} });
  React.useEffect(() => {
    const query = q.trim();
    if (query.length < 2) { setState({ status: "idle", everyday: [], packaged: [], errors: {} }); return; }
    setState(s => ({ ...s, status: "loading" }));
    const ctrl = new AbortController();
    const t = setTimeout(() => {
      searchFoods(query, { signal: ctrl.signal })
        .then(r => setState({ status: "done", ...r }))
        .catch(e => { if (e.name !== "AbortError") setState({ status: "done", everyday: [], packaged: [], errors: { usda: e.message, off: e.message } }); });
    }, 400);
    return () => { clearTimeout(t); ctrl.abort(); };
  }, [q]);
  return state;
}

const FoodLog = ({ onClose, onAdd, onUpdate, onDelete, mealSlot, setMealSlot, editing, custom: showCustom, quick: showQuick, mealsByDay }) => {
  const [q, setQ] = React.useState("");
  const [selected, setSelected] = React.useState(editing ? { entry: editing, food: editing._food } : null);
  const [scanning, setScanning] = React.useState(false);
  const [customMode, setCustomMode] = React.useState(showCustom || false);
  const [quickMode, setQuickMode] = React.useState(showQuick || false);

  const search = useFoodSearch(q);
  const recent = React.useMemo(() => recentFoods(mealsByDay), [mealsByDay]);
  const slots = ["breakfast", "lunch", "dinner", "snack"];
  const pick = (f) => setSelected({ food: f });

  if (selected) {
    return <FoodDetail
      food={selected.food} entry={selected.entry} mealSlot={mealSlot}
      onBack={() => setSelected(null)}
      onDelete={selected.entry && onDelete ? () => { onDelete(selected.entry); setSelected(null); } : null}
      onLog={(entry) => {
        if (selected.entry && onUpdate) onUpdate(entry);
        else onAdd(entry);
        setSelected(null);
      }}/>;
  }
  if (scanning) return <Scanner onClose={() => setScanning(false)}
    onPick={(f) => { setScanning(false); setSelected({ food: f }); }}
    onCustom={() => { setScanning(false); setCustomMode(true); }}/>;
  if (customMode) return <CustomFood onBack={() => setCustomMode(false)} onSave={(entry) => { onAdd(entry); setCustomMode(false); }} mealSlot={mealSlot}/>;
  if (quickMode) return <QuickAdd onBack={() => setQuickMode(false)} onSave={(entry) => { onAdd(entry); setQuickMode(false); }} mealSlot={mealSlot}/>;

  return (
    <div className="phone-body" style={{ padding: "0 0 110px" }}>
      <div style={{ padding: "10px 20px 14px", display: "flex", alignItems: "center", gap: 12 }}>
        <button onClick={onClose} style={{ width: 36, height: 36, display: "flex", alignItems: "center", justifyContent: "center", borderRadius: 10, color: "var(--text-2)" }}>
          <Icon name="back" size={20}/>
        </button>
        <div style={{ fontSize: fs(18), fontWeight: 600, letterSpacing: "-0.01em", flex: 1 }}>Log food</div>
      </div>

      <div style={{ padding: "0 20px 16px", display: "flex", gap: 8, overflowX: "auto" }}>
        {slots.map(s => (
          <Chip key={s} active={mealSlot === s} onClick={() => setMealSlot(s)}>{s}</Chip>
        ))}
      </div>

      <div style={{ padding: "0 20px 14px", display: "flex", gap: 10 }}>
        <div style={{
          flex: 1, minWidth: 0, minHeight: 52, background: "var(--card)", border: "1px solid var(--border)",
          borderRadius: 14, display: "flex", alignItems: "center", padding: "0 14px", gap: 10,
        }}>
          <Icon name="search" size={18} />
          <input value={q} onChange={(e) => setQ(e.target.value)} type="search" enterKeyHint="search" autoCorrect="off" aria-label="Search foods"
            placeholder="Search foods, brands..."
            style={{ flex: 1, background: "transparent", border: "none", outline: "none", color: "var(--text)", fontSize: fs(16), fontFamily: "var(--f-display)", minWidth: 0 }}/>
          {q && <button type="button" aria-label="Clear search" onClick={() => setQ("")} style={{ color: "var(--text-3)" }}><Icon name="close" size={16}/></button>}
        </div>
        <button aria-label="Scan barcode" onClick={() => setScanning(true)} style={{
          width: 52, height: 52, flex: "none", borderRadius: 14, background: "var(--card)", border: "1px solid var(--border)",
          display: "flex", alignItems: "center", justifyContent: "center", color: "var(--text)",
        }}>
          <Icon name="barcode" size={20}/>
        </button>
      </div>

      <div className="adapt-stack" style={{ padding: "0 20px 18px", display: "flex", gap: 10 }}>
        <QuickAction icon="plus" label="Custom" sub="Add a one-off" onClick={() => setCustomMode(true)}/>
        <QuickAction icon="bolt" label="Quick add" sub="Just kcal" onClick={() => setQuickMode(true)}/>
      </div>

      {q.trim().length < 2 && (
        <>
          <SectionTitle title="Recents & frequent" right={<span className="mono" style={{ fontSize: fs(12), color: "var(--text-3)" }}>{recent.length}</span>}/>
          <div className="col gap-6" style={{ padding: "0 20px 18px" }}>
            {recent.length === 0 ? (
              <EmptyNote>Foods you log will show up here. Search above to find your first one.</EmptyNote>
            ) : recent.map((f, i) => <FoodRow key={f.id || i} food={f} onClick={() => pick(f)}/>)}
          </div>
        </>
      )}

      {q.trim().length >= 2 && <SearchResults q={q.trim()} search={search} onPick={pick}/>}
    </div>
  );
};

const EmptyNote = ({ children }) => (
  <div className="card" style={{ padding: 24, textAlign: "center", color: "var(--text-3)", fontSize: fs(13), lineHeight: 1.5 }}>{children}</div>
);

const SearchResults = ({ q, search, onPick }) => {
  const { status, everyday, packaged, errors } = search;
  const count = (n) => <span className="mono" style={{ fontSize: fs(12), color: "var(--text-3)" }}>{n}</span>;
  if (status === "loading" || status === "idle") {
    return (
      <div role="status" className="mono" style={{ padding: "24px 24px", textAlign: "center", fontSize: fs(12), color: "var(--text-3)", letterSpacing: "0.08em" }}>
        SEARCHING…
      </div>
    );
  }
  if (errors.usda && errors.off) {
    return <div style={{ padding: "0 20px" }}><EmptyNote>Couldn't reach the food databases. Check your internet connection and try again.</EmptyNote></div>;
  }
  if (!everyday.length && !packaged.length) {
    return <div style={{ padding: "0 20px" }}><EmptyNote>No matches for "{q}". Try another word, scan a barcode, or add it as a Custom food.</EmptyNote></div>;
  }
  return (
    <>
      {(everyday.length > 0 || errors.usda) && (
        <>
          <SectionTitle title="Everyday foods" right={count(everyday.length)}/>
          <div className="col gap-6" style={{ padding: "0 20px 18px" }}>
            {errors.usda ? (
              <EmptyNote>{errors.usda === "rate-limited"
                ? "Everyday foods are busy right now. Try again in a little while."
                : "Couldn't load everyday foods."}</EmptyNote>
            ) : everyday.map(f => <FoodRow key={f.id} food={f} onClick={() => onPick(f)}/>)}
          </div>
        </>
      )}
      {packaged.length > 0 && (
        <>
          <SectionTitle title="Packaged products" right={count(packaged.length)}/>
          <div className="col gap-6" style={{ padding: "0 20px 18px" }}>
            {packaged.map(f => <FoodRow key={f.id} food={f} onClick={() => onPick(f)}/>)}
          </div>
        </>
      )}
      <div style={{ padding: "0 24px 8px", fontSize: fs(12), color: "var(--text-3)", textAlign: "center" }}>
        Data from USDA FoodData Central and Open Food Facts
      </div>
    </>
  );
};

const QuickAction = ({ icon, label, sub, onClick }) => (
  <button onClick={onClick} style={{
    flex: 1, padding: "12px 12px",
    background: "var(--card)", border: "1px solid var(--border)", borderRadius: 14,
    textAlign: "left", display: "flex", flexDirection: "column", gap: 6,
  }}>
    <Icon name={icon} size={18}/>
    <div>
      <div style={{ fontSize: fs(13), fontWeight: 600 }}>{label}</div>
      <div className="mono" style={{ fontSize: fs(12), color: "var(--text-3)", marginTop: 2 }}>{sub}</div>
    </div>
  </button>
);

const SectionTitle = ({ title, right }) => (
  <div className="row between" style={{ padding: "4px 24px 10px" }}>
    <span className="section-title">{title}</span>
    {right}
  </div>
);

const FoodRow = ({ food, onClick }) => (
  <button onClick={onClick} style={{
    width: "100%", padding: "12px 16px",
    background: "var(--card)", border: "1px solid var(--border)", borderRadius: 14,
    display: "flex", alignItems: "center", gap: 12, textAlign: "left",
  }}>
    <div style={{ width: 38, height: 38, borderRadius: 10, background: "var(--card-2)", display: "flex", alignItems: "center", justifyContent: "center", color: "var(--text-2)", flex: "none" }}>
      <Icon name="leaf" size={16}/>
    </div>
    <div style={{ flex: 1, minWidth: 0 }}>
      <div className="adapt-clip" style={{ fontSize: fs(14), fontWeight: 500, letterSpacing: "-0.005em", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{food.name}</div>
      {food.brand && !["Generic", "Custom"].includes(food.brand) && (
        <div style={{ fontSize: fs(12), color: "var(--text-2)", marginTop: 2, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{food.brand}</div>
      )}
      <div className="mono adapt-clip" style={{ fontSize: fs(12), color: "var(--text-3)", marginTop: 3, letterSpacing: "0.04em", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
        {String(food.servingLabel || `${food.servingG}${food.unit || "g"}`).toUpperCase()} · P {food.p}g · C {food.c}g · F {food.f}g
      </div>
    </div>
    <div className="col" style={{ alignItems: "flex-end" }}>
      <div className="mono" style={{ fontSize: fs(14), fontWeight: 600 }}>{food.kcal}</div>
      <div className="mono" style={{ fontSize: fs(12), color: "var(--text-3)" }}>kcal</div>
    </div>
  </button>
);

// Detail view — grams-based, prefilled with servingG
const FoodDetail = ({ food, entry, mealSlot, onBack, onLog, onDelete }) => {
  const askDelete = async () => {
    if (await confirmAction({ title: `Delete ${food.name}?`, message: "It will be removed from this day's log.", action: "Delete food" })) onDelete();
  };
  const editing = !!entry;
  const initialGrams = editing ? entry.grams : food.servingG;
  const [grams, setGrams] = React.useState(String(initialGrams));
  // Unit is inferred from the item (scan / database): liquids are ml, everything else g.
  // 1 ml is treated as ~1 g for nutrition.
  const unit = food.unit || (editing && entry.unit) || "g";
  const inputRef = React.useRef(null);
  const g = +grams || 0;
  const ratio = g / food.servingG;
  const round = (n) => +(n * ratio).toFixed(1);
  const kcal = Math.round(food.kcal * ratio);
  const p = round(food.p), c = round(food.c), f = round(food.f);

  const valid = g > 0;
  // Quick-pick amounts (deduped); anything else typed in counts as "Custom"
  // Three quick amounts (half, one and two servings) plus Custom, all on one row
  const presets = [...new Set([food.servingG * 0.5, food.servingG, food.servingG * 2].map(Math.round))].filter(v => v > 0);
  const isCustom = g > 0 && !presets.includes(g);

  return (
    <div className="phone-body" style={{ padding: "0 0 32px" }}>
      <div style={{ padding: "10px 20px 14px", display: "flex", alignItems: "center", gap: 12 }}>
        <button onClick={onBack} style={{ width: 36, height: 36, display: "flex", alignItems: "center", justifyContent: "center", borderRadius: 10, color: "var(--text-2)" }}>
          <Icon name="back" size={20}/>
        </button>
        <div style={{ fontSize: fs(16), fontWeight: 600, flex: 1 }}>{editing ? "Edit entry" : "Add entry"}</div>
        <span className="mono up" style={{ fontSize: fs(12), color: "var(--text-3)", letterSpacing: "0.14em" }}>{mealSlot}</span>
      </div>

      <div style={{ padding: "8px 24px 24px" }}>
        <div className="mono up" style={{ fontSize: fs(12), color: "var(--text-3)", letterSpacing: "0.16em" }}>{String(food.brand || "").toUpperCase()}</div>
        <h2 style={{ fontSize: fs(26), fontWeight: 600, letterSpacing: "-0.02em", margin: "6px 0 14px", lineHeight: 1.1 }}>{food.name}</h2>

        {/* Grams input + total kcal */}
        <div className="card" style={{ padding: "20px 22px" }}>
          <div className="row between" style={{ alignItems: "flex-start" }}>
            <div style={{ flex: 1 }}>
              <div className="row between" style={{ alignItems: "center" }}>
                <label htmlFor="amount-input" className="mono up" style={{ fontSize: fs(12), color: "var(--text-3)", letterSpacing: "0.16em" }}>AMOUNT</label>
                <span className="mono" aria-label={unit === "ml" ? "Measured in millilitres" : "Measured in grams"}
                  style={{ fontSize: fs(12), fontWeight: 600, color: "var(--text)", padding: "3px 9px", borderRadius: 6, background: "var(--card-2)", border: "1px solid var(--border-2)" }}>
                  {unit}
                </span>
              </div>
              <div onClick={() => inputRef.current && inputRef.current.focus()}
                style={{
                  display: "flex", alignItems: "baseline", gap: 6, marginTop: 8,
                  padding: "8px 12px", borderRadius: 12, cursor: "text",
                  background: "var(--card-2)", border: "1px solid var(--border-2)",
                }}>
                <input id="amount-input" ref={inputRef} value={grams} inputMode="decimal" aria-label={`Amount in ${unit}`}
                  onFocus={(e) => e.target.select()}
                  onChange={(e) => {
                    const [i, ...rest] = e.target.value.replace(/[^\d.]/g, "").split(".");
                    setGrams(rest.length ? `${i.slice(0, 4)}.${rest.join("").slice(0, 1)}` : i.slice(0, 4));
                  }}
                  className="mono"
                  style={{
                    fontSize: fs(36), fontWeight: 600, letterSpacing: "-0.04em", lineHeight: 1.1,
                    background: "transparent", border: "none", outline: "none",
                    color: "var(--text)", width: "100%", padding: 0, minWidth: 0,
                    caretColor: "var(--accent)",
                  }}/>
                <span aria-hidden="true" style={{ color: "var(--text-2)", alignSelf: "center", display: "flex" }}><Icon name="edit" size={14}/></span>
              </div>
              <div className="mono" style={{ fontSize: fs(12), color: "var(--text-2)", marginTop: 6, letterSpacing: "0.04em" }}>
                1 SERVING = {food.servingG}{unit} · {food.servingLabel.toUpperCase()}
              </div>
            </div>
          </div>

          {/* Quick grams chips */}
          <div className="row gap-6 adapt-wrap" style={{ marginTop: 14 }}>
            {presets.map((val, i) => {
              return (
                <button key={i} type="button" aria-pressed={g === val} onClick={() => setGrams(String(val))}
                  style={{
                    flex: "1 1 0", minWidth: "fit-content", whiteSpace: "nowrap",
                    padding: "6px 8px", borderRadius: 999,
                    background: g === val ? "var(--text)" : "transparent",
                    color: g === val ? "var(--shell)" : "var(--text-2)",
                    border: `1px solid ${g === val ? "var(--text)" : "var(--border-2)"}`,
                    fontFamily: "var(--f-mono)", fontSize: fs(12), fontWeight: 500,
                  }}>{val}{unit}</button>
              );
            })}
            <button type="button" aria-pressed={isCustom} onClick={() => inputRef.current && inputRef.current.focus()}
              style={{
                flex: "1.3 1 0", minWidth: "fit-content", whiteSpace: "nowrap",
                padding: "6px 8px", borderRadius: 999,
                background: isCustom ? "var(--text)" : "transparent",
                color: isCustom ? "var(--shell)" : "var(--text-2)",
                border: isCustom ? "1px solid var(--text)" : "1px dashed var(--border-2)",
                fontFamily: "var(--f-mono)", fontSize: fs(12), fontWeight: 500,
              }}>{isCustom ? "Custom" : "Custom…"}</button>
          </div>
        </div>

        <div className="row between" style={{ padding: "16px 4px 8px" }}>
          <span className="section-title">Nutrition</span>
          <span className="mono" style={{ fontSize: fs(12), color: "var(--text-3)" }}>per {g}{unit}</span>
        </div>
        <div className="card" style={{ padding: "18px 20px" }}>
          <div className="row between" style={{ padding: "4px 0 12px", alignItems: "baseline" }}>
            <span style={{ fontSize: fs(15), fontWeight: 600 }}>Calories</span>
            <span className="mono" style={{ fontSize: fs(28), fontWeight: 600, letterSpacing: "-0.03em", lineHeight: 1, color: "var(--accent)" }}>
              {kcal}<span style={{ fontSize: fs(12), color: "var(--text-2)", marginLeft: 4, letterSpacing: 0 }}>kcal</span>
            </span>
          </div>
          <Divider/>
          <MacroLine label="Protein" value={p} unit="g" color="var(--m-protein)"/>
          <Divider/>
          <MacroLine label="Carbs"   value={c} unit="g" color="var(--m-carbs)"/>
          <Divider/>
          <MacroLine label="Fat"     value={f} unit="g" color="var(--m-fat)"/>
          {food.fiber != null && <>
            <Divider/>
            <MacroLine label="Fiber"   value={(food.fiber * ratio).toFixed(1)} unit="g" muted/>
          </>}
          {food.sodium != null && <>
            <Divider/>
            <MacroLine label="Sodium"  value={(food.sodium * ratio).toFixed(0)} unit="mg" muted/>
          </>}
        </div>

        <div style={{ marginTop: 22, display: "flex", gap: 10 }}>
        {editing && onDelete && (
          <button type="button" aria-label="Delete entry" onClick={askDelete}
            style={{
              minHeight: 56, minWidth: 56, padding: 0, borderRadius: 16, flex: "none",
              display: "flex", alignItems: "center", justifyContent: "center",
              background: "transparent", color: "var(--danger)", border: "1px solid var(--border-2)",
            }}>
            <Icon name="trash" size={18}/>
          </button>
        )}
        <button className="btn btn-primary btn-block" disabled={!valid} style={{ flex: 1, opacity: valid ? 1 : 0.4 }}
          onClick={() => onLog({
            id: editing ? entry.id : "m" + Date.now(),
            name: food.name,
            slot: mealSlot,
            time: editing ? entry.time : nowTime(),
            grams: g, unit,
            kcal, p, c, f,
            _food: food,
          })}>
          {editing ? "Update" : <>Log to {mealSlot} <Icon name="chevron" size={18} stroke={2}/></>}
        </button>
        </div>
      </div>
    </div>
  );
};

// Custom food — user enters everything, including grams
const CustomFood = ({ onBack, onSave, mealSlot }) => {
  const [name, setName] = React.useState("");
  const [grams, setGrams] = React.useState("100");
  const [kcal, setKcal] = React.useState("");
  const [p, setP] = React.useState("");
  const [c, setC] = React.useState("");
  const [f, setF] = React.useState("");
  const valid = name && +grams > 0 && +kcal >= 0;
  return (
    <div className="phone-body" style={{ padding: "0 0 32px" }}>
      <div style={{ padding: "10px 20px 14px", display: "flex", alignItems: "center", gap: 12 }}>
        <button onClick={onBack} style={{ width: 36, height: 36, display: "flex", alignItems: "center", justifyContent: "center", borderRadius: 10, color: "var(--text-2)" }}>
          <Icon name="back" size={20}/>
        </button>
        <div style={{ fontSize: fs(16), fontWeight: 600, flex: 1 }}>Custom food</div>
        <span className="mono up" style={{ fontSize: fs(12), color: "var(--text-3)", letterSpacing: "0.14em" }}>{mealSlot}</span>
      </div>
      <div style={{ padding: "8px 24px 24px" }}>
        <div className="card" style={{ padding: "16px 18px", marginBottom: 12 }}>
          <div className="mono up" style={{ fontSize: fs(12), color: "var(--text-3)", letterSpacing: "0.16em" }}>NAME</div>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Homemade chicken curry"
            style={{ marginTop: 6, fontSize: fs(18), fontWeight: 500, background: "transparent", border: "none", outline: "none", color: "var(--text)", width: "100%", fontFamily: "var(--f-display)" }}/>
        </div>

        <div className="row gap-10 adapt-stack" style={{ marginBottom: 12 }}>
          <CustomNum label="WEIGHT" unit="g" value={grams} onChange={setGrams}/>
          <CustomNum label="CALORIES" unit="kcal" value={kcal} onChange={setKcal}/>
        </div>
        <div className="row gap-10 adapt-stack-l">
          <CustomNum label="PROTEIN" unit="g" value={p} onChange={setP} small/>
          <CustomNum label="CARBS"   unit="g" value={c} onChange={setC} small/>
          <CustomNum label="FAT"     unit="g" value={f} onChange={setF} small/>
        </div>

        <button className="btn btn-primary btn-block" disabled={!valid} style={{ marginTop: 22, opacity: valid ? 1 : 0.4 }}
          onClick={() => onSave({
            id: "m" + Date.now(),
            name, slot: mealSlot, time: nowTime(),
            grams: +grams, kcal: +kcal, p: +p || 0, c: +c || 0, f: +f || 0,
            _food: { id: `custom:${name.trim().toLowerCase()}`, name, brand: "Custom", servingG: +grams, servingLabel: `${grams}g`, kcal: +kcal, p: +p||0, c: +c||0, f: +f||0 },
          })}>
          Add to {mealSlot}
        </button>
      </div>
    </div>
  );
};

const CustomNum = ({ label, unit, value, onChange, small }) => (
  <div style={{ flex: 1, padding: "12px 14px", background: "var(--card)", border: "1px solid var(--border)", borderRadius: 12 }}>
    <div className="mono up" style={{ fontSize: fs(12), color: "var(--text-3)", letterSpacing: "0.16em" }}>{label}</div>
    <div style={{ display: "flex", alignItems: "baseline", gap: 4, marginTop: 4 }}>
      <input value={value} inputMode="decimal"
        onChange={(e) => onChange(e.target.value.replace(/[^\d.]/g, "").slice(0, 5))}
        placeholder="0"
        className="mono"
        style={{ fontSize: fs(small ? 20 : 24), fontWeight: 600, letterSpacing: "-0.03em", background: "transparent", border: "none", outline: "none", color: "var(--text)", width: "100%", padding: 0, minWidth: 0, caretColor: "var(--accent)" }}/>
      <span className="mono up" style={{ fontSize: fs(12), color: "var(--text-3)", letterSpacing: "0.12em" }}>{unit}</span>
    </div>
  </div>
);

// Quick add — just calories
const QuickAdd = ({ onBack, onSave, mealSlot }) => {
  const [kcal, setKcal] = React.useState("");
  const [name, setName] = React.useState("");
  const valid = +kcal > 0;
  return (
    <div className="phone-body" style={{ padding: "0 0 32px" }}>
      <div style={{ padding: "10px 20px 14px", display: "flex", alignItems: "center", gap: 12 }}>
        <button onClick={onBack} style={{ width: 36, height: 36, display: "flex", alignItems: "center", justifyContent: "center", borderRadius: 10, color: "var(--text-2)" }}>
          <Icon name="back" size={20}/>
        </button>
        <div style={{ fontSize: fs(16), fontWeight: 600, flex: 1 }}>Quick add</div>
        <span className="mono up" style={{ fontSize: fs(12), color: "var(--text-3)", letterSpacing: "0.14em" }}>{mealSlot}</span>
      </div>
      <div style={{ padding: "8px 24px 24px" }}>
        <div className="card" style={{ padding: "26px 22px", textAlign: "center" }}>
          <div className="mono up" style={{ fontSize: fs(12), color: "var(--text-3)", letterSpacing: "0.16em" }}>CALORIES</div>
          <input value={kcal} inputMode="numeric"
            onChange={(e) => setKcal(e.target.value.replace(/\D/g, "").slice(0, 5))}
            placeholder="0"
            className="mono"
            style={{ marginTop: 8, fontSize: fs(72), fontWeight: 600, letterSpacing: "-0.04em", lineHeight: 1, background: "transparent", border: "none", outline: "none", color: "var(--accent)", width: "100%", textAlign: "center", caretColor: "var(--accent)" }}/>
          <div className="mono up" style={{ fontSize: fs(12), color: "var(--text-3)", letterSpacing: "0.16em", marginTop: 8 }}>KCAL</div>
        </div>
        <div className="card" style={{ padding: "14px 18px", marginTop: 12 }}>
          <div className="mono up" style={{ fontSize: fs(12), color: "var(--text-3)", letterSpacing: "0.16em" }}>LABEL <span style={{ opacity: 0.6 }}>· OPTIONAL</span></div>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Coffee, snack..."
            style={{ marginTop: 4, fontSize: fs(16), fontWeight: 500, background: "transparent", border: "none", outline: "none", color: "var(--text)", width: "100%", fontFamily: "var(--f-display)" }}/>
        </div>
        <button className="btn btn-primary btn-block" disabled={!valid} style={{ marginTop: 22, opacity: valid ? 1 : 0.4 }}
          onClick={() => onSave({
            id: "m" + Date.now(),
            name: name || "Quick add",
            slot: mealSlot, time: nowTime(),
            grams: 0, kcal: +kcal, p: 0, c: 0, f: 0, quick: true,
          })}>
          Add to {mealSlot}
        </button>
      </div>
    </div>
  );
};

const MacroLine = ({ label, value, unit, color, muted }) => (
  <div className="row between" style={{ padding: "10px 0" }}>
    <div className="row gap-12">
      {color && <div style={{ width: 6, height: 22, borderRadius: 3, background: color }}/>}
      <span style={{ fontSize: fs(14), color: muted ? "var(--text-3)" : "var(--text)", fontWeight: 500 }}>{label}</span>
    </div>
    <span className="mono" style={{ fontSize: fs(16), fontWeight: 600, color: muted ? "var(--text-2)" : "var(--text)" }}>
      {value}<span style={{ fontSize: fs(12), color: "var(--text-3)", marginLeft: 3 }}>{unit}</span>
    </span>
  </div>
);
const Divider = () => <div style={{ height: 1, background: "var(--border)" }}/>;

// Barcode scanner: reads barcodes from the camera, or a typed-in number, and looks them up
// in Open Food Facts. The camera reader library loads only when the scanner opens.
const Scanner = ({ onClose, onPick, onCustom }) => {
  const videoRef = React.useRef(null);
  const [attempt, setAttempt] = React.useState(0);       // bump to restart the camera
  const [phase, setPhase] = React.useState("camera");    // camera | looking | notfound | error
  const [camError, setCamError] = React.useState("");
  const [lastCode, setLastCode] = React.useState("");
  const [typed, setTyped] = React.useState("");

  const onPickRef = React.useRef(onPick);
  onPickRef.current = onPick;
  const lookUp = React.useCallback(async (code) => {
    setLastCode(code);
    setPhase("looking");
    try {
      const food = await lookupBarcode(code);
      if (food) onPickRef.current(food);
      else setPhase("notfound");
    } catch {
      setPhase("error");
    }
  }, []);

  React.useEffect(() => {
    if (phase !== "camera") return;
    let controls = null, cancelled = false, found = false;
    setCamError("");
    (async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error("unsupported");
        const { BrowserMultiFormatReader } = await import("@zxing/browser");
        if (cancelled) return;
        const reader = new BrowserMultiFormatReader();
        controls = await reader.decodeFromConstraints(
          { video: { facingMode: "environment" } },
          videoRef.current,
          (result) => {
            if (!result || found) return;
            found = true;
            controls && controls.stop();
            lookUp(result.getText());
          });
        if (cancelled) controls.stop();
      } catch (e) {
        if (cancelled) return;
        const name = e && e.name;
        setCamError(
          name === "NotAllowedError" ? "Camera access was blocked. Allow it in your browser settings, or type the barcode below." :
          name === "NotFoundError" || name === "OverconstrainedError" ? "No camera found. Type the barcode number below instead." :
          "The camera isn't available here. Type the barcode number below instead.");
      }
    })();
    return () => { cancelled = true; controls && controls.stop(); };
  }, [attempt, phase, lookUp]);

  const retry = () => { setPhase("camera"); setAttempt(a => a + 1); };
  const submitTyped = (e) => { e.preventDefault(); const code = typed.replace(/\D/g, ""); if (code.length >= 6) lookUp(code); };

  const message =
    phase === "looking" ? "Looking up product…" :
    phase === "notfound" ? `We don't have barcode ${lastCode} yet.` :
    phase === "error" ? "Couldn't reach the food database. Check your connection." :
    camError || "Point the camera at a barcode";

  return (
    <div className="phone-body" style={{ background: "#000", color: "#fff", display: "flex", flexDirection: "column" }}>
      <div style={{ padding: "10px 20px", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <button type="button" aria-label="Close scanner" onClick={onClose} style={{ color: "#fff" }}><Icon name="close" size={22}/></button>
        <div className="mono up" style={{ fontSize: fs(12), letterSpacing: "0.14em" }}>SCAN BARCODE</div>
        <div style={{ width: 22 }}/>
      </div>
      <div style={{ flex: 1, position: "relative", display: "flex", alignItems: "center", justifyContent: "center", overflow: "hidden", minHeight: 260 }}>
        <video ref={videoRef} muted playsInline aria-hidden="true"
          style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", opacity: phase === "camera" && !camError ? 1 : 0.25 }}/>
        <div style={{ width: 260, height: 160, border: "2px solid var(--accent)", borderRadius: 14, position: "relative", boxShadow: "0 0 0 9999px rgba(0,0,0,0.55)" }}>
          {phase === "camera" && !camError && (
            <div style={{ position: "absolute", left: 0, right: 0, top: "50%", height: 2, background: "var(--accent)", animation: "scanLine 1.6s ease-in-out infinite", boxShadow: "0 0 16px var(--accent)" }}/>
          )}
        </div>
        <style>{`@keyframes scanLine { 0%,100% { top: 18%; } 50% { top: 82%; } }`}</style>
      </div>
      <div style={{ padding: "16px 24px 28px", textAlign: "center" }}>
        <div role="status" className="mono" style={{ fontSize: fs(13), opacity: 0.85, lineHeight: 1.5 }}>{message}</div>
        {(phase === "notfound" || phase === "error") && (
          <div className="row gap-10" style={{ marginTop: 14, justifyContent: "center" }}>
            <button type="button" className="btn" onClick={retry}
              style={{ padding: "10px 16px", borderRadius: 12, border: "1px solid rgba(255,255,255,0.3)", color: "#fff", fontSize: fs(13), fontWeight: 600 }}>Scan again</button>
            {phase === "notfound" && onCustom && (
              <button type="button" className="btn btn-primary" onClick={onCustom}
                style={{ padding: "10px 16px", borderRadius: 12, fontSize: fs(13) }}>Add as custom food</button>
            )}
          </div>
        )}
        <form onSubmit={submitTyped} style={{ marginTop: 18, display: "flex", gap: 8 }}>
          <label htmlFor="barcode-input" style={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0 0 0 0)" }}>Barcode number</label>
          <input id="barcode-input" value={typed} inputMode="numeric" placeholder="Or type the barcode number"
            onChange={(e) => setTyped(e.target.value.replace(/\D/g, "").slice(0, 14))}
            className="mono"
            style={{ flex: 1, minHeight: 44, borderRadius: 12, padding: "0 14px", background: "rgba(255,255,255,0.08)", border: "1px solid rgba(255,255,255,0.2)", color: "#fff", fontSize: fs(14), outline: "none" }}/>
          <button type="submit" disabled={typed.length < 6 || phase === "looking"}
            style={{ minHeight: 44, padding: "0 16px", borderRadius: 12, background: "var(--accent)", color: "var(--accent-ink)", fontSize: fs(13), fontWeight: 600, opacity: typed.length < 6 ? 0.4 : 1 }}>Look up</button>
        </form>
      </div>
    </div>
  );
};

export { TIME_FOR_SLOT, recentFoods, FoodLog, QuickAction, SectionTitle, FoodRow, FoodDetail, CustomFood, CustomNum, QuickAdd, MacroLine, Divider, Scanner };
