import React from "react";
import { fs } from "./type.js";
import { dateFromOffset } from "./data.js";
import { Icon } from "./icons.jsx";
import { Ring, ProgressBar, Ticker } from "./primitives.jsx";
import { haptic, confirmAction } from "./native.js";
// Dashboard / Home screen — multiple layout variants

// ---- Day navigation (swipe / arrows between days) ----
// offset 0 = today, -1 = yesterday … no future days.
const DayContext = React.createContext(null); // null = no app state (e.g. design canvas) → Dashboard keeps its own

const dayDate = dateFromOffset; // offset from the real today
const dayShort = (offset) => {
  const d = dayDate(offset);
  const wd = d.toLocaleDateString("en-GB", { weekday: "short" }).toUpperCase();
  const mo = d.toLocaleDateString("en-GB", { month: "short" }).toUpperCase();
  return `${wd} · ${mo} ${String(d.getDate()).padStart(2, "0")}`;
};
const dayName = (offset) => offset === 0 ? "Today" : offset === -1 ? "Yesterday"
  : dayDate(offset).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "short" });

const DayArrow = ({ dir, disabled, onClick, label }) => (
  <button type="button" aria-label={label} disabled={disabled} onClick={onClick}
    style={{
      width: 24, height: 24, borderRadius: 7, display: "flex", alignItems: "center", justifyContent: "center",
      color: "var(--text-2)", opacity: disabled ? 0.3 : 1, border: "1px solid var(--border)",
    }}>
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {dir === "prev" ? <path d="m15 6-6 6 6 6"/> : <path d="m9 6 6 6-6 6"/>}
    </svg>
  </button>
);

// Wraps the dashboard: horizontal swipe changes day; content slides in from the side it came from
const DaySwipe = ({ children }) => {
  const { offset, setOffset } = React.useContext(DayContext) || { offset: 0, setOffset: () => {} };
  const start = React.useRef(null);
  const [dir, setDir] = React.useState(null);
  const go = (d) => {
    const next = Math.min(0, offset + d);
    if (next === offset) return;
    haptic.select();
    setDir(d < 0 ? "prev" : "next");
    setOffset(next);
  };
  const onDown = (e) => { start.current = { x: e.clientX, y: e.clientY }; };
  const onUp = (e) => {
    if (!start.current) return;
    const dx = e.clientX - start.current.x, dy = e.clientY - start.current.y;
    start.current = null;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) go(dx > 0 ? -1 : 1);
  };
  return (
    <DayContext.Provider value={{ offset, setOffset, go }}>
      <div onPointerDown={onDown} onPointerUp={onUp} onPointerCancel={() => (start.current = null)}
        style={{ touchAction: "pan-y", userSelect: "none" }}>
        <div key={offset} className={dir ? `day-in-${dir}` : ""}>{children}</div>
      </div>
    </DayContext.Provider>
  );
};

const DayNav = () => {
  const ctx = React.useContext(DayContext) || { offset: 0, setOffset: () => {} };
  const go = ctx.go || ((d) => ctx.setOffset(Math.min(0, ctx.offset + d)));
  const isToday = ctx.offset === 0;
  return (
    <div className="row gap-8" style={{ alignItems: "center" }}>
      <DayArrow dir="prev" label="Previous day" onClick={() => go(-1)}/>
      <div className="mono" aria-live="polite" style={{ fontSize: fs(12), color: isToday ? "var(--text-2)" : "var(--accent)", letterSpacing: "0.12em", textTransform: "uppercase", minWidth: 88, textAlign: "center", whiteSpace: "nowrap" }}>
        {dayShort(ctx.offset)}
      </div>
      <DayArrow dir="next" label="Next day" disabled={isToday} onClick={() => go(1)}/>
      {!isToday && (
        <button type="button" onClick={() => ctx.setOffset(0)} className="mono"
          style={{ fontSize: fs(12), letterSpacing: "0.1em", color: "var(--text-2)", padding: "4px 8px", borderRadius: 999, border: "1px solid var(--border-2)" }}>
          TODAY
        </button>
      )}
    </div>
  );
};

