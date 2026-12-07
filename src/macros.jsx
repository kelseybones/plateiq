import React from "react";
import { fs } from "./type.js";
import { ProgressBar } from "./primitives.jsx";
import { dayFromOffset } from "./data.js";
import { LB_PER_KG } from "./units.js";
// Macro breakdown screen — donut / bar / radial variants.
// Fiber, sugar, saturated fat and sodium come from each logged food's database values (meal._food),
// scaled to the amount eaten. Foods without those values (quick adds, custom foods, older logs) aren't counted.

const nutrientFor = (m, key) => {
  const f = m._food;
  if (!f || f[key] == null || !(+f.servingG)) return null;
  return (+f[key]) * (+m.grams || 0) / (+f.servingG);
};
const sumNutrient = (meals, key) => {
  let total = 0, known = 0;
  for (const m of meals) { const v = nutrientFor(m, key); if (v != null) { total += v; known++; } }
  return { total, known };
};

const MacroBreakdown = ({ data, variant = "donut", mealsByDay, profile }) => {
  const totalKcal = data.consumed;
  const pKcal = data.p * 4, cKcal = data.c * 4, fKcal = data.f * 9;
  const sum = pKcal + cKcal + fKcal || 1;
  const pPct = pKcal / sum, cPct = cKcal / sum, fPct = fKcal / sum;

  const meals = (data.meals || []).filter(m => +m.kcal > 0);
  const fiber = sumNutrient(meals, "fiber"), sugar = sumNutrient(meals, "sugar");
  const satFat = sumNutrient(meals, "satFat"), sodium = sumNutrient(meals, "sodium");
  const g = (n) => (n.known ? `${Math.round(n.total)}g` : "—");
  const partial = meals.length > 0 && [fiber, sugar, sodium].some(n => n.known < meals.length);

  // Protein per kg (or lb) of bodyweight, and the 7-day average across logged days
  const units = profile?.units || "imperial";
  const weightLb = +profile?.weight || 0;
  const perBw = weightLb ? (units === "metric" ? data.p / (weightLb / LB_PER_KG) : data.p / weightLb) : null;
  const week = mealsByDay
    ? Array.from({ length: 7 }, (_, i) => mealsByDay[dayFromOffset(-i)] || []).filter(d => d.length)
    : [];
  const p7 = week.length ? Math.round(week.reduce((a, d) => a + d.reduce((s, m) => s + (+m.p || 0), 0), 0) / week.length) : null;

  return (
    <div style={{ padding: "0 0 110px" }}>
      <div style={{ padding: "10px 24px 14px" }}>
        <div className="mono up" style={{ fontSize: fs(12), color: "var(--text-3)", letterSpacing: "0.16em" }}>MACROS · TODAY</div>
        <h1 style={{ fontSize: fs(28), fontWeight: 600, letterSpacing: "-0.02em", margin: "6px 0 0", lineHeight: 1.1 }}>Breakdown</h1>
      </div>

      <div style={{ padding: "0 20px 18px" }}>
        <div className="card" style={{ padding: "24px 22px" }}>
          {variant === "donut" && <DonutChart p={pPct} c={cPct} f={fPct} totalKcal={totalKcal}/>}
          {variant === "bar"   && <StackedBar p={pPct} c={cPct} f={fPct} totalKcal={totalKcal}/>}
          {variant === "radial"&& <RadialChart p={data.p} pG={data.pGoal} c={data.c} cG={data.cGoal} f={data.f} fG={data.fGoal} totalKcal={totalKcal}/>}
        </div>
      </div>

      <div style={{ padding: "0 20px 16px" }}>
        <MacroDetail name="Protein" code="P" value={data.p} goal={data.pGoal} kcal={pKcal} pct={Math.round(pPct*100)} color="var(--m-protein)"
          extras={[
            [units === "metric" ? "Per kg BW" : "Per lb BW", perBw == null ? "—" : `${perBw.toFixed(1)}g`],
            ["Last 7d avg", p7 == null ? "—" : `${p7}g`],
          ]}/>
        <div style={{ height: 12 }}/>
        <MacroDetail name="Carbohydrates" code="C" value={data.c} goal={data.cGoal} kcal={cKcal} pct={Math.round(cPct*100)} color="var(--m-carbs)"
          extras={[["Fiber", g(fiber)], ["Sugar", g(sugar)], ["Net carbs", fiber.known ? `${Math.max(0, Math.round(data.c - fiber.total))}g` : "—"]]}/>
        <div style={{ height: 12 }}/>
        <MacroDetail name="Fat" code="F" value={data.f} goal={data.fGoal} kcal={fKcal} pct={Math.round(fPct*100)} color="var(--m-fat)"
          extras={[["Saturated", g(satFat)], ["Unsaturated", satFat.known ? `${Math.max(0, Math.round(data.f - satFat.total))}g` : "—"]]}/>
      </div>

      <div style={{ padding: "0 20px 16px" }}>
        <div className="row between" style={{ padding: "0 4px 10px" }}>
          <span className="section-title">Micros & secondary</span>
        </div>
        <div className="card" style={{ padding: "6px 18px" }}>
          <MicroRow label="Fiber"  value={fiber.known ? Math.round(fiber.total) : null} unit="g" goal={30}/>
          <MicroRow label="Sugar"  value={sugar.known ? Math.round(sugar.total) : null} unit="g"/>
          <MicroRow label="Sodium" value={sodium.known ? Math.round(sodium.total) : null} unit="mg" goal={2400} last/>
        </div>
        <p style={{ fontSize: fs(13), color: "var(--text-3)", margin: "8px 4px 0", lineHeight: 1.45 }}>
          {meals.length === 0 ? "Log food to see these." : partial
            ? "Some foods don't list these values, so totals may be low."
            : "Guides: 30 g fiber and under 2,400 mg sodium (6 g salt) a day."}
        </p>
      </div>
    </div>
  );
};

