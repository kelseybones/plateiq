import React from "react";
import { fs } from "./type.js";
import { Icon } from "./icons.jsx";
import { haptic } from "./native.js";
import { ProgressBar, Chip } from "./primitives.jsx";
import { dayFromOffset, dateFromOffset, withWeight } from "./data.js";
import { weightUnit, lbTo, toLb, toDisplayWeight, fmtWeight } from "./units.js";
import { EditScreen, Field, Note } from "./settings.jsx";
// Progress — everything here is worked out from the user's own logged meals (mealsByDay) and weigh-ins
// (profile.weightLog). Only the days loaded in the app count (the last 90, see HISTORY_DAYS in app.jsx).
// Sections can be reordered and hidden via "Edit sections"; the layout is saved to the profile.

const PROGRESS_SECTIONS = [
  { id: "kpis",         title: "Highlights",       sub: "Streak, on-target days, averages" },
  { id: "calories",     title: "Average calories", sub: "Daily intake chart" },
  { id: "weight",       title: "Weight",           sub: "Weight over time" },
  { id: "achievements", title: "Achievements",     sub: "Streaks and milestones" },
  { id: "week",         title: "This week",        sub: "Day-by-day summary" },
];

// ---------- Working things out ----------

const dayDate = (day) => new Date(`${day}T00:00:00`);
const shortDate = (day) => dayDate(day).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
const relDay = (day) => {
  const diff = Math.round((dateFromOffset(0) - dayDate(day)) / 864e5);
  return diff === 0 ? "Today" : diff === 1 ? "Yesterday" : diff < 7 ? `${diff} days ago` : shortDate(day);
};
// Day keys for the last n days, oldest first
const lastDays = (n) => Array.from({ length: n }, (_, i) => dayFromOffset(-(n - 1 - i)));

const totalsFor = (meals = []) => meals.reduce((a, m) => ({
  kcal: a.kcal + (+m.kcal || 0), protein: a.protein + (+m.p || 0), carbs: a.carbs + (+m.c || 0), fat: a.fat + (+m.f || 0),
}), { kcal: 0, protein: 0, carbs: 0, fat: 0 });

const withinRange = (kcal, goal) => goal > 0 && Math.abs(kcal - goal) / goal <= 0.1;

// Longest run of days meeting `ok`, the day a run first reached `target`, and the run ending today (or yesterday)
function runs(days, ok, target) {
  let run = 0, best = 0, reachedOn = null;
  for (const d of days) {
    run = ok(d) ? run + 1 : 0;
    best = Math.max(best, run);
    if (target && !reachedOn && run >= target) reachedOn = d.day;
  }
  let current = 0;
  const end = days.length && !ok(days[days.length - 1]) ? days.length - 2 : days.length - 1;
  for (let i = end; i >= 0 && ok(days[i]); i--) current++;
  return { best, current, reachedOn };
}

function buildStats(profile, mealsByDay) {
  const days = lastDays(90).map(day => {
    const meals = mealsByDay[day] || [];
    return { day, logged: meals.length > 0, ...totalsFor(meals) };
  });
  const goal = +profile.calorieGoal || 0;
  const pGoal = +profile.pGoal || 0;
  const last = (n) => days.slice(-n);
  const logged = (list) => list.filter(d => d.logged);
  const avg = (list, k) => (list.length ? Math.round(list.reduce((a, d) => a + d[k], 0) / list.length) : null);

  const last30 = logged(last(30));
  const last7 = logged(last(7));
  return {
    days, goal,
    streak: runs(days, d => d.logged),
    loggedLast30: last30.length,
    onTargetPct: last30.length ? Math.round((last30.filter(d => withinRange(d.kcal, goal)).length / last30.length) * 100) : null,
    avg7: avg(last7, "kcal"),
    avg,
    firstLogged: days.find(d => d.logged)?.day || null,
    protein: (target) => runs(days, d => d.logged && pGoal > 0 && d.protein >= pGoal * 0.95, target),
    onTarget: (target) => runs(days, d => d.logged && withinRange(d.kcal, goal), target),
    loggedRun: (target) => runs(days, d => d.logged, target),
  };
}