const ScreenHeader = ({ greeting, date, streak }) => (
  <div className="row between adapt-wrap" style={{ padding: "8px 24px 18px", rowGap: 10 }}>
    <div>
      <DayNav/>
      <div style={{ fontSize: fs(22), fontWeight: 600, letterSpacing: "-0.02em", marginTop: 6 }}>
        {greeting}
      </div>
    </div>
    {streak > 0 && (
      <div className="row gap-8" aria-label={`${streak}-day logging streak`} style={{
        padding: "8px 12px", borderRadius: 999,
        border: "1px solid var(--border)",
        background: "var(--card)",
      }}>
        <Icon name="fire" size={16} />
        <span className="mono" style={{ fontSize: fs(12), fontWeight: 600, whiteSpace: "nowrap" }}>{streak} {streak === 1 ? "day" : "days"}</span>
      </div>
    )}
  </div>
);

const RingHero = ({ consumed, goal }) => {
  const remaining = Math.max(0, goal - consumed);
  return (
    <div className="col center" style={{ padding: "8px 0 24px", position: "relative" }}>
      <Ring
        value={consumed}
        goal={goal}
        size={240}
        stroke={14}
        label={
          <>
            <div className="mono up" style={{ fontSize: fs(12), color: "var(--text-3)", letterSpacing: "0.16em" }}>EATEN</div>
            <div className="mono" style={{ fontSize: fs(56), fontWeight: 600, lineHeight: 1, letterSpacing: "-0.04em", marginTop: 4 }}>
              <Ticker value={consumed} />
            </div>
            <div className="mono" style={{ fontSize: fs(12), color: "var(--text-3)", marginTop: 4 }}>
              of {goal.toLocaleString()} kcal
            </div>
          </>
        }
      />
      <div className="row" style={{ gap: 32, marginTop: 18 }}>
        <Stat label="REMAINING" value={remaining.toLocaleString()} unit="kcal" highlight/>
        <div style={{ width: 1, background: "var(--border)" }}/>
        <Stat label="BURNED" value="412" unit="kcal"/>
        <div style={{ width: 1, background: "var(--border)" }}/>
        <Stat label="NET" value={(consumed - 412).toLocaleString()} unit="kcal"/>
      </div>
    </div>
  );
};

const Stat = ({ label, value, unit, highlight }) => (
  <div className="col center">
    <div className="mono up" style={{ fontSize: fs(12), color: "var(--text-3)", letterSpacing: "0.16em" }}>{label}</div>
    <div className="mono" style={{ fontSize: fs(18), fontWeight: 600, color: highlight ? "var(--accent)" : "var(--text)", marginTop: 4 }}>
      {value}
    </div>
    <div className="mono" style={{ fontSize: fs(12), color: "var(--text-3)", letterSpacing: "0.1em", marginTop: 2 }}>{unit}</div>
  </div>
);

const MacroBar = ({ name, code, value, goal, color, big = false }) => {
  const pct = Math.round((value / goal) * 100);
  return (
    <div className="col gap-8">
      <div className="row between" style={{ alignItems: "baseline" }}>
        <div className="row gap-8" style={{ alignItems: "baseline" }}>
          {big ? (
            <span style={{ fontSize: fs(14), fontWeight: 600, letterSpacing: "-0.01em" }}>{name}</span>
          ) : (
            <span className="mono up" style={{ fontSize: fs(12), color: "var(--text-3)", letterSpacing: "0.14em" }}>{code}</span>
          )}
        </div>
        <div className="row gap-6" style={{ alignItems: "baseline" }}>
          <span className="mono" style={{ fontSize: fs(big ? 18 : 13), fontWeight: 600 }}>{Math.round(value)}</span>
          <span className="mono" style={{ fontSize: fs(12), color: "var(--text-3)" }}>/ {goal}g</span>
          <span className="mono" style={{ fontSize: fs(12), color: pct >= 100 ? "var(--accent)" : "var(--text-3)", marginLeft: 6 }}>{pct}%</span>
        </div>
      </div>
      <ProgressBar value={value} goal={goal} accent={color} height={big ? 10 : 6}/>
    </div>
  );
};

