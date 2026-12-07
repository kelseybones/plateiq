import React from "react";
import { fs } from "./type.js";
import { api, isLocalMode, isoDay } from "./data.js";
import { weightUnit, lbTo, toLb, cmToFtIn, ftInToCm, healthyPace, shortPace } from "./units.js";
import { Icon } from "./icons.jsx";
import { haptic } from "./native.js";
import { StatusBar } from "./primitives.jsx";
import { PRIVACY_POLICY_URL } from "./links.js";
// Onboarding — 4 steps (5 for fat loss): Welcome → Body stats → Goal → [Goal weight] → Plan (auto-calc)

const OnboardingShell = ({ step, total, onBack, children }) => (
  <div className="phone-body" style={{ display: "flex", flexDirection: "column" }}>
    <div style={{ padding: "8px 24px 0", display: "flex", alignItems: "center", gap: 16 }}>
      {step > 0 ? (
        <button onClick={onBack} style={{ width: 36, height: 36, display: "flex", alignItems: "center", justifyContent: "center", borderRadius: 10, color: "var(--text-2)" }}>
          <Icon name="back" size={20} />
        </button>
      ) : <div style={{ width: 36 }} />}
      <div style={{ flex: 1, display: "flex", gap: 6 }}>
        {Array.from({ length: total }).map((_, i) => (
          <div key={i} style={{
            flex: 1, height: 3, borderRadius: 2,
            background: i <= step ? "var(--accent)" : "var(--border)",
            transition: "background 0.3s",
          }}/>
        ))}
      </div>
      <div className="mono" style={{ fontSize: fs(12), color: "var(--text-3)", width: 36, textAlign: "right" }}>
        {String(step + 1).padStart(2, "0")}/{String(total).padStart(2, "0")}
      </div>
    </div>
    {children}
  </div>
);

const StepWelcome = ({ onNext, onSignIn }) => (
  <div style={{ flex: 1, display: "flex", flexDirection: "column", padding: "60px 28px 36px" }}>
    <div className="fade-up" style={{ flex: 1, display: "flex", flexDirection: "column", justifyContent: "center" }}>
      <div className="eyebrow" style={{ marginBottom: 28 }}>TRAIN HARD</div>
      <div style={{ position: "relative", marginBottom: 36 }}>
        <svg width="120" height="120" viewBox="0 0 120 120">
          <circle cx="60" cy="60" r="52" stroke="var(--border)" strokeWidth="2" fill="none"/>
          <circle cx="60" cy="60" r="52" stroke="var(--accent)" strokeWidth="2" fill="none"
                  strokeDasharray="326" strokeDashoffset="326" strokeLinecap="round" transform="rotate(-90 60 60)">
            <animate attributeName="stroke-dashoffset" from="326" to="80" dur="1.6s" begin="0.3s" fill="freeze"
                     calcMode="spline" keyTimes="0;1" keySplines="0.65 0 0.35 1"/>
          </circle>
          <circle cx="60" cy="60" r="6" fill="var(--accent)"/>
        </svg>
      </div>
      <h1 style={{ fontFamily: "var(--f-display)", fontWeight: 700, fontSize: fs(48), lineHeight: 0.95, letterSpacing: "-0.03em", margin: 0 }}>
        PlateIQ.
      </h1>
      <p style={{ fontFamily: "var(--f-display)", fontSize: fs(19), color: "var(--text-2)", lineHeight: 1.4, margin: "20px 0 0", maxWidth: 280 }}>
        Track smarter. <span style={{ color: "var(--text)" }}>Perform better.</span>
      </p>
    </div>
    <div className="col gap-12">
      <button className="btn btn-primary btn-block" onClick={onNext}>
        Get started <Icon name="chevron" size={18} stroke={2}/>
      </button>
      <button className="btn btn-ghost btn-block" style={{ minHeight: 48, height: "auto", fontSize: fs(14) }} onClick={onSignIn}>I have an account</button>
    </div>
  </div>
);

const ACTIVITY_LEVELS = [
  { id: "sedentary", title: "Sedentary",     sub: "DESK JOB · LITTLE EXERCISE",     mult: 1.2 },
  { id: "light",     title: "Lightly active",sub: "1–3 SESSIONS / WEEK",            mult: 1.375 },
  { id: "moderate",  title: "Moderately active", sub: "3–5 SESSIONS / WEEK",        mult: 1.55 },
  { id: "very",      title: "Very active",   sub: "6–7 SESSIONS / WEEK",            mult: 1.725 },
  { id: "athlete",   title: "Athlete",       sub: "DAILY · 2-A-DAYS",               mult: 1.9 },
];