// ---------- Screen ----------

const Progress = ({ profile, mealsByDay = {}, onUpdate }) => {
  const stats = React.useMemo(() => buildStats(profile, mealsByDay), [profile, mealsByDay]);
  const units = profile.units || "imperial";
  const [weighIn, setWeighIn] = React.useState(false);

  const savedLayout = profile.progressLayout;
  const initialSections = () => {
    const saved = Array.isArray(savedLayout) ? savedLayout.filter(s => PROGRESS_SECTIONS.some(m => m.id === s.id)) : [];
    const missing = PROGRESS_SECTIONS.filter(m => !saved.some(s => s.id === m.id)).map(m => ({ id: m.id, visible: true }));
    return [...saved, ...missing];
  };
  const [editing, setEditing] = React.useState(false);
  const [sections, setSections] = React.useState(initialSections);
  const move = (i, d) => setSections(list => {
    const next = [...list]; const j = i + d;
    if (j < 0 || j >= next.length) return list;
    [next[i], next[j]] = [next[j], next[i]];
    return next;
  });
  const toggle = (id) => setSections(list => list.map(x => x.id === id ? { ...x, visible: !x.visible } : x));
  const finishEditing = () => {
    setEditing(false);
    if (JSON.stringify(sections) !== JSON.stringify(initialSections())) onUpdate && onUpdate({ ...profile, progressLayout: sections });
  };

  if (weighIn) {
    return <WeighIn profile={profile} units={units} onBack={() => setWeighIn(false)}
      onSave={async (lb) => { if (await onUpdate({ ...profile, ...withWeight(profile, lb) })) setWeighIn(false); }}/>;
  }

  const render = {
    kpis: () => <Highlights stats={stats} streak={profile.streak ?? stats.streak.current}/>,
    calories: () => <CaloriesCard stats={stats} profile={profile}/>,
    weight: () => <WeightCard profile={profile} units={units} onLogWeight={onUpdate ? () => setWeighIn(true) : null}/>,
    achievements: () => <Achievements stats={stats} profile={profile}/>,
    week: () => <ThisWeek stats={stats}/>,
  };

  return (
    <div style={{ padding: "0 0 110px" }}>
      <div style={{ padding: "10px 24px 14px" }}>
        <div className="mono up" style={{ fontSize: fs(12), color: "var(--text-3)", letterSpacing: "0.16em" }}>PERFORMANCE · TRENDS</div>
        <h1 style={{ fontSize: fs(28), fontWeight: 600, letterSpacing: "-0.02em", margin: "6px 0 0", lineHeight: 1.1 }}>Progress</h1>
      </div>

      {editing ? (
        <SectionEditor sections={sections} onMove={move} onToggle={toggle}/>
      ) : (
        sections.filter(x => x.visible).map(x => <React.Fragment key={x.id}>{render[x.id]()}</React.Fragment>)
      )}

      <div style={{ padding: "4px 20px 16px" }}>
        <button type="button" className={`btn btn-block ${editing ? "btn-primary" : "btn-ghost"}`}
          onClick={() => editing ? finishEditing() : setEditing(true)} style={{ minHeight: 48, height: "auto", fontSize: fs(14), gap: 8 }}>
          {editing ? <>Done</> : <><Icon name="edit" size={16}/> Edit sections</>}
        </button>
      </div>
    </div>
  );
};

// ---------- Highlights ----------