const MealRow = ({ meal, onClick }) => (
  <button onClick={onClick} style={{
    display: "flex", width: "100%", padding: "14px 16px",
    background: "var(--card)", borderRadius: 14, border: "1px solid var(--border)",
    alignItems: "center", gap: 12, textAlign: "left",
  }}>
    <div style={{
      width: 42, height: 42, borderRadius: 11,
      background: "var(--card-2)", display: "flex", alignItems: "center", justifyContent: "center",
      color: "var(--text-2)", flex: "none",
    }}>
      <span className="mono" style={{ fontSize: fs(12), fontWeight: 600 }}>{meal.time}</span>
    </div>
    <div style={{ flex: 1, minWidth: 0 }}>
      <div className="adapt-clip" style={{ fontSize: fs(14), fontWeight: 500, letterSpacing: "-0.005em", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
        {meal.name}
      </div>
      <div className="mono" style={{ fontSize: fs(12), color: "var(--text-3)", marginTop: 3, letterSpacing: "0.04em" }}>
        {meal.slot.toUpperCase()}{meal.grams ? ` · ${meal.grams}${(meal.unit || "g").toUpperCase()}` : ""} · P {meal.p}g · C {meal.c}g · F {meal.f}g
      </div>
    </div>
    <div className="col" style={{ alignItems: "flex-end" }}>
      <div className="mono" style={{ fontSize: fs(16), fontWeight: 600 }}>{meal.kcal}</div>
      <div className="mono" style={{ fontSize: fs(12), color: "var(--text-3)" }}>kcal</div>
    </div>
  </button>
);

// iPhone-style swipe left on a row to reveal a red Delete button (asks "are you sure?" first).
// Horizontal drags here don't reach the day swipe behind it.
const DELETE_W = 88;
const SwipeToDelete = ({ children, label, onDelete }) => {
  const [x, setX] = React.useState(0);       // current offset (0 = closed, -DELETE_W = open)
  const [dragging, setDragging] = React.useState(false);
  const drag = React.useRef(null);
  const moved = React.useRef(false);
  if (!onDelete) return children;

  const onDown = (e) => { drag.current = { x0: e.clientX, y0: e.clientY, base: x, horiz: null, id: e.pointerId }; moved.current = false; };
  const onMove = (e) => {
    const d = drag.current;
    if (!d) return;
    const dx = e.clientX - d.x0, dy = e.clientY - d.y0;
    if (d.horiz === null) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      d.horiz = Math.abs(dx) > Math.abs(dy);
      // Vertical: let the page scroll. Rightward on a closed row: leave it to the day swipe
      if (!d.horiz || (dx > 0 && d.base === 0)) { drag.current = null; return; }
      e.currentTarget.setPointerCapture?.(d.id);
      setDragging(true);
    }
    moved.current = true;
    e.stopPropagation();
    const next = Math.max(-DELETE_W * 1.4, Math.min(0, d.base + dx));
    if ((x > -DELETE_W / 2) !== (next > -DELETE_W / 2)) haptic.select();
    setX(next);
  };
  const onUp = (e) => {
    const d = drag.current;
    drag.current = null;
    setDragging(false);
    if (!d || !d.horiz) return;
    e.stopPropagation();
    setX(x < -DELETE_W / 2 ? -DELETE_W : 0);
  };
  const ask = async () => {
    if (await confirmAction({ title: `Delete ${label}?`, message: "It will be removed from this day's log.", action: "Delete food" })) {
      const ok = await onDelete();
      if (!ok) setX(0);
    } else setX(0);
  };
  return (
    <div style={{ position: "relative", borderRadius: 14, overflow: "hidden" }}>
      <button type="button" onClick={ask} aria-label={`Delete ${label}`} tabIndex={x === 0 ? -1 : 0}
        style={{
          position: "absolute", top: 0, bottom: 0, right: 0, width: Math.max(DELETE_W, -x),
          background: "var(--danger)", color: "#fff", display: "flex", flexDirection: "column",
          alignItems: "center", justifyContent: "center", gap: 4, fontSize: fs(13), fontWeight: 600,
          visibility: x === 0 && !dragging ? "hidden" : "visible",
        }}>
        <Icon name="trash" size={18}/>Delete
      </button>
      <div onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp}
        onPointerCancel={() => { drag.current = null; setDragging(false); setX(0); }}
        onClickCapture={(e) => {
          // A drag isn't a tap; and tapping an open row just closes it
          if (moved.current) { e.stopPropagation(); e.preventDefault(); moved.current = false; }
          else if (x !== 0) { e.stopPropagation(); e.preventDefault(); setX(0); }
        }}
        style={{ transform: `translateX(${x}px)`, transition: dragging ? "none" : "transform 0.25s cubic-bezier(.2,.8,.2,1)", touchAction: "pan-y", position: "relative" }}>
        {children}
      </div>
    </div>
  );
};