// Body stats — weight and height in the chosen units, fitness level
const StepBody = ({ units = "imperial", onUnits, weight, onWeight, height, onHeight, ft, onFt, inch, onInch, level, onLevel, onNext }) => {
  const levels = ACTIVITY_LEVELS;
  const metric = units === "metric";
  const weightLb = toLb(weight, units);
  const heightCm = metric ? +height : ftInToCm(ft, inch);
  const valid = weightLb >= 60 && weightLb <= 600 && heightCm >= 100 && heightCm <= 230 && (metric || +inch < 12) && level;
  return (
    <div style={{ flex: 1, display: "flex", flexDirection: "column", padding: "44px 28px 28px" }}>
      <div className="eyebrow" style={{ marginBottom: 14 }}>STEP 02 · YOUR STATS</div>
      <h2 style={{ fontSize: fs(32), fontWeight: 600, letterSpacing: "-0.02em", margin: 0, lineHeight: 1.05 }}>
        About you.
      </h2>
      <p style={{ color: "var(--text-2)", margin: "12px 0 22px", fontSize: fs(14) }}>
        We use these to calculate your targets. Stays private.
      </p>

      {onUnits && (
        <div role="radiogroup" aria-label="Units" style={{ display: "flex", padding: 3, background: "var(--card-2)", borderRadius: 10, alignSelf: "flex-start", marginBottom: 12 }}>
          {[["metric", "kg · cm"], ["imperial", "lb · ft"]].map(([id, text]) => (
            <button key={id} type="button" role="radio" aria-checked={units === id} onClick={() => { if (units !== id) haptic.select(); onUnits(id); }} style={{
              padding: "6px 12px", borderRadius: 8, fontSize: fs(12), fontWeight: 600,
              background: units === id ? "var(--text)" : "transparent",
              color: units === id ? "var(--shell)" : "var(--text-2)",
            }}>{text}</button>
          ))}
        </div>
      )}

      <div className="row gap-12" style={{ marginBottom: 14 }}>
        <NumField label="WEIGHT" unit={weightUnit(units)} value={weight} onChange={onWeight} maxLen={3} decimals={1}/>
        {metric ? (
          <NumField label="HEIGHT" unit="cm" value={height} onChange={onHeight} maxLen={3}/>
        ) : (
          <>
            <NumField label="HEIGHT" unit="ft" value={ft} onChange={onFt} maxLen={1}/>
            <NumField label="" unit="in" value={inch} onChange={onInch} maxLen={2}/>
          </>
        )}
      </div>

      <div className="mono up" style={{ fontSize: fs(12), color: "var(--text-3)", letterSpacing: "0.14em", margin: "8px 4px 8px" }}>FITNESS LEVEL</div>
      <div className="col gap-8" style={{ flex: 1 }}>
        {levels.map(l => (
          <button key={l.id} onClick={() => { haptic.select(); onLevel(l.id); }}
            style={{
              padding: "14px 18px", borderRadius: 14, textAlign: "left",
              background: level === l.id ? "var(--accent)" : "var(--card)",
              color: level === l.id ? "var(--accent-ink)" : "var(--text)",
              border: `1px solid ${level === l.id ? "var(--accent)" : "var(--border)"}`,
              display: "flex", alignItems: "center", gap: 12,
            }}>
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: fs(14), fontWeight: 600 }}>{l.title}</div>
              <div className="mono" style={{ fontSize: fs(12), color: level === l.id ? "inherit" : "var(--text-3)", opacity: level === l.id ? 0.75 : 1, marginTop: 3, letterSpacing: "0.06em" }}>
                {l.sub}
              </div>
            </div>
            <span className="mono" style={{ fontSize: fs(12), fontWeight: 600, opacity: 0.8 }}>×{l.mult}</span>
          </button>
        ))}
      </div>

      <button className="btn btn-primary btn-block" onClick={onNext} disabled={!valid}
        style={{ marginTop: 14, opacity: valid ? 1 : 0.4 }}>
        Continue
      </button>
    </div>
  );
};

const NumField = ({ label, unit, value, onChange, maxLen = 4, decimals = 0 }) => {
  const clean = (raw) => {
    if (!decimals) return raw.replace(/\D/g, "").slice(0, maxLen);
    const [int, ...rest] = raw.replace(/[^\d.]/g, "").split(".");
    const i = int.slice(0, maxLen);
    return rest.length ? `${i}.${rest.join("").slice(0, decimals)}` : i;
  };
  return (
  <div style={{ flex: 1, padding: "14px 16px", background: "var(--card)", border: "1px solid var(--border)", borderRadius: 14 }}>
    <div className="mono up" style={{ fontSize: fs(12), color: "var(--text-3)", letterSpacing: "0.16em" }} aria-hidden={!label}>{label || "\u00a0"}</div>
    <div style={{ display: "flex", alignItems: "baseline", gap: 6, marginTop: 6 }}>
      <input value={value} inputMode={decimals ? "decimal" : "numeric"}
        onChange={(e) => onChange(clean(e.target.value))}
        className="mono"
        style={{
          fontSize: fs(28), fontWeight: 600, letterSpacing: "-0.03em",
          background: "transparent", border: "none", outline: "none",
          color: "var(--text)", width: "100%", padding: 0, minWidth: 0,
          caretColor: "var(--accent)",
        }}/>
      <span className="mono up" style={{ fontSize: fs(12), color: "var(--text-3)", letterSpacing: "0.14em" }}>{unit}</span>
    </div>
  </div>
  );
};

