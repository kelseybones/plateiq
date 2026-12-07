import React from "react";
import { fs } from "./type.js";
import { Icon } from "./icons.jsx";
import { haptic } from "./native.js";
import { ACTIVITY_LEVELS, calcTargets, fatLossTimeline } from "./onboarding.jsx";
import { isLocalMode } from "./data.js";
// Settings / Profile screen. Every row opens an editor; saves go through onUpdate (server first).
// Weights are stored in lb and heights in cm; `units` only changes how they're shown and typed.

import { weightUnit, toDisplayWeight, fromDisplayWeight, fmtWeight, cmToFtIn, ftInToCm, fmtHeight, healthyPace, shortPace } from "./units.js";
import { withWeight } from "./data.js";
import { PRIVACY_POLICY_URL } from "./links.js";

const GOALS = [
  { id: "muscle", title: "Muscle gain", sub: "SURPLUS · +10%" },
  { id: "fat",    title: "Fat loss",    sub: "DEFICIT" },
  { id: "maint",  title: "Maintenance", sub: "RECOMP · TDEE" },
];
const goalLabel = (g) => (GOALS.find(x => x.id === g) || GOALS[2]).title;
const levelOf = (id) => ACTIVITY_LEVELS.find(l => l.id === id);

// Recommended daily targets for a profile (same maths as onboarding)
const recommended = (p) => {
  const t = calcTargets({ weightLb: p.weight, heightCm: p.heightCm, level: p.level, goal: p.goal });
  return { calorieGoal: t.calories, pGoal: t.protein, cGoal: t.carbs, fGoal: t.fat };
};
const macroKcal = (p, c, f) => Math.round((+p || 0) * 4 + (+c || 0) * 4 + (+f || 0) * 9);