const MEAL_SLOTS = [
  { id: "breakfast", label: "Breakfast", icon: "sunrise",  window: "06–10" },
  { id: "lunch",     label: "Lunch",     icon: "sun",      window: "12–14" },
  { id: "dinner",    label: "Dinner",    icon: "moon",     window: "18–21" },
  { id: "snack",     label: "Snacks",    icon: "leaf",     window: "ANY" },
];

// Toggle between list view and meal-grouped view
const LogViewToggle = ({ view, onChange }) => (
  <div className="row" style={{
    background: "var(--card-2)", borderRadius: 10, padding: 3, gap: 0,
    border: "1px solid var(--border)",
  }}>
    {[["meals", "By meal"], ["list", "List"]].map(([id, label]) => (
      <button key={id} type="button" aria-pressed={view === id} onClick={() => { if (view !== id) haptic.select(); onChange(id); }}
        style={{
          padding: "6px 12px", borderRadius: 8,
          background: view === id ? "var(--card)" : "transparent",
          border: view === id ? "1px solid var(--border-2)" : "1px solid transparent",
          color: view === id ? "var(--text)" : "var(--text-3)",
          fontFamily: "var(--f-mono)", fontSize: fs(12), fontWeight: 600,
          letterSpacing: "0.06em", textTransform: "uppercase",
        }}>{label}</button>
    ))}
  </div>
);

const MealGroupCard = ({ slot, meals, onOpen }) => {
  const totals = meals.reduce((a, m) => ({
    kcal: a.kcal + m.kcal, p: a.p + m.p, c: a.c + m.c, f: a.f + m.f,
  }), { kcal: 0, p: 0, c: 0, f: 0 });
  const empty = meals.length === 0;
  return (
    <button onClick={onOpen} style={{
      width: "100%", textAlign: "left",
      padding: "16px 18px", borderRadius: 14,
      background: "var(--card)", border: "1px solid var(--border)",
      display: "flex", alignItems: "center", gap: 14,
    }}>
      <div style={{
        width: 44, height: 44, borderRadius: 12, flex: "none",
        background: empty ? "var(--card-2)" : "var(--accent)",
        color: empty ? "var(--text-2)" : "var(--accent-ink)",
        display: "flex", alignItems: "center", justifyContent: "center",
      }}>
        <Icon name={slot.icon} size={20}/>
      </div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: fs(15), fontWeight: 600, letterSpacing: "-0.01em" }}>{slot.label}</div>
        <div className="mono" style={{ fontSize: fs(12), color: "var(--text-3)", marginTop: 4, letterSpacing: "0.04em" }}>
          {empty ? "NOTHING LOGGED" : `P ${Math.round(totals.p)}G · C ${Math.round(totals.c)}G · F ${Math.round(totals.f)}G`}
        </div>
      </div>
      <div className="col" style={{ alignItems: "flex-end" }}>
        <div className="mono" style={{ fontSize: fs(18), fontWeight: 600, color: empty ? "var(--text-3)" : "var(--text)" }}>
          {empty ? "—" : totals.kcal}
        </div>
        <div className="mono" style={{ fontSize: fs(12), color: "var(--text-3)" }}>kcal</div>
      </div>
      <Icon name="chevron" size={16} stroke={2}/>
    </button>
  );
};