const DonutChart = ({ p, c, f, totalKcal }) => {
  const size = 220, stroke = 22, r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const segs = [
    { len: p * circ, color: "var(--m-protein)" },
    { len: c * circ, color: "var(--m-carbs)" },
    { len: f * circ, color: "var(--m-fat)" },
  ];
  let offset = 0;
  return (
    <div className="col center" style={{ gap: 18 }}>
      <div style={{ position: "relative", width: size, height: size }}>
        <svg width={size} height={size} style={{ transform: "rotate(-90deg)" }}>
          {segs.map((s, i) => {
            const dash = `${s.len} ${circ - s.len}`;
            const el = <circle key={i} cx={size/2} cy={size/2} r={r} stroke={s.color} strokeWidth={stroke} fill="none"
                         strokeDasharray={dash} strokeDashoffset={-offset} style={{ transition: "stroke-dasharray 0.9s" }}/>;
            offset += s.len;
            return el;
          })}
        </svg>
        <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" }}>
          <div className="mono up" style={{ fontSize: fs(12), color: "var(--text-3)", letterSpacing: "0.16em" }}>TOTAL</div>
          <div className="mono" style={{ fontSize: fs(38), fontWeight: 600, letterSpacing: "-0.04em", marginTop: 2 }}>{totalKcal.toLocaleString()}</div>
          <div className="mono up" style={{ fontSize: fs(12), color: "var(--text-3)", letterSpacing: "0.14em", marginTop: 2 }}>kcal</div>
        </div>
      </div>
      <Legend p={p} c={c} f={f}/>
    </div>
  );
};