const Settings = ({ data, onUpdate, onSignOut, onDeleteAccount, onChangeEmail }) => {
  const [edit, setEdit] = React.useState(null);
  const units = data.units || "imperial";
  const close = () => setEdit(null);
  // Save a change; close the editor once it's stored
  const saveAndClose = async (changes) => { if (await onUpdate({ ...data, ...changes })) close(); };

  const editors = {
    name: () => <NameEditor data={data} onBack={close} onSave={saveAndClose}/>,
    goal: () => <GoalEditor data={data} units={units} onBack={close} onSave={saveAndClose}/>,
    targets: () => <TargetsEditor data={data} onBack={close} onSave={saveAndClose}/>,
    targetWeight: () => <TargetWeightEditor data={data} units={units} onBack={close} onSave={saveAndClose}/>,
    weight: () => <WeightEditor data={data} units={units} onBack={close} onSave={saveAndClose}/>,
    height: () => <HeightEditor data={data} units={units} onBack={close} onSave={saveAndClose}/>,
    level: () => <ActivityEditor data={data} onBack={close} onSave={saveAndClose}/>,
    bodyFat: () => <BodyFatEditor data={data} onBack={close} onSave={saveAndClose}/>,
    email: () => <EmailEditor data={data} onBack={close} onChangeEmail={onChangeEmail}/>,
    delete: () => <DeleteAccount data={data} onBack={close} onDelete={onDeleteAccount}/>,
  };
  if (edit && editors[edit]) return editors[edit]();

  const totalKcal = macroKcal(data.pGoal, data.cGoal, data.fGoal) || 1;
  const pct = (g, per) => Math.round(((+g || 0) * per / totalKcal) * 100);
  const pP = pct(data.pGoal, 4), pC = pct(data.cGoal, 4), pF = Math.max(0, 100 - pP - pct(data.cGoal, 4));
  const level = levelOf(data.level);

  return (
    <div style={{ padding: "0 0 110px" }}>
      <div style={{ padding: "10px 24px 14px" }}>
        <div className="mono up" style={{ fontSize: fs(12), color: "var(--text-3)", letterSpacing: "0.16em" }}>PROFILE</div>
        <h1 style={{ fontSize: fs(28), fontWeight: 600, letterSpacing: "-0.02em", margin: "6px 0 0", lineHeight: 1.1 }}>Settings</h1>
      </div>

      {/* Profile card */}
      <div style={{ padding: "0 20px 16px" }}>
        <div className="card" style={{ padding: "20px 22px", display: "flex", alignItems: "center", gap: 16 }}>
          <div aria-hidden="true" style={{
            width: 56, height: 56, borderRadius: 16, flex: "none",
            background: "var(--accent)", color: "var(--accent-ink)",
            display: "flex", alignItems: "center", justifyContent: "center",
            fontFamily: "var(--f-display)", fontSize: fs(22), fontWeight: 700,
          }}>{data.initials}</div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: fs(17), fontWeight: 600, letterSpacing: "-0.01em" }}>{data.name}</div>
            <div className="mono" style={{ fontSize: fs(12), color: "var(--text-3)", marginTop: 3, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              {data.email} · Member since {data.since}
            </div>
          </div>
          <button type="button" aria-label="Edit name" onClick={() => setEdit("name")} style={{ width: 36, height: 36, borderRadius: 10, background: "var(--card-2)", color: "var(--text)", display: "flex", alignItems: "center", justifyContent: "center", flex: "none" }}>
            <Icon name="edit" size={16}/>
          </button>
        </div>
      </div>

      {/* Goals section */}
      <SettingSection title="Goals">
        <SettingRow icon="target" label="Goal type" value={goalLabel(data.goal)} chevron onClick={() => setEdit("goal")}/>
        <SettingRow icon="flame" label="Daily calories" value={`${(+data.calorieGoal || 0).toLocaleString()} kcal`} chevron
          last={data.goal !== "fat"} onClick={() => setEdit("targets")}/>
        {data.goal === "fat" && (
          <SettingRow icon="scale" label="Goal weight" value={`${fmtWeight(data.weight, units)} → ${fmtWeight(data.targetWeight, units)}`} chevron last
            onClick={() => setEdit("targetWeight")}/>
        )}
      </SettingSection>

      {/* Macro split */}
      <div style={{ padding: "0 20px 16px" }}>
        <div className="row between" style={{ padding: "0 4px 10px" }}>
          <span className="section-title">Macro split</span>
          <button type="button" onClick={() => setEdit("targets")} aria-label="Edit macro split" className="mono" style={{ fontSize: fs(12), color: "var(--accent)", letterSpacing: "0.08em", textTransform: "uppercase", fontWeight: 600 }}>EDIT</button>
        </div>
        <div className="card" style={{ padding: "18px 20px" }}>
          <div className="row" style={{ gap: 10, marginBottom: 14 }}>
            <SplitPill label="P" pct={pP} grams={data.pGoal} color="var(--m-protein)"/>
            <SplitPill label="C" pct={pC} grams={data.cGoal} color="var(--m-carbs)"/>
            <SplitPill label="F" pct={pF} grams={data.fGoal} color="var(--m-fat)"/>
          </div>
          <div style={{ height: 8, borderRadius: 4, overflow: "hidden", display: "flex", border: "1px solid var(--border)" }}>
            <div style={{ width: `${pP}%`, background: "var(--m-protein)" }}/>
            <div style={{ width: `${pC}%`, background: "var(--m-carbs)" }}/>
            <div style={{ width: `${pF}%`, background: "var(--m-fat)" }}/>
          </div>
        </div>
      </div>

      {/* Body stats */}
      <SettingSection title="Body stats">
        <SettingRow icon="scale" label="Weight" value={fmtWeight(data.weight, units)} chevron onClick={() => setEdit("weight")}/>
        <SettingRow icon="ruler" label="Height" value={fmtHeight(data.heightCm, units)} chevron onClick={() => setEdit("height")}/>
        <SettingRow icon="bolt" label="Activity level" value={level ? level.title : "—"} chevron onClick={() => setEdit("level")}/>
        <SettingRow icon="trend" label="Body fat %" value={data.bodyFat ? `${data.bodyFat}%` : "Not set"} chevron last onClick={() => setEdit("bodyFat")}/>
      </SettingSection>

      {/* Preferences */}
      <SettingSection title="Preferences">
        <SettingRow icon="ruler" label="Units" last>
          <SegToggle label="Units" value={units} onChange={(u) => u !== units && onUpdate({ ...data, units: u })}
            options={[["metric", "kg · cm"], ["imperial", "lb · ft"]]}/>
        </SettingRow>
      </SettingSection>

      <SettingSection title="Account">
        {onChangeEmail && (
          <SettingRow icon="mail" label="Email" value={data.pendingEmail ? "Confirm in inbox" : data.email} chevron onClick={() => setEdit("email")}/>
        )}
        {PRIVACY_POLICY_URL && (
          <SettingRow icon="shield" label="Privacy policy" chevron onClick={() => window.open(PRIVACY_POLICY_URL, "_blank")}/>
        )}
        <SettingRow icon="logout" label="Sign out" onClick={onSignOut}/>
        <SettingRow icon="trash" label="Delete account" danger last chevron onClick={() => setEdit("delete")}/>
      </SettingSection>

      <div style={{ padding: "16px 24px 0", textAlign: "center" }}>
        <div className="mono" style={{ fontSize: fs(12), color: "var(--text-3)", letterSpacing: "0.16em" }}>PLATEIQ · v1.0.4</div>
      </div>
    </div>
  );
};