// Layout: ring-first (default)
const DashRingFirst = ({ data, onLog, onMeal, view, onView, onOpenMeal, onDeleteMeal }) => (
  <div style={{ padding: "0 0 110px" }}>
    <ScreenHeader greeting={data.name ? `Hey, ${data.name}.` : "Hey there."} date={dayShort(0)} streak={data.streak || 0} />
    <RingHero consumed={data.consumed} goal={data.calorieGoal} />

    <div style={{ padding: "0 20px 16px" }}>
      <div className="card" style={{ padding: "20px 22px" }}>
        <MacroBar name="Protein" value={data.p} goal={data.pGoal} color="var(--m-protein)" big/>
        <div style={{ height: 16 }}/>
        <div className="row gap-20">
          <div style={{ flex: 1 }}><MacroBar name="Carbs" code="CARBS" value={data.c} goal={data.cGoal} color="var(--m-carbs)"/></div>
          <div style={{ flex: 1 }}><MacroBar name="Fat" code="FAT" value={data.f} goal={data.fGoal} color="var(--m-fat)"/></div>
        </div>
      </div>
    </div>

    <div style={{ padding: "8px 20px 16px" }}>
      <button className="btn btn-primary btn-block" onClick={onLog}>
        <Icon name="plus" size={18} stroke={2.2}/> Log a meal
      </button>
    </div>

    <LogSection meals={data.meals} view={view} onView={onView} onMeal={onMeal} onOpenMeal={onOpenMeal} onDeleteMeal={onDeleteMeal}/>
  </div>
);