const StackedBar = ({ p, c, f, totalKcal }) => (
  <div className="col" style={{ gap: 18, padding: "10px 0" }}>
    <div className="col center" style={{ gap: 4 }}>
      <div className="mono up" style={{ fontSize: fs(12), color: "var(--text-3)", letterSpacing: "0.16em" }}>TOTAL TODAY</div>
      <div className="mono" style={{ fontSize: fs(48), fontWeight: 600, letterSpacing: "-0.04em" }}>{totalKcal.toLocaleString()}<span style={{ fontSize: fs(14), color: "var(--text-3)", marginLeft: 6 }}>kcal</span></div>
    </div>
    <div style={{ height: 36, borderRadius: 10, overflow: "hidden", display: "flex", border: "1px solid var(--border)" }}>
      <div style={{ width: `${p*100}%`, background: "var(--m-protein)", transition: "width 0.9s" }}/>
      <div style={{ width: `${c*100}%`, background: "var(--m-carbs)", transition: "width 0.9s" }}/>
      <div style={{ width: `${f*100}%`, background: "var(--m-fat)", transition: "width 0.9s" }}/>
    </div>
    <Legend p={p} c={c} f={f}/>
  </div>
);

const RadialChart = ({ p, pG, c, cG, f, fG, totalKcal }) => {
  const size = 220;
  const rings = [
    { r: 92, w: 11, val: p / pG, color: "var(--m-protein)", label: "P" },
    { r: 74, w: 11, val: c / cG, color: "var(--m-carbs)",   label: "C" },
    { r: 56, w: 11, val: f / fG, color: "var(--m-fat)",     label: "F" },
  ];
  return (
    <div className="col center" style={{ gap: 18 }}>
      <div style={{ position: "relative", width: size, height: size }}>
        <svg width={size} height={size} style={{ transform: "rotate(-90deg)" }}>
          {rings.map((ring, i) => {
            const c2 = 2 * Math.PI * ring.r;
            const offset = c2 * (1 - Math.min(1, ring.val));
            return (
              <g key={i}>
                <circle cx={size/2} cy={size/2} r={ring.r} stroke="var(--border)" strokeWidth={ring.w} fill="none"/>
                <circle cx={size/2} cy={size/2} r={ring.r} stroke={ring.color} strokeWidth={ring.w} fill="none"
                        strokeDasharray={c2} strokeDashoffset={offset} strokeLinecap="round"
                        style={{ transition: "stroke-dashoffset 1s" }}/>
              </g>
            );
          })}
        </svg>
        <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" }}>
          <div className="mono" style={{ fontSize: fs(28), fontWeight: 600, letterSpacing: "-0.04em" }}>{totalKcal.toLocaleString()}</div>
          <div className="mono up" style={{ fontSize: fs(12), color: "var(--text-3)", letterSpacing: "0.14em", marginTop: 2 }}>kcal</div>
        </div>
      </div>
      <div className="row gap-16">
        {rings.map((r, i) => (
          <div key={i} className="col center" style={{ gap: 2 }}>
            <span className="mono" style={{ fontSize: fs(12), fontWeight: 600, color: r.color }}>{r.label}</span>
            <span className="mono" style={{ fontSize: fs(13), fontWeight: 600 }}>{Math.round(r.val * 100)}%</span>
          </div>
        ))}
      </div>
      <div className="mono" style={{ fontSize: fs(12), color: "var(--text-3)", marginTop: -6 }}>of daily goal</div>
    </div>
  );
};

const Legend = ({ p, c, f }) => (
  <div className="row" style={{ gap: 18 }}>
    <LegendDot color="var(--m-protein)" label="Protein" pct={Math.round(p*100)}/>
    <LegendDot color="var(--m-carbs)"   label="Carbs"   pct={Math.round(c*100)}/>
    <LegendDot color="var(--m-fat)"     label="Fat"     pct={Math.round(f*100)}/>
  </div>
);
const LegendDot = ({ color, label, pct }) => (
  <div className="col center" style={{ gap: 4 }}>
    <div className="row gap-6" style={{ alignItems: "center" }}>
      <div style={{ width: 8, height: 8, borderRadius: 2, background: color }}/>
      <span className="mono up" style={{ fontSize: fs(12), color: "var(--text-3)", letterSpacing: "0.12em" }}>{label}</span>
    </div>
    <span className="mono" style={{ fontSize: fs(14), fontWeight: 600 }}>{pct}%</span>
  </div>
);