// ---------- Editors ----------

// Shared shell: back button, title, content and a Save button that waits for the save to finish
const EditScreen = ({ title, onBack, children, onSave, valid = true, saveLabel = "Save", danger }) => {
  const [saving, setSaving] = React.useState(false);
  const submit = async (e) => {
    e.preventDefault();
    if (!valid || saving) return;
    setSaving(true);
    try { await onSave(); } finally { setSaving(false); }
  };
  const enabled = valid && !saving;
  return (
    <form onSubmit={submit} style={{ padding: "0 0 110px" }}>
      <div style={{ padding: "10px 20px 14px", display: "flex", alignItems: "center", gap: 12 }}>
        <button type="button" aria-label="Back" onClick={onBack} style={{ width: 36, height: 36, display: "flex", alignItems: "center", justifyContent: "center", borderRadius: 10, color: "var(--text-2)" }}>
          <Icon name="back" size={20}/>
        </button>
        <h1 style={{ fontSize: fs(18), fontWeight: 600, letterSpacing: "-0.01em", flex: 1, margin: 0 }}>{title}</h1>
      </div>
      <div style={{ padding: "8px 24px 0" }}>
        {children}
        <button type="submit" className="btn btn-primary btn-block" disabled={!enabled}
          style={{ marginTop: 22, opacity: enabled ? 1 : 0.4, ...(danger ? { background: "var(--danger)", color: "#fff" } : null) }}>
          {saving ? "Saving…" : saveLabel}
        </button>
      </div>
    </form>
  );
};

const Field = ({ id, label, unit, value, onChange, decimals = 1, maxLen = 4, hint }) => (
  <div className="card" style={{ padding: "14px 18px", flex: 1 }}>
    <label htmlFor={id} className="mono up" style={{ fontSize: fs(12), color: "var(--text-3)", letterSpacing: "0.16em" }}>{label}</label>
    <div style={{ display: "flex", alignItems: "baseline", gap: 6, marginTop: 6 }}>
      <input id={id} value={value} inputMode={decimals ? "decimal" : "numeric"} autoComplete="off"
        onChange={(e) => {
          if (!decimals) return onChange(e.target.value.replace(/\D/g, "").slice(0, maxLen));
          const [i, ...rest] = e.target.value.replace(/[^\d.]/g, "").split(".");
          onChange(rest.length ? `${i.slice(0, maxLen)}.${rest.join("").slice(0, decimals)}` : i.slice(0, maxLen));
        }}
        className="mono"
        style={{ fontSize: fs(30), fontWeight: 600, letterSpacing: "-0.03em", background: "transparent", border: "none", outline: "none", color: "var(--text)", width: "100%", padding: 0, minWidth: 0, caretColor: "var(--accent)" }}/>
      {unit && <span className="mono up" style={{ fontSize: fs(12), color: "var(--text-3)", letterSpacing: "0.14em" }}>{unit}</span>}
    </div>
    {hint && <div style={{ fontSize: fs(13), color: "var(--text-3)", marginTop: 6 }}>{hint}</div>}
  </div>
);