// Layout: split (ring + bar side-by-side hero)
const DashSplit = ({ data, onLog, onMeal, view, onView, onOpenMeal, onDeleteMeal }) => {
  const pct = Math.round((data.consumed / data.calorieGoal) * 100);
  return (
    <div style={{ padding: "0 0 110px" }}>
      <ScreenHeader greeting={data.name ? `Hey, ${data.name}.` : "Hey there."} date={dayShort(0)} streak={data.streak || 0} />
      <div style={{ padding: "0 20px 16px", display: "flex", gap: 14 }}>
        <div className="card" style={{ padding: 18, flex: 1, display: "flex", flexDirection: "column", alignItems: "center" }}>
          <Ring value={data.consumed} goal={data.calorieGoal} size={150} stroke={11} label={
            <>
              <div className="mono" style={{ fontSize: fs(28), fontWeight: 600, letterSpacing: "-0.04em" }}>{pct}%</div>
              <div className="mono up" style={{ fontSize: fs(12), color: "var(--text-3)", letterSpacing: "0.16em" }}>OF KCAL</div>
            </>
          }/>
          <div className="row gap-6" style={{ marginTop: 14 }}>
            <span className="mono" style={{ fontSize: fs(17), fontWeight: 600 }}>{data.consumed.toLocaleString()}</span>
            <span className="mono" style={{ fontSize: fs(12), color: "var(--text-3)" }}>/ {data.calorieGoal.toLocaleString()}</span>
          </div>
        </div>
        <div className="card" style={{ padding: 18, flex: 1, display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
          <div>
            <div className="mono up" style={{ fontSize: fs(12), color: "var(--text-3)", letterSpacing: "0.16em" }}>PROTEIN</div>
            <div className="mono" style={{ fontSize: fs(38), fontWeight: 600, letterSpacing: "-0.04em", lineHeight: 1, marginTop: 6 }}>
              {data.p}<span style={{ fontSize: fs(16), color: "var(--text-3)" }}>g</span>
            </div>
            <div className="mono" style={{ fontSize: fs(12), color: "var(--text-3)", marginTop: 4 }}>of {data.pGoal}g · {Math.round(data.p/data.pGoal*100)}%</div>
          </div>
          <ProgressBar value={data.p} goal={data.pGoal} accent="var(--accent)" height={8}/>
          <div className="row between" style={{ marginTop: 4 }}>
            <div>
              <div className="mono up" style={{ fontSize: fs(12), color: "var(--text-3)" }}>CARBS</div>
              <div className="mono" style={{ fontSize: fs(14), fontWeight: 600 }}>{data.c}g</div>
            </div>
            <div>
              <div className="mono up" style={{ fontSize: fs(12), color: "var(--text-3)" }}>FAT</div>
              <div className="mono" style={{ fontSize: fs(14), fontWeight: 600 }}>{data.f}g</div>
            </div>
          </div>
        </div>
      </div>

      <div style={{ padding: "0 20px 16px" }}>
        <button className="btn btn-primary btn-block" onClick={onLog}>
          <Icon name="plus" size={18} stroke={2.2}/> Log a meal
        </button>
      </div>
      <LogSection meals={data.meals} view={view} onView={onView} onMeal={onMeal} onOpenMeal={onOpenMeal} onDeleteMeal={onDeleteMeal}/>
    </div>
  );
};

// Layout: stacked (calories number-led, no big ring)
const DashStacked = ({ data, onLog, onMeal, view, onView, onOpenMeal, onDeleteMeal }) => {
  const { offset } = React.useContext(DayContext) || { offset: 0 };
  const remaining = Math.max(0, data.calorieGoal - data.consumed);
  const pct = Math.round((data.consumed / data.calorieGoal) * 100);
  return (
    <div style={{ padding: "0 0 110px" }}>
      <ScreenHeader greeting={data.name ? `Hey, ${data.name}.` : "Hey there."} date={dayShort(0)} streak={data.streak || 0} />

      <div style={{ padding: "0 24px 16px" }}>
        <div className="mono up" style={{ fontSize: fs(12), color: "var(--text-3)", letterSpacing: "0.16em" }}>REMAINING{offset === 0 ? " TODAY" : ""}</div>
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "baseline", columnGap: 8, marginTop: 6 }}>
          <div className="mono" style={{ fontSize: fs(76), fontWeight: 600, letterSpacing: "-0.04em", lineHeight: 0.9 }}>
            <Ticker value={remaining}/>
          </div>
          <div className="mono up" style={{ fontSize: fs(12), color: "var(--text-3)", letterSpacing: "0.16em" }}>kcal</div>
        </div>
        <div className="row between" style={{ marginTop: 14, alignItems: "baseline" }}>
          <div className="mono" style={{ fontSize: fs(12), color: "var(--text-2)" }}>
            <span style={{ color: "var(--text)" }}>{data.consumed.toLocaleString()}</span>
            <span style={{ color: "var(--text-3)" }}> / {data.calorieGoal.toLocaleString()} kcal</span>
          </div>
          <div className="mono" style={{ fontSize: fs(12), color: "var(--accent)" }}>{pct}%</div>
        </div>
        <div style={{ marginTop: 8 }}>
          <ProgressBar value={data.consumed} goal={data.calorieGoal} accent="var(--accent)" height={6}/>
        </div>
      </div>

      <div style={{ padding: "0 20px 16px" }}>
        <div className="card" style={{ padding: "20px 22px" }}>
          <MacroBar name="Protein" value={data.p} goal={data.pGoal} color="var(--m-protein)" big/>
          <div style={{ height: 14 }}/>
          <MacroBar name="Carbs" value={data.c} goal={data.cGoal} color="var(--m-carbs)" big/>
          <div style={{ height: 14 }}/>
          <MacroBar name="Fat" value={data.f} goal={data.fGoal} color="var(--m-fat)" big/>
        </div>
      </div>

      <div style={{ padding: "0 20px 16px" }}>
        <button className="btn btn-primary btn-block" onClick={onLog}>
          <Icon name="plus" size={18} stroke={2.2}/> Log a meal
        </button>
      </div>
      <LogSection meals={data.meals} view={view} onView={onView} onMeal={onMeal} onOpenMeal={onOpenMeal} onDeleteMeal={onDeleteMeal}/>
    </div>
  );
};