const Highlights = ({ stats, streak }) => {
  const best = stats.streak.best;
  const diff = stats.avg7 != null && stats.goal ? Math.round(((stats.avg7 - stats.goal) / stats.goal) * 100) : null;
  return (
    <div className="adapt-grid" style={{ padding: "0 20px 16px", display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
      <KpiCard label="STREAK" big={String(streak)} unit={streak === 1 ? "day" : "days"} icon="fire" highlight
        sub={streak === 0 ? "Log today to start one" : best > streak ? `Best: ${best} days` : "Your best yet"}/>
      <KpiCard label="ON TARGET" big={stats.onTargetPct == null ? "—" : String(stats.onTargetPct)} unit={stats.onTargetPct == null ? "" : "%"} icon="target"
        sub="Days within 10% of goal"/>
      <KpiCard label="AVG KCAL" big={stats.avg7 == null ? "—" : stats.avg7.toLocaleString()} unit={`/ ${stats.goal.toLocaleString()}`} icon="trend"
        sub={diff == null ? "Nothing logged this week" : diff === 0 ? "Right on goal · 7 days" : `${diff > 0 ? "+" : "−"}${Math.abs(diff)}% vs goal · 7 days`}/>
      <KpiCard label="LOGGED" big={String(stats.loggedLast30)} unit="/ 30" icon="check" sub="Days, last 30"/>
    </div>
  );
};

const KpiCard = ({ label, big, unit, sub, icon, highlight }) => (
  <div className="card" style={{ padding: "16px 16px", position: "relative" }}>
    <div className="row between">
      <span className="mono up" style={{ fontSize: fs(12), color: "var(--text-3)", letterSpacing: "0.14em" }}>{label}</span>
      <Icon name={icon} size={14}/>
    </div>
    <div style={{ display: "flex", alignItems: "baseline", gap: 3, marginTop: 10 }}>
      <span className="mono" style={{ fontSize: fs(28), fontWeight: 600, letterSpacing: "-0.03em", color: highlight ? "var(--accent)" : "var(--text)" }}>{big}</span>
      <span className="mono" style={{ fontSize: fs(12), color: "var(--text-3)", whiteSpace: "nowrap", letterSpacing: "-0.03em" }}>{unit}</span>
    </div>
    <div style={{ fontSize: fs(13), color: "var(--text-3)", marginTop: 4, lineHeight: 1.35 }}>{sub}</div>
  </div>
);

// ---------- Average calories / macros chart ----------

const RANGES = { "7d": 7, "30d": 30, "3m": 90 };
const METRICS = [["kcal", "Calories"], ["protein", "Protein"], ["carbs", "Carbs"], ["fat", "Fat"]];

const CaloriesCard = ({ stats, profile }) => {
  const [range, setRange] = React.useState("7d");
  const [metric, setMetric] = React.useState("kcal");
  const days = stats.days.slice(-RANGES[range]);
  const logged = days.filter(d => d.logged);
  const series = days.map(d => (d.logged ? d[metric] : 0));
  const goal = +({ kcal: profile.calorieGoal, protein: profile.pGoal, carbs: profile.cGoal, fat: profile.fGoal })[metric] || 0;
  const avg = stats.avg(logged, metric);
  const max = Math.max(...series, goal * 1.15, 1);
  const unit = metric === "kcal" ? "" : "g";
  return (
    <div style={{ padding: "0 20px 16px" }}>
      <div className="card" style={{ padding: "18px 18px 14px" }}>
        <div className="row between adapt-wrap" style={{ marginBottom: 14, alignItems: "center", rowGap: 10 }}>
          <div>
            <div className="mono up" style={{ fontSize: fs(12), color: "var(--text-3)", letterSpacing: "0.14em" }}>
              {({ kcal: "AVERAGE CALORIES", protein: "AVERAGE PROTEIN (G)", carbs: "AVERAGE CARBS (G)", fat: "AVERAGE FAT (G)" })[metric]}
            </div>
            <div className="mono" style={{ fontSize: fs(28), fontWeight: 600, letterSpacing: "-0.03em", marginTop: 4 }}>
              {avg == null ? "—" : avg.toLocaleString()}
            </div>
            <div className="mono" style={{ fontSize: fs(12), color: "var(--text-3)", marginTop: 2, letterSpacing: "0.04em" }}>
              {logged.length ? `Across ${logged.length} logged ${logged.length === 1 ? "day" : "days"}` : "Nothing logged yet"}
            </div>
          </div>
          <div className="row gap-6">
            {Object.keys(RANGES).map(k => (
              <Chip key={k} active={range === k} onClick={() => setRange(k)}>{k}</Chip>
            ))}
          </div>
        </div>

        <BarChart series={series} max={max} goal={goal} firstDay={days[0].day} unit={unit}
          label={`${METRICS.find(m => m[0] === metric)[1]} per day for the last ${days.length} days. Average ${avg ?? "none"}${unit}, goal ${goal}${unit}.`}/>

        <div className="row gap-6 adapt-wrap" style={{ marginTop: 14 }}>
          {METRICS.map(([id, label]) => (
            <Chip key={id} active={metric === id} onClick={() => setMetric(id)}
              style={{ flex: id === "kcal" ? "1.4 1 0" : "1 1 0", minWidth: "fit-content", padding: "0 6px", letterSpacing: "0.02em" }}>{label}</Chip>
          ))}
        </div>
      </div>
    </div>
  );
};

const BarChart = ({ series, max, goal, firstDay, unit, label }) => {
  const H = 160;
  const w = 100 / series.length;
  const goalY = (1 - goal / max) * H;
  return (
    <div style={{ position: "relative", height: H + 24 }}>
      <svg width="100%" height={H} viewBox={`0 0 100 ${H}`} preserveAspectRatio="none" style={{ display: "block" }} role="img" aria-label={label}>
        {goal > 0 && <line x1="0" y1={goalY} x2="100" y2={goalY} stroke="var(--text-3)" strokeWidth="0.3" strokeDasharray="1 1.5"/>}
        {series.map((v, i) => {
          const h = (v / max) * H;
          const isToday = i === series.length - 1;
          return v > 0 ? (
            <rect key={i} x={i * w + w * 0.18} y={H - h} width={w * 0.64} height={h} rx="0.6"
              fill={isToday ? "var(--accent)" : "var(--border-2)"} style={{ transition: "all 0.3s" }}/>
          ) : null;
        })}
      </svg>
      <div className="row between" style={{ padding: "8px 0 0", color: "var(--text-3)" }}>
        <span className="mono" style={{ fontSize: fs(12) }}>{shortDate(firstDay).toUpperCase()}</span>
        <span className="mono" style={{ fontSize: fs(12) }}>GOAL <span style={{ color: "var(--text)" }}>{goal.toLocaleString()}{unit}</span></span>
        <span className="mono" style={{ fontSize: fs(12) }}>TODAY</span>
      </div>
    </div>
  );
};

// ---------- Achievements ----------

function achievementList(stats, profile) {
  const list = [];
  list.push({
    id: "first", icon: "check", title: "First food logged", sub: "You've started tracking",
    earnedOn: stats.firstLogged, progress: 0, todo: "Log any food to earn this",
  });
  for (const n of [3, 7, 14, 30]) {
    const r = stats.loggedRun(n);
    list.push({
      id: `streak${n}`, icon: n >= 14 ? "trophy" : "fire", title: `${n}-day streak`, sub: `Logged ${n} days in a row`,
      earnedOn: r.reachedOn, progress: r.current / n, todo: `${n - r.current} ${n - r.current === 1 ? "day" : "days"} to go`,
    });
  }
  const p = stats.protein(7);
  list.push({
    id: "protein", icon: "bolt", title: "Protein hero", sub: "Hit your protein goal 7 days in a row",
    earnedOn: p.reachedOn, progress: p.current / 7, todo: `${7 - p.current} more days hitting protein`,
  });
  const t = stats.onTarget(7);
  list.push({
    id: "ontarget", icon: "target", title: "On-target week", sub: "7 days in a row within 10% of your calories",
    earnedOn: t.reachedOn, progress: t.current / 7, todo: `${7 - t.current} more days on target`,
  });
  const log = profile.weightLog || [];
  list.push({
    id: "weighin", icon: "scale", title: "First weigh-in", sub: "Recorded your weight",
    earnedOn: log[0]?.day || null, progress: 0, todo: "Log your weight to earn this",
  });
  return list;
}

const Achievements = ({ stats, profile }) => {
  const all = achievementList(stats, profile);
  const earned = all.filter(a => a.earnedOn).sort((a, b) => b.earnedOn.localeCompare(a.earnedOn));
  // Next goals: the closest unearned ones (only the smallest streak still to get)
  const todo = all.filter(a => !a.earnedOn)
    .filter((a, _, arr) => !a.id.startsWith("streak") || a === arr.find(x => x.id.startsWith("streak")))
    .sort((a, b) => b.progress - a.progress)
    .slice(0, 3);
  const shown = [...earned, ...todo];
  return (
    <div style={{ padding: "0 20px 16px" }}>
      <div className="row between" style={{ padding: "0 4px 10px" }}>
        <span className="section-title">Achievements</span>
        <span className="mono" style={{ fontSize: fs(12), color: "var(--text-3)" }}>{earned.length} OF {all.length}</span>
      </div>
      <div className="card" style={{ padding: "4px 18px" }}>
        {shown.map((a, i) => (
          <Achievement key={a.id} icon={a.icon} title={a.title} last={i === shown.length - 1}
            earned={!!a.earnedOn}
            sub={a.earnedOn ? a.sub : a.todo}
            date={a.earnedOn ? relDay(a.earnedOn) : null}
            progress={a.earnedOn || !a.progress ? null : a.progress}/>
        ))}
      </div>
    </div>
  );
};

const Achievement = ({ icon, title, sub, date, earned, progress, last }) => (
  <div style={{ padding: "14px 0", display: "flex", alignItems: "center", gap: 14, borderBottom: last ? "none" : "1px solid var(--border)" }}>
    <div style={{
      width: 40, height: 40, borderRadius: 10, flex: "none",
      background: earned ? "var(--accent)" : "var(--card-2)",
      color: earned ? "var(--accent-ink)" : "var(--text-3)",
      display: "flex", alignItems: "center", justifyContent: "center",
    }}>
      <Icon name={icon} size={18}/>
    </div>
    <div style={{ flex: 1 }}>
      <div style={{ fontSize: fs(14), fontWeight: 600, color: earned ? "var(--text)" : "var(--text-2)" }}>{title}</div>
      <div style={{ fontSize: fs(13), color: "var(--text-3)", marginTop: 2, lineHeight: 1.35 }}>{sub}</div>
      {progress != null && (
        <div style={{ marginTop: 8, maxWidth: 180 }}>
          <ProgressBar value={progress * 100} goal={100} accent="var(--text-2)" height={4}/>
        </div>
      )}
    </div>
    {date && <span className="mono" style={{ fontSize: fs(12), color: "var(--text-3)", letterSpacing: "0.04em" }}>{date}</span>}
  </div>
);

// ---------- This week (Monday to Sunday) ----------

const ThisWeek = ({ stats }) => {
  const todayIdx = (dateFromOffset(0).getDay() + 6) % 7; // Monday = 0
  const byDay = Object.fromEntries(stats.days.map(d => [d.day, d]));
  const rows = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((label, i) => {
    const offset = i - todayIdx;
    const d = byDay[dayFromOffset(offset)];
    return { label, offset, d };
  });
  return (
    <div style={{ padding: "0 20px 16px" }}>
      <div className="row between" style={{ padding: "0 4px 10px" }}>
        <span className="section-title">This week</span>
      </div>
      <div className="card" style={{ padding: "4px 18px" }}>
        {rows.map((r, i) => (
          <WeeklyRow key={r.label} label={r.label} last={i === 6} today={r.offset === 0} future={r.offset > 0}
            kcal={r.d && r.d.logged ? Math.round(r.d.kcal) : null}
            pct={r.d && r.d.logged && stats.goal ? Math.round((r.d.kcal / stats.goal) * 100) : null}/>
        ))}
      </div>
    </div>
  );
};

const WeeklyRow = ({ label, kcal, pct, today, future, last }) => (
  <div style={{ padding: "12px 0", borderBottom: last ? "none" : "1px solid var(--border)", display: "flex", alignItems: "center", gap: 14 }}>
    <span className="mono up" style={{ fontSize: fs(12), color: today ? "var(--accent)" : "var(--text-3)", letterSpacing: "0.12em", width: 36 }}>{label}</span>
    <div style={{ flex: 1 }}>
      {kcal == null ? (
        <div style={{ height: 4, background: "var(--border)", borderRadius: 2 }}/>
      ) : (
        <ProgressBar value={Math.min(pct, 100)} goal={100} accent={today ? "var(--accent)" : "var(--text-2)"} height={4}/>
      )}
    </div>
    <span className="mono" style={{ fontSize: fs(12), color: kcal == null ? "var(--text-3)" : "var(--text)", fontWeight: 600, minWidth: 70, textAlign: "right" }}>
      {kcal != null ? `${kcal.toLocaleString()} · ${pct}%` : future ? "—" : today ? "Nothing yet" : "Not logged"}
    </span>
  </div>
);

// ---------- Section editor ----------

const ArrowIcon = ({ dir }) => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {dir === "up" ? <path d="m6 15 6-6 6 6"/> : <path d="m6 9 6 6 6-6"/>}
  </svg>
);

const SectionEditor = ({ sections, onMove, onToggle }) => (
  <div style={{ padding: "0 20px 12px" }}>
    <p style={{ fontSize: fs(13), color: "var(--text-2)", margin: "0 4px 12px" }}>Reorder sections or hide the ones you don't need.</p>
    <div className="card" style={{ padding: "4px 16px" }}>
      {sections.map((x, i) => {
        const meta = PROGRESS_SECTIONS.find(m => m.id === x.id);
        const iconBtn = (disabled) => ({
          width: 40, height: 36, borderRadius: 8, display: "flex", alignItems: "center", justifyContent: "center",
          border: "1px solid var(--border)", color: "var(--text-2)", opacity: disabled ? 0.35 : 1,
        });
        return (
          <div key={x.id} style={{ display: "flex", alignItems: "center", gap: 10, padding: "12px 0", borderBottom: i < sections.length - 1 ? "1px solid var(--border)" : "none" }}>
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <button type="button" aria-label={`Move ${meta.title} up`} disabled={i === 0} onClick={() => { haptic.select(); onMove(i, -1); }} style={iconBtn(i === 0)}><ArrowIcon dir="up"/></button>
              <button type="button" aria-label={`Move ${meta.title} down`} disabled={i === sections.length - 1} onClick={() => { haptic.select(); onMove(i, 1); }} style={iconBtn(i === sections.length - 1)}><ArrowIcon dir="down"/></button>
            </div>
            <div style={{ flex: 1, opacity: x.visible ? 1 : 0.5 }}>
              <div style={{ fontSize: fs(14), fontWeight: 600 }}>{meta.title}</div>
              <div style={{ fontSize: fs(13), color: "var(--text-2)", marginTop: 2 }}>{meta.sub}</div>
            </div>
            <button type="button" role="switch" aria-checked={x.visible} aria-label={`Show ${meta.title}`} onClick={() => { haptic.select(); onToggle(x.id); }}
              style={{
                width: 51, height: 31, borderRadius: 999, padding: 2, flex: "none",
                background: x.visible ? "var(--accent)" : "var(--border-2)",
                display: "flex", justifyContent: x.visible ? "flex-end" : "flex-start", transition: "background 0.15s",
              }}>
              <span style={{ width: 27, height: 27, borderRadius: "50%", background: x.visible ? "var(--accent-ink)" : "var(--text-2)" }}/>
            </button>
          </div>
        );
      })}
    </div>
  </div>
);

// ---------- Weight ----------

const WEIGHT_RANGES = { "1m": 30, "3m": 91, "6m": 182, "1y": 365 };

const WeightCard = ({ profile, units, onLogWeight }) => {
  const [range, setRange] = React.useState("3m");
  const log = profile.weightLog || [];
  const from = dayFromOffset(-WEIGHT_RANGES[range]);
  const points = log.filter(e => e.day >= from);
  const latest = log.length ? log[log.length - 1].lb : profile.weight;
  const u = weightUnit(units);

  const header = (
    <div className="row between" style={{ marginBottom: 14, alignItems: "flex-start" }}>
      <div>
        <div className="mono up" style={{ fontSize: fs(12), color: "var(--text-3)", letterSpacing: "0.14em" }}>WEIGHT</div>
        <div className="row gap-8" style={{ alignItems: "baseline", marginTop: 4 }}>
          <span className="mono" style={{ fontSize: fs(28), fontWeight: 600, letterSpacing: "-0.03em" }}>{latest ? lbTo(latest, units).toFixed(1) : "—"}</span>
          <span className="mono" style={{ fontSize: fs(12), color: "var(--text-2)" }}>{u}</span>
        </div>
        {points.length >= 2 && <WeightChange first={points[0]} last={points[points.length - 1]} goal={profile.goal} units={units} range={range}/>}
      </div>
      {onLogWeight && (
        <button type="button" onClick={onLogWeight} className="mono"
          style={{ fontSize: fs(12), color: "var(--accent)", letterSpacing: "0.08em", textTransform: "uppercase", fontWeight: 600, padding: "6px 2px", display: "flex", alignItems: "center", gap: 4 }}>
          <Icon name="plus" size={14} stroke={2}/> Log weight
        </button>
      )}
    </div>
  );

  return (
    <div style={{ padding: "0 20px 16px" }}>
      <div className="card" style={{ padding: "18px 18px 14px" }}>
        {header}
        {points.length >= 2 ? (
          <WeightChart points={points} units={units} goalLb={profile.goal === "fat" ? profile.targetWeight : null} range={range}/>
        ) : (
          <p style={{ fontSize: fs(13), color: "var(--text-2)", lineHeight: 1.5, margin: "0 0 4px" }}>
            {log.length === 0
              ? "Log your weight now and then, and your trend will show up here."
              : log.length === 1 ? "One weigh-in so far. Log again on another day to see your trend."
              : "No weigh-ins in this period. Try a longer range."}
          </p>
        )}
        <div className="row gap-6" style={{ marginTop: 12 }}>
          {Object.keys(WEIGHT_RANGES).map(k => (
            <Chip key={k} active={range === k} onClick={() => setRange(k)}>{k}</Chip>
          ))}
        </div>
      </div>
    </div>
  );
};

const WeightChange = ({ first, last, goal, units, range }) => {
  const change = lbTo(last.lb, units) - lbTo(first.lb, units);
  const good = goal === "fat" ? change <= 0 : goal === "muscle" ? change >= 0 : null;
  return (
    <div className="mono" style={{ fontSize: fs(12), marginTop: 4 }}>
      <span style={{ fontWeight: 600, color: good == null ? "var(--text)" : good ? "var(--accent)" : "var(--warn)" }}>
        {change > 0 ? "+" : change < 0 ? "−" : "±"}{Math.abs(change).toFixed(1)} {weightUnit(units)}
      </span>
      <span style={{ color: "var(--text-2)" }}> in {range}</span>
    </div>
  );
};

const WeightChart = ({ points, units, goalLb, range }) => {
  const W = 100, H = 120;
  const vals = points.map(p => lbTo(p.lb, units));
  const goal = goalLb ? lbTo(goalLb, units) : null;
  let lo = Math.min(...vals), hi = Math.max(...vals);
  if (goal != null && goal >= lo - 3 && goal <= hi + 3) { lo = Math.min(lo, goal); hi = Math.max(hi, goal); }
  lo -= 1; hi += 1;
  const t0 = dayDate(points[0].day).getTime(), t1 = dayDate(points[points.length - 1].day).getTime();
  const x = (p) => (t1 === t0 ? 0 : ((dayDate(p.day).getTime() - t0) / (t1 - t0)) * W);
  const y = (v) => H - ((v - lo) / (hi - lo)) * H;
  const line = points.map((p, i) => `${i ? "L" : "M"}${x(p).toFixed(2)},${y(vals[i]).toFixed(2)}`).join(" ");
  const area = `${line} L${W},${H} L0,${H} Z`;
  const u = weightUnit(units);
  const showGoal = goal != null && goal >= lo && goal <= hi;
  return (
    <>
      <svg width="100%" height={H} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" style={{ display: "block", overflow: "visible" }}
        role="img" aria-label={`Weight went from ${vals[0]} ${u} to ${vals[vals.length - 1]} ${u} over the last ${range}`}>
        <defs>
          <linearGradient id="wgrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.22"/>
            <stop offset="100%" stopColor="var(--accent)" stopOpacity="0"/>
          </linearGradient>
        </defs>
        {[0.25, 0.5, 0.75].map(f => (
          <line key={f} x1="0" x2={W} y1={H * f} y2={H * f} stroke="var(--border)" strokeWidth="1" vectorEffect="non-scaling-stroke"/>
        ))}
        {showGoal && <line x1="0" x2={W} y1={y(goal)} y2={y(goal)} stroke="var(--text-3)" strokeWidth="1" strokeDasharray="3 4" vectorEffect="non-scaling-stroke"/>}
        <path d={area} fill="url(#wgrad)"/>
        <path d={line} fill="none" stroke="var(--accent)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke"/>
      </svg>
      <div className="row between" style={{ padding: "8px 0 0", color: "var(--text-3)" }}>
        <span className="mono" style={{ fontSize: fs(12) }}>{shortDate(points[0].day).toUpperCase()}</span>
        <span className="mono" style={{ fontSize: fs(12) }}>{goal != null ? <>GOAL <span style={{ color: "var(--text)" }}>{goal} {u}</span></> : null}</span>
        <span className="mono" style={{ fontSize: fs(12) }}>{relDay(points[points.length - 1].day).toUpperCase()}</span>
      </div>
    </>
  );
};

// Record today's weight
const WeighIn = ({ profile, units, onBack, onSave }) => {
  const log = profile.weightLog || [];
  const latest = log.length ? log[log.length - 1].lb : profile.weight;
  const [w, setW] = React.useState(toDisplayWeight(latest, units));
  const lb = toLb(w, units);
  const valid = lb >= 60 && lb <= 600;
  const recent = log.slice(-5).reverse();
  return (
    <EditScreen title="Log weight" onBack={onBack} valid={valid} onSave={() => onSave(lb)}>
      <Field id="weighin-input" label="TODAY'S WEIGHT" unit={weightUnit(units)} value={w} onChange={setW}/>
      {!valid && w !== "" && <Note tone="warn">Enter a weight between {fmtWeight(60, units)} and {fmtWeight(600, units)}.</Note>}
      <Note>Weigh yourself at the same time of day, ideally in the morning, for the most useful trend. Logging again today replaces today's entry.</Note>
      {recent.length > 0 && (
        <div className="card" style={{ padding: "4px 18px", marginTop: 14 }}>
          {recent.map((e, i) => (
            <div key={e.day} className="row between" style={{ padding: "12px 0", borderBottom: i === recent.length - 1 ? "none" : "1px solid var(--border)" }}>
              <span style={{ fontSize: fs(13), color: "var(--text-2)" }}>{relDay(e.day)}</span>
              <span className="mono" style={{ fontSize: fs(13), fontWeight: 600 }}>{fmtWeight(e.lb, units)}</span>
            </div>
          ))}
        </div>
      )}
    </EditScreen>
  );
};

export { PROGRESS_SECTIONS, Progress, KpiCard, BarChart, Achievement, WeeklyRow, ArrowIcon, SectionEditor, WeightCard, buildStats };