const Note = ({ children, tone }) => (
  <p style={{ fontSize: fs(13), lineHeight: 1.5, color: tone === "warn" ? "var(--danger)" : "var(--text-2)", margin: "14px 4px 0" }}>{children}</p>
);

// Shows what the daily targets become after a change, with a switch to keep the current ones
const RecalcNote = ({ before, after, apply, onApply }) => {
  if (!after || ["calorieGoal", "pGoal", "cGoal", "fGoal"].every(k => +before[k] === +after[k])) return null;
  return (
    <div className="card" style={{ padding: "14px 18px", marginTop: 14 }}>
      <label style={{ display: "flex", alignItems: "center", gap: 12, cursor: "pointer" }}>
        <input type="checkbox" checked={apply} onChange={(e) => onApply(e.target.checked)}
          style={{ width: 18, height: 18, accentColor: "var(--accent)", flex: "none" }}/>
        <span style={{ flex: 1, fontSize: fs(14), fontWeight: 500 }}>Update my daily targets</span>
      </label>
      <div className="mono" style={{ fontSize: fs(12), color: "var(--text-2)", marginTop: 8, letterSpacing: "0.04em", lineHeight: 1.6 }}>
        {(+before.calorieGoal).toLocaleString()} → <span style={{ color: apply ? "var(--accent)" : "var(--text-2)" }}>{(+after.calorieGoal).toLocaleString()} KCAL</span>
        {" · "}P {after.pGoal}g · C {after.cGoal}g · F {after.fGoal}g
      </div>
    </div>
  );
};

const NameEditor = ({ data, onBack, onSave }) => {
  const [name, setName] = React.useState(data.name || "");
  return (
    <EditScreen title="Your name" onBack={onBack} valid={name.trim().length > 0} onSave={() => onSave({ name: name.trim() })}>
      <div className="card" style={{ padding: "14px 18px" }}>
        <label htmlFor="name-input" className="mono up" style={{ fontSize: fs(12), color: "var(--text-3)", letterSpacing: "0.16em" }}>NAME</label>
        <input id="name-input" value={name} onChange={(e) => setName(e.target.value.slice(0, 60))} autoComplete="name"
          style={{ marginTop: 6, fontSize: fs(20), fontWeight: 500, background: "transparent", border: "none", outline: "none", color: "var(--text)", width: "100%", fontFamily: "var(--f-display)", padding: 0 }}/>
      </div>
    </EditScreen>
  );
};

const looksLikeEmail = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e.trim());