const LogSection = ({ meals, view, onView, onMeal, onOpenMeal, onDeleteMeal }) => {
  const { offset } = React.useContext(DayContext) || { offset: 0 };
  return (
  <div style={{ padding: "8px 20px 0" }}>
    <div className="row between" style={{ marginBottom: 12, padding: "0 4px", alignItems: "center" }}>
      <span className="section-title">{offset === 0 ? "Today's log" : offset === -1 ? "Yesterday's log" : `${dayName(offset)} log`}</span>
      <LogViewToggle view={view} onChange={onView}/>
    </div>
    {view === "meals" ? (
      <div className="col gap-8">
        {MEAL_SLOTS.map(s => (
          <MealGroupCard key={s.id} slot={s}
            meals={meals.filter(m => m.slot === s.id)}
            onOpen={() => onOpenMeal(s.id)}/>
        ))}
      </div>
    ) : meals.length === 0 ? (
      <div className="card" style={{ padding: 24, textAlign: "center", color: "var(--text-3)" }}>
        <div className="mono" style={{ fontSize: fs(12), letterSpacing: "0.08em", textTransform: "uppercase" }}>No meals logged yet</div>
      </div>
    ) : (
      <div className="col gap-8">
        {meals.map((m) => (
          <SwipeToDelete key={m.id} label={m.name} onDelete={onDeleteMeal && (() => onDeleteMeal(m))}>
            <MealRow meal={m} onClick={() => onMeal(m)}/>
          </SwipeToDelete>
        ))}
      </div>
    )}
  </div>
);
};

// Demo data for past days when the dashboard runs standalone
const demoDayData = (data, offset) => {
  if (offset === 0) return data;
  const meals = offset === -1 ? data.meals : offset === -2 ? data.meals.slice(0, 1) : [];
  const t = meals.reduce((a, m) => ({ kcal: a.kcal + m.kcal, p: a.p + +m.p, c: a.c + +m.c, f: a.f + +m.f }), { kcal: 0, p: 0, c: 0, f: 0 });
  return { ...data, meals, consumed: t.kcal, p: Math.round(t.p), c: Math.round(t.c), f: Math.round(t.f) };
};

const Dashboard = ({ data, layout, onLog, onMeal, view, onView, onOpenMeal, onDeleteMeal }) => {
  const Comp = layout === "split" ? DashSplit : layout === "stacked" ? DashStacked : DashRingFirst;
  const outer = React.useContext(DayContext);
  const [localOffset, setLocalOffset] = React.useState(0);
  const [localView, setLocalView] = React.useState("meals"); // used when no view is passed in (design canvas)
  const inner = <Comp data={outer ? data : demoDayData(data, localOffset)} onLog={onLog} onMeal={onMeal} onDeleteMeal={onDeleteMeal}
    view={view ?? localView} onView={onView ?? setLocalView} onOpenMeal={onOpenMeal || (() => {})}/>;
  if (outer) return <DaySwipe>{inner}</DaySwipe>;
  // Standalone (design canvas): keep day state here so the arrows/swipe still work
  return (
    <DayContext.Provider value={{ offset: localOffset, setOffset: setLocalOffset }}>
      <DaySwipe>{inner}</DaySwipe>
    </DayContext.Provider>
  );
};

