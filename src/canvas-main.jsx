// Design canvas: every screen laid out as artboards (was "PlateIQ Canvas.html")
import React from "react";
import ReactDOM from "react-dom/client";
import "./fonts.js";
import "./styles.css";
import { DesignCanvas, DCSection, DCArtboard } from "./design-canvas.jsx";
import { StatusBar, TabBar } from "./primitives.jsx";
import { calcTargets, StepWelcome, StepBody, StepGoal, StepTarget, StepPlan } from "./onboarding.jsx";
import { Dashboard } from "./dashboard.jsx";
import { FoodLog, FoodDetail } from "./food-log.jsx";
import { MacroBreakdown } from "./macros.jsx";
import { Progress } from "./progress.jsx";
import { Settings } from "./settings.jsx";
import { dayFromOffset } from "./data.js";

const SAMPLE_DATA = {
  consumed: 1290, calorieGoal: 2800,
  p: 118, c: 160, f: 38,
  pGoal: 180, cGoal: 320, fGoal: 90,
  meals: [
    { id: "m1", name: "Whey isolate + oats",      slot: "breakfast", time: "08:24", kcal: 410, p: 38, c: 52, f: 6 },
    { id: "m2", name: "Chicken, rice & broccoli", slot: "lunch",     time: "13:10", kcal: 612, p: 58, c: 72, f: 8 },
    { id: "m3", name: "Greek yogurt + banana",    slot: "snack",     time: "16:45", kcal: 268, p: 22, c: 36, f: 1 },
  ],
};
const OB_TARGETS = calcTargets({ weightLb: 180, heightCm: 180, level: "very", goal: "muscle" });
const PROFILE = {
  goal: "muscle", calorieGoal: 2800, pGoal: 180, cGoal: 320, fGoal: 90,
  name: "Alex Kowalski", initials: "AK", email: "alex@example.com", since: "Jan 2026",
  weight: 180, heightCm: 180, level: "very", units: "metric",
};

// Sample history for the Progress artboard: ~6 weeks of logs and weekly weigh-ins (made up, canvas only)
const SAMPLE_PROGRESS = (() => {
  const mealsByDay = {}, weightLog = [];
  for (let i = 0; i < 45; i++) {
    const day = dayFromOffset(-i);
    if (i % 9 === 8) { mealsByDay[day] = []; continue; }
    const kcal = Math.round(2800 + Math.sin(i * 1.3) * 220 + Math.cos(i * 0.7) * 120);
    mealsByDay[day] = [{ id: `s${i}`, kcal, p: 175 + Math.round(Math.sin(i) * 15), c: 310, f: 88 }];
    if (i % 7 === 0) weightLog.unshift({ day, lb: +(180 - i * 0.05 + Math.sin(i) * 0.4).toFixed(1) });
  }
  return { mealsByDay, profile: { ...PROFILE, weightLog, streak: 7 } };
})();

// Wrap in phone shell for canvas display
const PhoneFrame = ({ children, label }) => (
  <div className="phone canvas-phone" data-screen-label={label}>
    <StatusBar/>
    {children}
  </div>
);

// Onboarding step renderers (no router state)
const ObStep = ({ step, total, children }) => (
  <div className="phone-body" style={{ display: "flex", flexDirection: "column" }}>
    <div style={{ padding: "8px 24px 0", display: "flex", alignItems: "center", gap: 16 }}>
      <div style={{ width: 36 }}/>
      <div style={{ flex: 1, display: "flex", gap: 6 }}>
        {Array.from({ length: total }).map((_, i) => (
          <div key={i} style={{ flex: 1, height: 3, borderRadius: 2, background: i <= step ? "var(--accent)" : "var(--border)" }}/>
        ))}
      </div>
      <div className="mono" style={{ fontSize: 11, color: "var(--text-3)", width: 36, textAlign: "right" }}>
        {String(step + 1).padStart(2, "0")}/{String(total).padStart(2, "0")}
      </div>
    </div>
    {children}
  </div>
);

// Helper to display the food detail directly
const FoodDetailWrap = () => {
  const food = { id: "f1", name: "Chicken breast, grilled", brand: "Generic", servingG: 100, servingLabel: "100 g", kcal: 165, p: 31, c: 0, f: 3.6, freq: 18 };
  return <FoodDetail food={food} mealSlot="lunch" onBack={()=>{}} onLog={()=>{}}/>;
};