const GoalCard = ({ icon, title, sub, target, active, onClick }) => (
  <button onClick={onClick}
    style={{
      width: "100%", textAlign: "left",
      padding: "20px 22px",
      borderRadius: 18,
      background: active ? "var(--accent)" : "var(--card)",
      color: active ? "var(--accent-ink)" : "var(--text)",
      border: `1px solid ${active ? "var(--accent)" : "var(--border)"}`,
      display: "flex", alignItems: "center", gap: 18,
      transition: "all 0.18s",
    }}>
    <div style={{
      width: 56, height: 56, borderRadius: 14,
      background: active ? "rgba(0,0,0,0.12)" : "var(--card-2)",
      display: "flex", alignItems: "center", justifyContent: "center",
      flex: "none",
    }}>
      <Icon name={icon} size={26} stroke={1.75}/>
    </div>
    <div style={{ flex: 1 }}>
      <div style={{ fontSize: fs(17), fontWeight: 600, letterSpacing: "-0.01em" }}>{title}</div>
      <div className="mono" style={{ fontSize: fs(12), opacity: active ? 0.75 : 1, color: active ? "inherit" : "var(--text-3)", marginTop: 4, letterSpacing: "0.04em" }}>
        {sub}
      </div>
    </div>
    <div className="mono" style={{ fontSize: fs(12), fontWeight: 600, opacity: active ? 0.85 : 0.7 }}>
      {target}
    </div>
  </button>
);

const StepGoal = ({ value, onChange, onNext, units = "imperial" }) => {
  const goals = [
    { id: "muscle", icon: "muscle", title: "Muscle gain", sub: "SURPLUS · +10%",   target: "+250 kcal" },
    { id: "fat",    icon: "flame",  title: "Fat loss",    sub: `DEFICIT · ${shortPace(units)}`, target: "−500 kcal" },
    { id: "maint",  icon: "balance",  title: "Maintenance", sub: "RECOMP · TDEE",    target: "±0 kcal" },
  ];
  return (
    <div style={{ flex: 1, display: "flex", flexDirection: "column", padding: "44px 28px 28px" }}>
      <div className="eyebrow" style={{ marginBottom: 14 }}>STEP 03 · OBJECTIVE</div>
      <h2 style={{ fontSize: fs(32), fontWeight: 600, letterSpacing: "-0.02em", margin: 0, lineHeight: 1.05 }}>
        What's your<br/>primary goal?
      </h2>
      <p style={{ color: "var(--text-2)", margin: "12px 0 28px", fontSize: fs(14) }}>
        Pick one. You can change it later.
      </p>
      <div className="col gap-12" style={{ flex: 1 }}>
        {goals.map(g => (
          <GoalCard key={g.id} {...g} active={value === g.id} onClick={() => { if (value !== g.id) haptic.select(); onChange(g.id); }} />
        ))}
      </div>
      <button className="btn btn-primary btn-block" disabled={!value} onClick={onNext}
        style={{ marginTop: 16, opacity: value ? 1 : 0.4 }}>
        Continue
      </button>
    </div>
  );
};