// Meal detail screen — list items in this meal slot, allow add more / tap to edit
const MealDetail = ({ slotId, meals, onBack, onEdit, onAdd, onDelete }) => {
  const slot = MEAL_SLOTS.find(s => s.id === slotId) || MEAL_SLOTS[0];
  const items = meals.filter(m => m.slot === slotId);
  const totals = items.reduce((a, m) => ({
    kcal: a.kcal + m.kcal, p: a.p + m.p, c: a.c + m.c, f: a.f + m.f,
  }), { kcal: 0, p: 0, c: 0, f: 0 });

  return (
    <div className="phone-body" style={{ padding: "0 0 110px" }}>
      <div style={{ padding: "10px 20px 14px", display: "flex", alignItems: "center", gap: 12 }}>
        <button onClick={onBack} style={{ width: 36, height: 36, display: "flex", alignItems: "center", justifyContent: "center", borderRadius: 10, color: "var(--text-2)" }}>
          <Icon name="back" size={20}/>
        </button>
        <div style={{ flex: 1 }}>
          <div className="mono up" style={{ fontSize: fs(12), color: "var(--text-3)", letterSpacing: "0.16em" }}>{slot.window}</div>
          <div style={{ fontSize: fs(20), fontWeight: 600, letterSpacing: "-0.01em" }}>{slot.label}</div>
        </div>
        <div style={{
          width: 40, height: 40, borderRadius: 11, background: "var(--accent)", color: "var(--accent-ink)",
          display: "flex", alignItems: "center", justifyContent: "center",
        }}>
          <Icon name={slot.icon} size={18}/>
        </div>
      </div>

      <div style={{ padding: "0 20px 16px" }}>
        <div className="card" style={{ padding: "18px 20px" }}>
          <div className="row between" style={{ alignItems: "baseline" }}>
            <div>
              <div className="mono up" style={{ fontSize: fs(12), color: "var(--text-3)", letterSpacing: "0.16em" }}>MEAL TOTAL</div>
              <div style={{ display: "flex", alignItems: "baseline", gap: 6, marginTop: 4 }}>
                <div className="mono" style={{ fontSize: fs(38), fontWeight: 600, letterSpacing: "-0.03em", lineHeight: 1 }}>{totals.kcal}</div>
                <span className="mono up" style={{ fontSize: fs(12), color: "var(--text-3)", letterSpacing: "0.16em" }}>kcal</span>
              </div>
            </div>
            <div className="mono" style={{ fontSize: fs(12), color: "var(--text-3)", textAlign: "right" }}>
              {items.length} {items.length === 1 ? "item" : "items"}
            </div>
          </div>
          <div className="row gap-12 adapt-stack" style={{ marginTop: 14 }}>
            <MiniMacro label="P" value={Math.round(totals.p)} color="var(--m-protein)"/>
            <MiniMacro label="C" value={Math.round(totals.c)} color="var(--m-carbs)"/>
            <MiniMacro label="F" value={Math.round(totals.f)} color="var(--m-fat)"/>
          </div>
        </div>
      </div>

      <div style={{ padding: "0 20px 16px" }}>
        <button className="btn btn-primary btn-block" onClick={() => onAdd(slotId)}>
          <Icon name="plus" size={18} stroke={2.2}/> Add to {slot.label.toLowerCase()}
        </button>
      </div>

      <div style={{ padding: "8px 20px 0" }}>
        <div className="row between" style={{ marginBottom: 12, padding: "0 4px" }}>
          <span className="section-title">Items</span>
          <span className="mono" style={{ fontSize: fs(12), color: "var(--text-3)" }}>{items.length}</span>
        </div>
        {items.length === 0 ? (
          <div className="card" style={{ padding: 28, textAlign: "center" }}>
            <div style={{ fontSize: fs(14), fontWeight: 600, color: "var(--text-2)" }}>Nothing logged yet</div>
            <div style={{ fontSize: fs(13), color: "var(--text-2)", marginTop: 8 }}>Tap "Add to {slot.label.toLowerCase()}" to start tracking.</div>
          </div>
        ) : (
          <div className="col gap-8">
            {items.map(m => (
              <SwipeToDelete key={m.id} label={m.name} onDelete={onDelete && (() => onDelete(m))}>
                <MealRow meal={m} onClick={() => onEdit(m)}/>
              </SwipeToDelete>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

const MiniMacro = ({ label, value, color }) => (
  <div style={{ flex: 1, padding: "10px 12px", border: "1px solid var(--border)", borderRadius: 10, background: "var(--card-2)" }}>
    <div className="row gap-6">
      <div style={{ width: 6, height: 6, borderRadius: 2, background: color }}/>
      <span className="mono up" style={{ fontSize: fs(12), color: "var(--text-3)", letterSpacing: "0.14em" }}>{label}</span>
    </div>
    <div className="mono" style={{ fontSize: fs(18), fontWeight: 600, letterSpacing: "-0.02em", marginTop: 4 }}>
      {value}<span style={{ fontSize: fs(12), color: "var(--text-3)", marginLeft: 2 }}>g</span>
    </div>
  </div>
);

export { DayContext, dayDate, dayShort, dayName, DayArrow, DaySwipe, DayNav, ScreenHeader, RingHero, Stat, MacroBar, MealRow, MEAL_SLOTS, LogViewToggle, MealGroupCard, DashRingFirst, DashSplit, DashStacked, LogSection, demoDayData, Dashboard, MealDetail, MiniMacro };