const MacroDetail = ({ name, code, value, goal, kcal, pct, color, extras }) => {
  const remaining = Math.max(0, goal - value);
  return (
    <div className="card" style={{ padding: "18px 20px" }}>
      <div className="row between adapt-wrap" style={{ alignItems: "flex-start", gap: 10 }}>
        <div className="row gap-12" style={{ alignItems: "center", flex: "1 1 auto", minWidth: 0 }}>
          <div style={{
            width: 36, height: 36, borderRadius: 10, flex: "none",
            background: color, color: "var(--accent-ink)",
            display: "flex", alignItems: "center", justifyContent: "center",
          }}>
            <span className="mono" style={{ fontSize: fs(16), fontWeight: 700 }}>{code}</span>
          </div>
          <div>
            <div style={{ fontSize: fs(15), fontWeight: 600, letterSpacing: "-0.005em" }}>{name}</div>
            <div className="mono" style={{ fontSize: fs(12), color: "var(--text-3)", marginTop: 3 }}>{kcal} kcal · {pct}% of intake</div>
          </div>
        </div>
        <div className="col" style={{ alignItems: "flex-end", marginLeft: "auto" }}>
          <div className="mono" style={{ fontSize: fs(22), fontWeight: 600, letterSpacing: "-0.02em", whiteSpace: "nowrap" }}>
            {value}<span style={{ fontSize: fs(12), color: "var(--text-3)" }}>g</span>
          </div>
          <div className="mono" style={{ fontSize: fs(12), color: "var(--text-3)" }}>/ {goal}g</div>
        </div>
      </div>
      <div style={{ marginTop: 14 }}>
        <ProgressBar value={value} goal={goal} accent={color} height={6}/>
      </div>
      <div className="row" style={{ marginTop: 14, gap: 14, flexWrap: "wrap" }}>
        <ExtraStat label="REMAINING" value={`${remaining}g`}/>
        {extras.filter(([, v]) => v !== "—").map(([k, v], i) => <ExtraStat key={i} label={k.toUpperCase()} value={v}/>)}
      </div>
    </div>
  );
};
const ExtraStat = ({ label, value }) => (
  <div>
    <div className="mono up" style={{ fontSize: fs(12), color: "var(--text-3)", letterSpacing: "0.14em" }}>{label}</div>
    <div className="mono" style={{ fontSize: fs(13), fontWeight: 600, marginTop: 2 }}>{value}</div>
  </div>
);
// value null = no data; goal optional (no bar without one)
const MicroRow = ({ label, value, unit, goal, last }) => (
  <div style={{ padding: "12px 0", borderBottom: last ? "none" : "1px solid var(--border)" }}>
    <div className="row between" style={{ marginBottom: goal ? 6 : 0 }}>
      <span style={{ fontSize: fs(13), color: "var(--text-2)" }}>{label}</span>
      <span className="mono" style={{ fontSize: fs(12) }}>
        <span style={{ color: "var(--text)", fontWeight: 600 }}>{value == null ? "—" : `${value.toLocaleString()}${unit}`}</span>
        {goal && <span style={{ color: "var(--text-3)" }}> / {goal.toLocaleString()}{unit}</span>}
      </span>
    </div>
    {goal && <ProgressBar value={Math.min(100, ((value || 0) / goal) * 100)} goal={100} accent="var(--text-2)" height={4}/>}
  </div>
);

export { MacroBreakdown, DonutChart, StackedBar, RadialChart, Legend, LegendDot, MacroDetail, ExtraStat, MicroRow };