// Fat loss only — target weight + healthy timeline
const StepTarget = ({ units = "imperial", weight, target, onTarget, onNext }) => {
  const u = weightUnit(units);
  const weightLb = toLb(weight, units), targetLb = toLb(target, units);
  const tooHigh = target !== "" && targetLb >= weightLb;
  const tooLow = target !== "" && targetLb < 60;
  const timeline = !tooHigh && !tooLow && target !== "" ? fatLossTimeline(weightLb, targetLb) : null;
  return (
    <div style={{ flex: 1, display: "flex", flexDirection: "column", padding: "44px 28px 28px" }}>
      <div className="eyebrow" style={{ marginBottom: 14 }}>STEP 04 · TARGET</div>
      <h2 style={{ fontSize: fs(32), fontWeight: 600, letterSpacing: "-0.02em", margin: 0, lineHeight: 1.05 }}>
        What's your<br/>goal weight?
      </h2>
      <p style={{ color: "var(--text-2)", margin: "12px 0 22px", fontSize: fs(14) }}>
        You're at {weight} {u} now. We'll pace it so it's sustainable.
      </p>

      <div className="row">
        <NumField label="GOAL WEIGHT" unit={u} value={target} onChange={onTarget} maxLen={3} decimals={1}/>
      </div>

      {(tooHigh || tooLow) && (
        <p role="alert" style={{ fontSize: fs(13), color: "var(--warn)", margin: "10px 4px 0" }}>
          {tooHigh ? "Pick a weight below your current weight." : "That's lower than we can plan for safely."}
        </p>
      )}

      {timeline && (
        <div className="card fade-up" style={{ padding: "24px 22px", marginTop: 14, textAlign: "center" }}>
          <div className="mono up" style={{ fontSize: fs(12), color: "var(--text-3)", letterSpacing: "0.16em" }}>ESTIMATED TIME</div>
          <div className="mono" style={{ fontSize: fs(56), fontWeight: 600, letterSpacing: "-0.04em", lineHeight: 1, marginTop: 6, color: "var(--accent)" }}>
            ~{timeline.weeks}<span style={{ fontSize: fs(18), color: "var(--text-2)", marginLeft: 6, letterSpacing: 0 }}>weeks</span>
          </div>
          <div style={{ fontSize: fs(14), color: "var(--text-2)", marginTop: 10 }}>
            Lose {lbTo(timeline.toLose, units)} {u} by around <span style={{ color: "var(--text)" }}>{timeline.date}</span>
          </div>
          <div style={{ fontSize: fs(12), color: "var(--text-2)", marginTop: 14, paddingTop: 12, borderTop: "1px solid var(--border)", lineHeight: 1.45 }}>
            Based on a healthy pace of {healthyPace(units)} (a 500 kcal daily deficit). Faster is harder to stick to and costs muscle.
          </div>
        </div>
      )}

      <div style={{ flex: 1 }}/>
      <button className="btn btn-primary btn-block" disabled={!timeline} onClick={onNext}
        style={{ marginTop: 16, opacity: timeline ? 1 : 0.4 }}>
        Continue
      </button>
    </div>
  );
};

// Best-practice auto-calc:
// 1) Mifflin-St Jeor BMR (assumes male, 30y for demo) using kg from lb input
// 2) TDEE = BMR × activity multiplier
// 3) Goal adjustment: muscle +10%, fat −500 kcal/day (healthy ~1 lb/week), maint ±0
// 4) Protein: 1g per lb bodyweight (muscle 1.0, fat 1.1, maint 0.9)
// 5) Fat: 25% of calories; Carbs fill the rest
// Healthy fat-loss pace: 500 kcal/day ≈ 3,500 kcal/week ≈ 1 lb of fat per week
const HEALTHY_DEFICIT = 500;
const HEALTHY_LB_PER_WEEK = (HEALTHY_DEFICIT * 7) / 3500;

function fatLossTimeline(currentLb, targetLb) {
  const toLose = (+currentLb || 0) - (+targetLb || 0);
  if (!(toLose > 0)) return null;
  const weeks = Math.ceil(toLose / HEALTHY_LB_PER_WEEK);
  const date = new Date(Date.now() + weeks * 7 * 864e5);
  return {
    toLose: Math.round(toLose * 10) / 10,
    weeks,
    date: date.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }),
  };
}

function calcTargets({ weightLb, heightCm, level, goal }) {
  const wKg = (+weightLb || 0) * 0.45359237;
  const h = +heightCm || 0;
  const age = 30;
  const bmr = 10 * wKg + 6.25 * h - 5 * age + 5;
  const mult = ({ sedentary: 1.2, light: 1.375, moderate: 1.55, very: 1.725, athlete: 1.9 })[level] || 1.55;
  const tdee = bmr * mult;
  const adj = ({ muscle: 1.10, fat: 1.0, maint: 1.0 })[goal] || 1.0;
  const deficit = goal === "fat" ? HEALTHY_DEFICIT : 0;
  const calories = Math.round((tdee * adj - deficit) / 10) * 10;
  const proteinPerLb = ({ muscle: 1.0, fat: 1.1, maint: 0.9 })[goal] || 1.0;
  const protein = Math.round((+weightLb || 0) * proteinPerLb);
  const fatKcal = calories * 0.25;
  const fat = Math.round(fatKcal / 9);
  const proteinKcal = protein * 4;
  const carbs = Math.max(0, Math.round((calories - fatKcal - proteinKcal) / 4));
  return {
    calories, protein, fat, carbs, tdee: Math.round(tdee), bmr: Math.round(bmr),
    calc: { wKg, h, age, mult, adj, goal, proteinPerLb, weightLb: +weightLb || 0, fatKcal, proteinKcal },
  };
}