// Change sign-in email. With Supabase the change waits until the confirmation link is opened.
const EmailEditor = ({ data, onBack, onChangeEmail }) => {
  const [email, setEmail] = React.useState("");
  const [sentTo, setSentTo] = React.useState(data.pendingEmail || null);
  const same = email.trim().toLowerCase() === (data.email || "").toLowerCase();
  const save = async () => {
    const result = await onChangeEmail(email.trim());
    if (!result) return;
    if (result.needsConfirmation) { setSentTo(email.trim()); setEmail(""); }
    else onBack();
  };
  return (
    <EditScreen title="Email" onBack={onBack} valid={looksLikeEmail(email) && !same} saveLabel="Change email" onSave={save}>
      <div className="card" style={{ padding: "14px 18px", marginBottom: 12 }}>
        <div className="mono up" style={{ fontSize: fs(12), color: "var(--text-3)", letterSpacing: "0.16em" }}>CURRENT</div>
        <div style={{ marginTop: 6, fontSize: fs(16), overflow: "hidden", textOverflow: "ellipsis" }}>{data.email}</div>
      </div>
      <div className="card" style={{ padding: "14px 18px" }}>
        <label htmlFor="email-input" className="mono up" style={{ fontSize: fs(12), color: "var(--text-3)", letterSpacing: "0.16em" }}>NEW EMAIL</label>
        <input id="email-input" type="email" value={email} onChange={(e) => setEmail(e.target.value.slice(0, 254))}
          autoComplete="email" autoCapitalize="none" autoCorrect="off" spellCheck={false} inputMode="email"
          style={{ marginTop: 6, fontSize: fs(18), fontWeight: 500, background: "transparent", border: "none", outline: "none", color: "var(--text)", width: "100%", fontFamily: "var(--f-display)", padding: 0 }}/>
      </div>
      {same && <Note tone="warn">That's already your email.</Note>}
      {sentTo ? (
        <Note>We've sent a confirmation link to <strong>{sentTo}</strong>. Open it to finish the change. You may also get a link at your current address that needs opening too. Until then, keep signing in with {data.email}.</Note>
      ) : (
        <Note>We'll email a link to confirm the new address. Your email only changes once you open it.</Note>
      )}
    </EditScreen>
  );
};

const GoalEditor = ({ data, units, onBack, onSave }) => {
  const [goal, setGoal] = React.useState(data.goal || "maint");
  const [apply, setApply] = React.useState(true);
  const defaultTarget = data.targetWeight || (data.weight ? data.weight - 10 : "");
  const [target, setTarget] = React.useState(toDisplayWeight(defaultTarget, units));
  const targetLb = fromDisplayWeight(target, units);
  const targetOk = goal !== "fat" || (targetLb > 0 && targetLb < +data.weight);
  const after = recommended({ ...data, goal });
  return (
    <EditScreen title="Goal type" onBack={onBack} valid={targetOk}
      onSave={() => onSave({ goal, ...(goal === "fat" ? { targetWeight: targetLb } : {}), ...(apply ? after : {}) })}>
      <div role="radiogroup" aria-label="Goal type" className="col gap-8">
        {GOALS.map(g => (
          <OptionButton key={g.id} selected={goal === g.id} onClick={() => setGoal(g.id)} title={g.title} sub={g.id === "fat" ? `${g.sub} · ${shortPace(units)}` : g.sub}/>
        ))}
      </div>
      {goal === "fat" && (
        <div style={{ marginTop: 14 }}>
          <Field id="goal-target" label="GOAL WEIGHT" unit={weightUnit(units)} value={target} onChange={setTarget}
            hint={`You're at ${fmtWeight(data.weight, units)} now`}/>
          {!targetOk && target !== "" && <Note tone="warn">Your goal weight needs to be below your current weight.</Note>}
        </div>
      )}
      <RecalcNote before={data} after={after} apply={apply} onApply={setApply}/>
    </EditScreen>
  );
};

const TargetsEditor = ({ data, onBack, onSave }) => {
  const [p, setP] = React.useState(String(data.pGoal ?? ""));
  const [c, setC] = React.useState(String(data.cGoal ?? ""));
  const [f, setF] = React.useState(String(data.fGoal ?? ""));
  const kcal = macroKcal(p, c, f);
  const rec = recommended(data);
  const valid = kcal >= 800 && kcal <= 8000;
  const useRecommended = () => { setP(String(rec.pGoal)); setC(String(rec.cGoal)); setF(String(rec.fGoal)); };
  return (
    <EditScreen title="Daily calories & macros" onBack={onBack} valid={valid}
      onSave={() => onSave({ pGoal: +p || 0, cGoal: +c || 0, fGoal: +f || 0, calorieGoal: kcal })}>
      <div className="card" style={{ padding: "20px 22px", textAlign: "center" }}>
        <div className="mono up" style={{ fontSize: fs(12), color: "var(--text-3)", letterSpacing: "0.16em" }}>DAILY CALORIES</div>
        <div className="mono" aria-live="polite" style={{ fontSize: fs(44), fontWeight: 600, letterSpacing: "-0.04em", color: "var(--accent)", marginTop: 6, lineHeight: 1 }}>
          {kcal.toLocaleString()}
        </div>
        <div style={{ fontSize: fs(13), color: "var(--text-3)", marginTop: 8 }}>
          Worked out from your macros · recommended {rec.calorieGoal.toLocaleString()}
        </div>
      </div>
      <div className="row gap-10 adapt-stack-l" style={{ marginTop: 12 }}>
        <Field id="t-p" label="PROTEIN" unit="g" value={p} onChange={setP} decimals={0}/>
        <Field id="t-c" label="CARBS" unit="g" value={c} onChange={setC} decimals={0}/>
        <Field id="t-f" label="FAT" unit="g" value={f} onChange={setF} decimals={0}/>
      </div>
      {!valid && <Note tone="warn">That adds up to {kcal.toLocaleString()} kcal. Daily calories need to be between 800 and 8,000.</Note>}
      <Note>Protein and carbs have 4 kcal per gram, fat has 9. Change the grams and your daily calories update to match.</Note>
      <button type="button" onClick={useRecommended} className="mono"
        style={{ marginTop: 14, fontSize: fs(12), color: "var(--accent)", letterSpacing: "0.08em", textTransform: "uppercase", fontWeight: 600, padding: "6px 4px" }}>
        Use recommended
      </button>
    </EditScreen>
  );
};

const TargetWeightEditor = ({ data, units, onBack, onSave }) => {
  const [target, setTarget] = React.useState(toDisplayWeight(data.targetWeight, units));
  const lb = fromDisplayWeight(target, units);
  const valid = lb > 0 && lb < +data.weight;
  const timeline = valid ? fatLossTimeline(data.weight, lb) : null;
  return (
    <EditScreen title="Goal weight" onBack={onBack} valid={valid} onSave={() => onSave({ targetWeight: lb })}>
      <Field id="target-weight" label="GOAL WEIGHT" unit={weightUnit(units)} value={target} onChange={setTarget}
        hint={`You're at ${fmtWeight(data.weight, units)} now`}/>
      {timeline && <Note>At a steady, healthy pace ({healthyPace(units)}), you'd reach it around {timeline.date}.</Note>}
      {!valid && target !== "" && <Note tone="warn">Your goal weight needs to be below your current weight.</Note>}
    </EditScreen>
  );
};

const WeightEditor = ({ data, units, onBack, onSave }) => {
  const [w, setW] = React.useState(toDisplayWeight(data.weight, units));
  const [apply, setApply] = React.useState(true);
  const lb = fromDisplayWeight(w, units);
  const valid = lb >= 60 && lb <= 600;
  const after = valid ? recommended({ ...data, weight: lb }) : null;
  return (
    <EditScreen title="Weight" onBack={onBack} valid={valid} onSave={() => onSave({ ...withWeight(data, lb), ...(apply && after ? after : {}) })}>
      <Field id="weight-input" label="CURRENT WEIGHT" unit={weightUnit(units)} value={w} onChange={setW}/>
      {!valid && w !== "" && <Note tone="warn">Enter a weight between {fmtWeight(60, units)} and {fmtWeight(600, units)}.</Note>}
      <RecalcNote before={data} after={after} apply={apply} onApply={setApply}/>
    </EditScreen>
  );
};

const HeightEditor = ({ data, units, onBack, onSave }) => {
  const [cm, setCm] = React.useState(String(Math.round(data.heightCm || "")));
  const [ftIn] = React.useState(() => cmToFtIn(data.heightCm || 0));
  const [ft, setFt] = React.useState(String(ftIn[0] || ""));
  const [inch, setInch] = React.useState(String(ftIn[1] ?? ""));
  const [apply, setApply] = React.useState(true);
  const heightCm = units === "metric" ? +cm : ftInToCm(ft, inch);
  const valid = heightCm >= 100 && heightCm <= 230 && (units === "metric" || +inch < 12);
  const after = valid ? recommended({ ...data, heightCm }) : null;
  return (
    <EditScreen title="Height" onBack={onBack} valid={valid} onSave={() => onSave({ heightCm, ...(apply && after ? after : {}) })}>
      {units === "metric" ? (
        <Field id="height-cm" label="HEIGHT" unit="cm" value={cm} onChange={setCm} decimals={0} maxLen={3}/>
      ) : (
        <div className="row gap-10">
          <Field id="height-ft" label="FEET" unit="ft" value={ft} onChange={setFt} decimals={0} maxLen={1}/>
          <Field id="height-in" label="INCHES" unit="in" value={inch} onChange={setInch} decimals={0} maxLen={2}/>
        </div>
      )}
      {!valid && <Note tone="warn">Enter a height between {fmtHeight(100, units)} and {fmtHeight(230, units)}.</Note>}
      <RecalcNote before={data} after={after} apply={apply} onApply={setApply}/>
    </EditScreen>
  );
};

const ActivityEditor = ({ data, onBack, onSave }) => {
  const [level, setLevel] = React.useState(data.level || "moderate");
  const [apply, setApply] = React.useState(true);
  const after = recommended({ ...data, level });
  return (
    <EditScreen title="Activity level" onBack={onBack} onSave={() => onSave({ level, ...(apply ? after : {}) })}>
      <div role="radiogroup" aria-label="Activity level" className="col gap-8">
        {ACTIVITY_LEVELS.map(l => (
          <OptionButton key={l.id} selected={level === l.id} onClick={() => setLevel(l.id)} title={l.title} sub={l.sub}/>
        ))}
      </div>
      <RecalcNote before={data} after={after} apply={apply} onApply={setApply}/>
    </EditScreen>
  );
};

const BodyFatEditor = ({ data, onBack, onSave }) => {
  const [bf, setBf] = React.useState(data.bodyFat ? String(data.bodyFat) : "");
  const valid = bf === "" || (+bf >= 3 && +bf <= 60);
  return (
    <EditScreen title="Body fat %" onBack={onBack} valid={valid} onSave={() => onSave({ bodyFat: bf === "" ? null : +bf })}>
      <Field id="bodyfat-input" label="BODY FAT" unit="%" value={bf} onChange={setBf} maxLen={2}/>
      {!valid && <Note tone="warn">Enter a number between 3 and 60, or leave it empty.</Note>}
      <Note>Optional. It's just for your own tracking and doesn't change your targets. Leave it empty to clear it.</Note>
    </EditScreen>
  );
};

const DeleteAccount = ({ data, onBack, onDelete }) => {
  const [typed, setTyped] = React.useState("");
  const valid = typed.trim().toUpperCase() === "DELETE";
  return (
    <EditScreen title="Delete account" onBack={onBack} valid={valid} danger saveLabel="Delete my account" onSave={onDelete}>
      <div className="card" style={{ padding: "18px 20px" }}>
        <p style={{ margin: 0, fontSize: fs(15), fontWeight: 600 }}>This can't be undone.</p>
        <p style={{ margin: "10px 0 0", fontSize: fs(13), lineHeight: 1.55, color: "var(--text-2)" }}>
          Your account ({data.email}), your plan and every food you've logged will be permanently deleted
          {isLocalMode ? " from this browser" : ""}. You'll be signed out straight away.
        </p>
      </div>
      <div className="card" style={{ padding: "14px 18px", marginTop: 12 }}>
        <label htmlFor="delete-confirm" className="mono up" style={{ fontSize: fs(12), color: "var(--text-3)", letterSpacing: "0.16em" }}>TYPE "DELETE" TO CONFIRM</label>
        <input id="delete-confirm" value={typed} onChange={(e) => setTyped(e.target.value.slice(0, 10))} autoComplete="off" autoCapitalize="characters"
          className="mono"
          style={{ marginTop: 6, fontSize: fs(20), fontWeight: 600, letterSpacing: "0.08em", background: "transparent", border: "none", outline: "none", color: "var(--text)", width: "100%", padding: 0 }}/>
      </div>
    </EditScreen>
  );
};

const OptionButton = ({ selected, onClick, title, sub }) => (
  <button type="button" role="radio" aria-checked={selected} onClick={(e) => { if (!selected) haptic.select(); onClick?.(e); }}
    style={{
      padding: "14px 18px", borderRadius: 14, textAlign: "left", width: "100%",
      background: selected ? "var(--accent)" : "var(--card)",
      color: selected ? "var(--accent-ink)" : "var(--text)",
      border: `1px solid ${selected ? "var(--accent)" : "var(--border)"}`,
      display: "flex", alignItems: "center", gap: 12,
    }}>
    <div style={{ flex: 1 }}>
      <div style={{ fontSize: fs(14), fontWeight: 600 }}>{title}</div>
      <div className="mono" style={{ fontSize: fs(12), color: selected ? "inherit" : "var(--text-3)", opacity: selected ? 0.75 : 1, marginTop: 3, letterSpacing: "0.06em" }}>{sub}</div>
    </div>
    {selected && <Icon name="check" size={18} stroke={2.25}/>}
  </button>
);

// ---------- Rows and controls ----------

const SettingSection = ({ title, children }) => (
  <div style={{ padding: "0 20px 16px" }}>
    <div className="row between" style={{ padding: "0 4px 10px" }}>
      <span className="section-title">{title}</span>
    </div>
    <div className="card" style={{ padding: "0 18px" }}>{children}</div>
  </div>
);

const SettingRow = ({ icon, label, value, chevron, danger, last, onClick, children }) => {
  const Tag = onClick ? "button" : "div";
  return (
  <Tag type={onClick ? "button" : undefined} onClick={onClick} className="adapt-row" style={{
    padding: "14px 0", display: "flex", alignItems: "center", gap: 14, width: "100%", textAlign: "left",
    borderBottom: last ? "none" : "1px solid var(--border)",
  }}>
    <div style={{
      width: 32, height: 32, borderRadius: 8,
      background: "var(--card-2)", color: danger ? "var(--danger)" : "var(--text-2)",
      display: "flex", alignItems: "center", justifyContent: "center", flex: "none",
    }}>
      <Icon name={icon} size={15}/>
    </div>
    <span style={{ flex: 1, fontSize: fs(14), fontWeight: 500, color: danger ? "var(--danger)" : "var(--text)" }}>{label}</span>
    {value && <span className="mono adapt-value" style={{ fontSize: fs(12), color: "var(--text-2)", textAlign: "right", minWidth: 0, maxWidth: "55%", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{value}</span>}
    {children}
    {chevron && <span className="adapt-chevron" style={{ display: "flex" }}><Icon name="chevron" size={16} stroke={1.75}/></span>}
  </Tag>
  );
};

const Toggle = ({ value, onChange, label }) => (
  <button type="button" role="switch" aria-checked={value} aria-label={label} onClick={() => { haptic.select(); onChange(!value); }} style={{
    width: 51, height: 31, borderRadius: 999, padding: 2, flex: "none",
    background: value ? "var(--accent)" : "var(--border-2)", transition: "background 0.2s",
  }}>
    <div style={{
      width: 27, height: 27, borderRadius: 999,
      background: value ? "var(--accent-ink)" : "var(--shell)",
      transform: `translateX(${value ? 20 : 0}px)`, transition: "transform 0.2s",
    }}/>
  </button>
);

const SegToggle = ({ value, onChange, options, label }) => (
  <div role="radiogroup" aria-label={label} style={{ display: "flex", padding: 3, background: "var(--card-2)", borderRadius: 10 }}>
    {options.map(([id, text]) => (
      <button key={id} type="button" role="radio" aria-checked={value === id} onClick={() => { if (value !== id) haptic.select(); onChange(id); }} style={{
        padding: "6px 12px", borderRadius: 8, fontSize: fs(12), fontWeight: 600,
        background: value === id ? "var(--text)" : "transparent",
        color: value === id ? "var(--shell)" : "var(--text-2)",
        transition: "all 0.15s",
      }}>{text}</button>
    ))}
  </div>
);

const SplitPill = ({ label, pct, grams, color }) => (
  <div style={{ flex: 1, padding: "10px 12px", border: "1px solid var(--border)", borderRadius: 12 }}>
    <div className="row gap-6" style={{ alignItems: "center" }}>
      <div style={{ width: 8, height: 8, borderRadius: 2, background: color }}/>
      <span className="mono up" style={{ fontSize: fs(12), color: "var(--text-3)", letterSpacing: "0.14em" }}>{label}</span>
    </div>
    <div className="mono" style={{ fontSize: fs(18), fontWeight: 600, letterSpacing: "-0.02em", marginTop: 6 }}>{pct}%</div>
    <div className="mono" style={{ fontSize: fs(12), color: "var(--text-3)", marginTop: 2 }}>{grams}g</div>
  </div>
);

export { Settings, SettingSection, SettingRow, Toggle, SegToggle, SplitPill, Field, EditScreen, Note };