const CanvasApp = () => (
  <DesignCanvas title="PlateIQ" subtitle="High-fidelity prototype · all screens + variations">
    <DCSection id="onb" title="Onboarding · 4 steps (+1 for fat loss)">
      <DCArtboard id="ob1" label="01 Welcome" width={390} height={844}>
        <PhoneFrame label="01 Welcome">
          <ObStep step={0} total={4}><StepWelcome onNext={() => {}}/></ObStep>
        </PhoneFrame>
      </DCArtboard>
      <DCArtboard id="ob2" label="02 About you" width={390} height={844}>
        <PhoneFrame label="02 About you">
          <ObStep step={1} total={4}>
            <StepBody weight="180" onWeight={()=>{}} height="180" onHeight={()=>{}} level="very" onLevel={()=>{}} onNext={()=>{}}/>
          </ObStep>
        </PhoneFrame>
      </DCArtboard>
      <DCArtboard id="ob3" label="03 Goal" width={390} height={844}>
        <PhoneFrame label="03 Goal">
          <ObStep step={2} total={4}><StepGoal value="muscle" onChange={() => {}} onNext={() => {}}/></ObStep>
        </PhoneFrame>
      </DCArtboard>
      <DCArtboard id="ob3b" label="03b Goal weight · fat loss only" width={390} height={844}>
        <PhoneFrame label="03b Goal weight">
          <ObStep step={3} total={5}><StepTarget weight="180" target="165" onTarget={()=>{}} onNext={()=>{}}/></ObStep>
        </PhoneFrame>
      </DCArtboard>
      <DCArtboard id="ob4" label="04 Your plan" width={390} height={844}>
        <PhoneFrame label="04 Your plan">
          <ObStep step={3} total={4}><StepPlan targets={OB_TARGETS} onNext={()=>{}}/></ObStep>
        </PhoneFrame>
      </DCArtboard>
    </DCSection>

    <DCSection id="dash" title="Dashboard">
      <DCArtboard id="d3" label="Dashboard · Stacked" width={390} height={844}>
        <PhoneFrame label="Dashboard · Stacked">
          <div className="phone-body">
            <Dashboard data={SAMPLE_DATA} layout="stacked" onLog={()=>{}} onMeal={()=>{}}/>
          </div>
          <TabBar active="home" onChange={()=>{}} onPlus={()=>{}}/>
        </PhoneFrame>
      </DCArtboard>
    </DCSection>

    <DCSection id="log" title="Food logging">
      <DCArtboard id="l1" label="Search & recents" width={390} height={844}>
        <PhoneFrame label="Food search">
          <FoodLog onClose={()=>{}} onAdd={()=>{}} mealSlot="lunch" setMealSlot={()=>{}}/>
        </PhoneFrame>
      </DCArtboard>
      <DCArtboard id="l2" label="Detail / edit" width={390} height={844}>
        <PhoneFrame label="Food detail">
          <FoodDetailWrap/>
        </PhoneFrame>
      </DCArtboard>
    </DCSection>

    <DCSection id="mac" title="Macro breakdown">
      <DCArtboard id="mc3" label="Macros · Radial rings" width={390} height={844}>
        <PhoneFrame label="Macros · Radial">
          <div className="phone-body">
            <MacroBreakdown data={SAMPLE_DATA} variant="radial"/>
          </div>
          <TabBar active="macros" onChange={()=>{}} onPlus={()=>{}}/>
        </PhoneFrame>
      </DCArtboard>
    </DCSection>

    <DCSection id="prog" title="Progress & settings">
      <DCArtboard id="p1" label="Progress tracking" width={390} height={844}>
        <PhoneFrame label="Progress">
          <div className="phone-body">
            <Progress profile={SAMPLE_PROGRESS.profile} mealsByDay={SAMPLE_PROGRESS.mealsByDay}/>
          </div>
          <TabBar active="progress" onChange={()=>{}} onPlus={()=>{}}/>
        </PhoneFrame>
      </DCArtboard>
      <DCArtboard id="s1" label="Settings & profile" width={390} height={844}>
        <PhoneFrame label="Settings">
          <div className="phone-body">
            <Settings data={PROFILE} onUpdate={()=>{}}/>
          </div>
          <TabBar active="profile" onChange={()=>{}} onPlus={()=>{}}/>
        </PhoneFrame>
      </DCArtboard>
    </DCSection>
  </DesignCanvas>
);

ReactDOM.createRoot(document.getElementById("root")).render(<CanvasApp/>);