// "How is this calculated" accordion — walks through calcTargets with the user's numbers
const CalcAccordion = ({ targets, units = "imperial" }) => {
  const [open, setOpen] = React.useState(false);
  const c = targets.calc || {};
  const n = (v) => Math.round(v).toLocaleString();
  const goalLine = {
    muscle: "A little extra on top to help you build muscle.",
    fat: `About 500 kcal less than you burn, for a steady ${healthyPace(units)}.`,
    maint: "Matched to what you burn, to hold your weight.",
  }[c.goal] || "Matched to what you burn.";
  const rows = [
    { k: "Resting burn", f: "What your body uses at rest, from your weight and height.", v: `${n(targets.bmr)} kcal` },
    { k: "Daily burn", f: "Your resting burn plus your activity level.", v: `${n(targets.tdee)} kcal` },
    { k: "Your target", f: goalLine, v: `${n(targets.calories)} kcal` },
    { k: "Protein", f: "Around 1 g per lb of bodyweight to support muscle.", v: `${targets.protein} g` },
    { k: "Fat", f: "About a quarter of your daily calories.", v: `${targets.fat} g` },
    { k: "Carbs", f: "The rest of your calories, for energy.", v: `${targets.carbs} g` },
  ];
  return (
    <div className="card" style={{ marginTop: 14, padding: 0, overflow: "hidden" }}>
      <button type="button" aria-expanded={open} aria-controls="calc-detail" onClick={() => setOpen(o => !o)}
        style={{ width: "100%", padding: "14px 16px", display: "flex", alignItems: "center", gap: 10, textAlign: "left", color: "var(--text)" }}>
        <span style={{ flex: 1, fontSize: fs(13), fontWeight: 500 }}>How is this calculated?</span>
        <span aria-hidden="true" style={{ display: "flex", color: "var(--text-2)", transform: `rotate(${open ? 90 : 0}deg)`, transition: "transform 0.2s" }}>
          <Icon name="chevron" size={16} stroke={2}/>
        </span>
      </button>
      {open && (
        <div id="calc-detail" style={{ borderTop: "1px solid var(--border)", padding: "4px 16px 12px" }}>
          {rows.map((r, i) => (
            <div key={r.k} style={{ padding: "10px 0", borderBottom: i < rows.length - 1 ? "1px solid var(--border)" : "none" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8 }}>
                <span style={{ fontSize: fs(13), fontWeight: 500 }}>{r.k}</span>
                <span className="mono" style={{ fontSize: fs(12), fontWeight: 600 }}>{r.v}</span>
              </div>
              <div style={{ fontSize: fs(12), color: "var(--text-2)", marginTop: 3, lineHeight: 1.4 }}>{r.f}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

const StepPlan = ({ targets, onNext, num = 4, units }) => (
  <div style={{ flex: 1, display: "flex", flexDirection: "column", padding: "44px 28px 0" }}>
    <div className="eyebrow" style={{ marginBottom: 14 }}>STEP {String(num).padStart(2, "0")} · YOUR PLAN</div>
    <h2 style={{ fontSize: fs(32), fontWeight: 600, letterSpacing: "-0.02em", margin: 0, lineHeight: 1.05 }}>
      We did<br/>the math.
    </h2>
    <p style={{ color: "var(--text-2)", margin: "12px 0 22px", fontSize: fs(14) }}>
      Calculated from your stats and goal. Adjust later in settings.
    </p>

    <div className="card" style={{ padding: "26px 22px", textAlign: "center" }}>
      <div className="mono up" style={{ fontSize: fs(12), color: "var(--text-3)", letterSpacing: "0.16em" }}>DAILY CALORIES</div>
      <div className="mono" style={{ fontSize: fs(64), fontWeight: 600, letterSpacing: "-0.04em", lineHeight: 1, marginTop: 6, color: "var(--accent)" }}>
        {targets.calories.toLocaleString()}
      </div>
      <div className="mono" style={{ fontSize: fs(12), color: "var(--text-3)", marginTop: 8 }}>
        TDEE {targets.tdee.toLocaleString()} kcal · BMR {targets.bmr.toLocaleString()}
      </div>
    </div>

    <div className="row gap-10" style={{ marginTop: 14 }}>
      <MacroPill label="PROTEIN" g={targets.protein} color="var(--m-protein)"/>
      <MacroPill label="CARBS"   g={targets.carbs}   color="var(--m-carbs)"/>
      <MacroPill label="FAT"     g={targets.fat}     color="var(--m-fat)"/>
    </div>

    <CalcAccordion targets={targets} units={units}/>

    <div style={{ flex: 1 }}/>

    {/* Sticky footer: expanded content scrolls behind the button */}
    <div style={{
      position: "sticky", bottom: 0, zIndex: 2,
      margin: "0 -28px", padding: "28px 28px 28px",
      background: "linear-gradient(180deg, transparent 0%, var(--shell) 40%)",
    }}>
      <button className="btn btn-primary btn-block" onClick={onNext}>
        Set my plan <Icon name="chevron" size={18} stroke={2}/>
      </button>
    </div>
  </div>
);

const MacroPill = ({ label, g, color }) => (
  <div style={{ flex: 1, padding: "14px 14px", border: "1px solid var(--border)", borderRadius: 14, background: "var(--card)" }}>
    <div className="row gap-6" style={{ alignItems: "center" }}>
      <div style={{ width: 8, height: 8, borderRadius: 2, background: color }}/>
      <span className="mono up" style={{ fontSize: fs(12), color: "var(--text-3)", letterSpacing: "0.14em" }}>{label}</span>
    </div>
    <div className="mono" style={{ fontSize: fs(22), fontWeight: 600, letterSpacing: "-0.02em", marginTop: 6 }}>
      {g}<span style={{ fontSize: fs(12), color: "var(--text-3)", marginLeft: 2 }}>g</span>
    </div>
  </div>
);

// ---- Account: sign up (end of onboarding) and sign in ----
const AuthForm = ({ mode, onBack, onSubmit, onSwitch }) => {
  const signUp = mode === "signup";
  const [name, setName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState("");
  const [notice, setNotice] = React.useState("");
  const valid = /.+@.+\..+/.test(email) && password.length >= 8 && (!signUp || name.trim().length > 0);

  const submit = async () => {
    if (!valid || loading) return;
    setLoading(true); setError(""); setNotice("");
    try {
      const res = await onSubmit({ name: name.trim(), email: email.trim(), password });
      if (res?.notice) setNotice(res.notice);
    } catch (e) {
      setError(e.message || "Something went wrong. Try again.");
    } finally {
      setLoading(false);
    }
  };

  const forgot = async (e) => {
    e.preventDefault();
    setError(""); setNotice("");
    if (!/.+@.+\..+/.test(email)) { setError("Enter your email first, then tap Forgot password."); return; }
    // The email links back into the app, which then shows NewPasswordForm
    try { await api.resetPassword(email.trim()); setNotice(`We've emailed a link to ${email.trim()}. Open it on this device to choose a new password.`); }
    catch (err) { setError(err.message); }
  };

  const field = { padding: "14px 16px", background: "var(--card)", border: "1px solid var(--border)", borderRadius: 14 };
  const input = { marginTop: 6, width: "100%", background: "transparent", border: "none", outline: "none", color: "var(--text)", fontSize: fs(16), fontFamily: "var(--f-display)", padding: 0 };
  const label = { fontSize: fs(12), color: "var(--text-2)", letterSpacing: "0.16em" };
  const note = { fontSize: fs(12), marginTop: 14, padding: "10px 12px", borderRadius: 10, lineHeight: 1.5 };

  return (
    <div className="phone-body" style={{ display: "flex", flexDirection: "column" }}>
      <div style={{ padding: "8px 24px 0" }}>
        <button type="button" aria-label="Back" onClick={onBack} style={{ width: 36, height: 36, display: "flex", alignItems: "center", justifyContent: "center", borderRadius: 10, color: "var(--text-2)" }}>
          <Icon name="back" size={20}/>
        </button>
      </div>
      <form onSubmit={(e) => { e.preventDefault(); submit(); }}
        style={{ flex: 1, display: "flex", flexDirection: "column", padding: "28px 28px 28px" }}>
        <div className="eyebrow" style={{ marginBottom: 14 }}>{signUp ? "LAST STEP" : "WELCOME BACK"}</div>
        <h2 style={{ fontSize: fs(32), fontWeight: 600, letterSpacing: "-0.02em", margin: 0, lineHeight: 1.05 }}>
          {signUp ? <>Save your<br/>plan.</> : "Sign in."}
        </h2>
        <p style={{ color: "var(--text-2)", margin: "12px 0 24px", fontSize: fs(14) }}>
          {signUp ? "Create an account so your plan and food log are kept." : "Pick up where you left off."}
        </p>

        <div className="col gap-12">
          {signUp && (
            <div style={field}>
              <label htmlFor="au-name" className="mono up" style={label}>NAME</label>
              <input id="au-name" type="text" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} style={input}/>
            </div>
          )}
          <div style={field}>
            <label htmlFor="au-email" className="mono up" style={label}>EMAIL</label>
            <input id="au-email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} style={input}/>
          </div>
          <div style={field}>
            <label htmlFor="au-pass" className="mono up" style={label}>PASSWORD</label>
            <input id="au-pass" type="password" autoComplete={signUp ? "new-password" : "current-password"} aria-describedby="au-pass-hint"
              value={password} onChange={(e) => setPassword(e.target.value)} style={input}/>
          </div>
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 10, gap: 12 }}>
          <span id="au-pass-hint" style={{ fontSize: fs(12), color: "var(--text-3)" }}>At least 8 characters</span>
          {!signUp && !isLocalMode && (
            <a href="#" onClick={forgot} style={{ fontSize: fs(13), color: "var(--text-2)" }}>Forgot password?</a>
          )}
        </div>

        {error && <div role="alert" style={{ ...note, color: "var(--danger)", border: "1px solid var(--danger)" }}>{error}</div>}
        {notice && <div role="status" style={{ ...note, color: "var(--text)", border: "1px solid var(--accent)" }}>{notice}</div>}
        {isLocalMode && (
          <div className="mono" style={{ ...note, color: "var(--text-2)", border: "1px dashed var(--border-2)" }}>
            LOCAL MODE · No server connected yet, so your account and log are saved in this browser only.
          </div>
        )}

        <div style={{ flex: 1, minHeight: 20 }}/>
        {signUp && PRIVACY_POLICY_URL && (
          <p style={{ fontSize: fs(12), color: "var(--text-3)", textAlign: "center", margin: "0 0 12px", lineHeight: 1.5 }}>
            By creating an account you agree to PlateIQ storing your plan, body stats and food log.{" "}
            <a href={PRIVACY_POLICY_URL} target="_blank" rel="noopener noreferrer" style={{ color: "var(--text-2)" }}>Privacy policy</a>
          </p>
        )}
        <button type="submit" className="btn btn-primary btn-block" disabled={!valid || loading} style={{ opacity: valid ? 1 : 0.4 }}>
          {loading ? (signUp ? "Creating account…" : "Signing in…")
            : <>{signUp ? "Create account" : "Sign in"} <Icon name="chevron" size={18} stroke={2}/></>}
        </button>
        <button type="button" className="btn btn-ghost btn-block" onClick={onSwitch} style={{ minHeight: 48, height: "auto", fontSize: fs(14), marginTop: 12 }}>
          {signUp ? "I already have an account" : "New here? Get started"}
        </button>
      </form>
    </div>
  );
};

// ---- After a password-reset email link: choose a new password ----
// The link has already signed the person in; "Not now" keeps the old password and carries on into the app.
const NewPasswordForm = ({ email, onSave, onSkip }) => {
  const [password, setPassword] = React.useState("");
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState("");
  const valid = password.length >= 8;

  const submit = async (e) => {
    e.preventDefault();
    if (!valid || loading) return;
    setLoading(true); setError("");
    try { await onSave(password); }
    catch (err) { setError(err.message || "Something went wrong. Try again."); setLoading(false); }
  };

  const field = { padding: "14px 16px", background: "var(--card)", border: "1px solid var(--border)", borderRadius: 14 };
  const input = { marginTop: 6, width: "100%", background: "transparent", border: "none", outline: "none", color: "var(--text)", fontSize: fs(16), fontFamily: "var(--f-display)", padding: 0 };
  const label = { fontSize: fs(12), color: "var(--text-2)", letterSpacing: "0.16em" };

  return (
    <div className="phone-body" style={{ display: "flex", flexDirection: "column" }}>
      <form onSubmit={submit} style={{ flex: 1, display: "flex", flexDirection: "column", padding: "52px 28px 28px" }}>
        <div className="eyebrow" style={{ marginBottom: 14 }}>RESET PASSWORD</div>
        <h2 style={{ fontSize: fs(32), fontWeight: 600, letterSpacing: "-0.02em", margin: 0, lineHeight: 1.05 }}>New password.</h2>
        <p style={{ color: "var(--text-2)", margin: "12px 0 24px", fontSize: fs(14) }}>
          Choose a new password{email ? <> for <span style={{ color: "var(--text)" }}>{email}</span></> : null}.
        </p>
        {/* Hidden username field so password managers save the new password against the right account */}
        <input type="email" autoComplete="username" value={email || ""} readOnly hidden/>
        <div style={field}>
          <label htmlFor="np-pass" className="mono up" style={label}>NEW PASSWORD</label>
          <input id="np-pass" type="password" autoComplete="new-password" aria-describedby="np-pass-hint" autoFocus
            value={password} onChange={(e) => setPassword(e.target.value)} style={input}/>
        </div>
        <span id="np-pass-hint" style={{ fontSize: fs(12), color: "var(--text-3)", marginTop: 10 }}>At least 8 characters</span>
        {error && (
          <div role="alert" style={{ fontSize: fs(12), marginTop: 14, padding: "10px 12px", borderRadius: 10, lineHeight: 1.5, color: "var(--danger)", border: "1px solid var(--danger)" }}>{error}</div>
        )}
        <div style={{ flex: 1, minHeight: 20 }}/>
        <button type="submit" className="btn btn-primary btn-block" disabled={!valid || loading} style={{ opacity: valid ? 1 : 0.4 }}>
          {loading ? "Saving…" : <>Save new password <Icon name="chevron" size={18} stroke={2}/></>}
        </button>
        <button type="button" className="btn btn-ghost btn-block" onClick={onSkip} style={{ minHeight: 48, height: "auto", fontSize: fs(14), marginTop: 12 }}>
          Not now
        </button>
      </form>
    </div>
  );
};

// needsProfile: signed in, but no plan saved yet → run the steps and save the plan, skipping sign-up
const Onboarding = ({ needsProfile = false, onProfileCreated }) => {
  const [screen, setScreen] = React.useState("steps"); // steps | signup | signin
  const [step, setStep] = React.useState(needsProfile ? 1 : 0);
  // Weight fields are typed in the chosen units; everything is stored in lb and cm
  const [units, setUnits] = React.useState("metric");
  const [weight, setWeight] = React.useState("80");
  const [height, setHeight] = React.useState("180");
  const [ft, setFt] = React.useState("5");
  const [inch, setInch] = React.useState("11");
  const [level, setLevel] = React.useState("very");
  const [goal, setGoal] = React.useState("muscle");
  const [target, setTarget] = React.useState("72");

  const weightLb = toLb(weight, units);
  const heightCm = units === "metric" ? +height : ftInToCm(ft, inch);
  const targetLb = toLb(target, units);
  const switchUnits = (u) => {
    if (u === units) return;
    if (weight !== "") setWeight(String(lbTo(weightLb, u)));
    if (target !== "") setTarget(String(lbTo(targetLb, u)));
    if (u === "imperial") { const [f, i] = cmToFtIn(heightCm); setFt(String(f)); setInch(String(i)); }
    else setHeight(String(heightCm));
    setUnits(u);
  };

  const targets = calcTargets({ weightLb, heightCm, level, goal });

  const isFat = goal === "fat";
  const n = isFat ? 1 : 0; // extra step offset when fat loss is picked

  const screensLen = 4 + n;
  const next = () => setStep(s => Math.min(s + 1, screensLen - 1));
  const back = () => setStep(s => Math.max(s - 1, needsProfile ? 1 : 0));

  const plan = () => ({
    goal, level, units, weight: weightLb, startWeight: weightLb, heightCm,
    weightLog: [{ day: isoDay(new Date()), lb: weightLb }],
    calorieGoal: targets.calories, pGoal: targets.protein, cGoal: targets.carbs, fGoal: targets.fat,
    targetWeight: isFat ? targetLb : null,
  });

  const finishPlan = () => {
    if (needsProfile) onProfileCreated(plan());
    else setScreen("signup");
  };

  const signUp = async ({ name, email, password }) => {
    const res = await api.signUp({ email, password, profile: { ...plan(), name } });
    if (res.needsConfirmation) {
      setScreen("signin");
      return { notice: "Check your inbox to confirm your email, then sign in here." };
    }
  };
  const signIn = ({ email, password }) => api.signIn({ email, password });

  const screens = [
    <StepWelcome key="0" onNext={next} onSignIn={() => setScreen("signin")}/>,
    <StepBody key="1" units={units} onUnits={switchUnits} weight={weight} onWeight={setWeight}
              height={height} onHeight={setHeight} ft={ft} onFt={setFt} inch={inch} onInch={setInch}
              level={level} onLevel={setLevel} onNext={next}/>,
    <StepGoal key="2" value={goal} onChange={setGoal} onNext={next} units={units}/>,
    ...(isFat ? [<StepTarget key="3t" units={units} weight={weight} target={target} onTarget={setTarget} onNext={next}/>] : []),
    <StepPlan key="3" targets={targets} num={4 + n} onNext={finishPlan} units={units}/>,
  ];

  if (screen !== "steps") {
    const signUpMode = screen === "signup";
    return (
      <>
        <StatusBar/>
        <AuthForm key={screen} mode={screen}
          onBack={() => setScreen("steps")}
          onSubmit={signUpMode ? signUp : signIn}
          onSwitch={() => { if (signUpMode) setScreen("signin"); else { setScreen("steps"); setStep(1); } }}/>
      </>
    );
  }

  return (
    <>
      <StatusBar/>
      <OnboardingShell step={step} total={screens.length} onBack={back}>
        {screens[step]}
      </OnboardingShell>
    </>
  );
};

export { ACTIVITY_LEVELS, OnboardingShell, StepWelcome, StepBody, NumField, GoalCard, StepGoal, StepTarget, HEALTHY_DEFICIT, HEALTHY_LB_PER_WEEK, fatLossTimeline, calcTargets, CalcAccordion, StepPlan, MacroPill, AuthForm, NewPasswordForm, Onboarding };
