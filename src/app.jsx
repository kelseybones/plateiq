import React from "react";
import { fs } from "./type.js";
import { Capacitor } from "@capacitor/core";
import { App as CapApp } from "@capacitor/app";
import { api, dayFromOffset } from "./data.js";
import { DayContext, Dashboard, MealDetail } from "./dashboard.jsx";
import { FoodLog, TIME_FOR_SLOT } from "./food-log.jsx";
import { Icon } from "./icons.jsx";
import { MacroBreakdown } from "./macros.jsx";
import { Onboarding, NewPasswordForm } from "./onboarding.jsx";
import { StatusBar, TabBar } from "./primitives.jsx";
import { Progress } from "./progress.jsx";
import { Settings } from "./settings.jsx";
import { haptic, confirmAction } from "./native.js";
import { useTweaks, TweaksPanel, TweakSection, TweakRadio, TweakColor } from "./tweaks-panel.jsx";
// Main App shell — phone with state, routing, auth gate, tweaks

const HISTORY_DAYS = 90; // days of meals loaded at sign-in; older days load when you navigate to them

// Consecutive days with something logged, counting back from today (or yesterday if today is empty)
const calcStreak = (mealsByDay) => {
  let offset = (mealsByDay[dayFromOffset(0)] || []).length ? 0 : -1;
  let streak = 0;
  while ((mealsByDay[dayFromOffset(offset)] || []).length) { streak++; offset--; }
  return streak;
};

// Profile as stored + fields derived from the account
const fullProfile = (profile, user, streak) => {
  const name = profile.name || user.email.split("@")[0];
  const parts = name.trim().split(/\s+/);
  return {
    ...profile,
    name,
    firstName: parts[0],
    initials: parts.slice(0, 2).map(s => s[0]?.toUpperCase() || "").join(""),
    email: user.email,
    pendingEmail: user.pendingEmail,
    since: new Date(user.createdAt || Date.now()).toLocaleDateString("en-GB", { month: "short", year: "numeric" }),
    streak,
  };
};

const App = () => {
  const [tw] = useTweaks(/*EDITMODE-BEGIN*/{
    "accent": "#C6FF3A",
    "theme": "dark",
    "dashLayout": "stacked",
    "macroChart": "radial"
  }/*EDITMODE-END*/);

  React.useEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = tw.theme;
    root.style.setProperty("--accent", tw.accent);
    const hex = tw.accent.replace("#", "");
    const r = parseInt(hex.slice(0,2), 16) / 255;
    const g = parseInt(hex.slice(2,4), 16) / 255;
    const b = parseInt(hex.slice(4,6), 16) / 255;
    const lum = 0.299*r + 0.587*g + 0.114*b;
    root.style.setProperty("--accent-ink", lum > 0.6 ? "#0a0b0d" : "#ffffff");
    root.style.setProperty("--m-protein", tw.accent);
  }, [tw.accent, tw.theme]);

  // ---- Account and stored data ----
  const [user, setUser] = React.useState(undefined);       // undefined = still checking, null = signed out
  const [profile, setProfile] = React.useState(undefined); // undefined = loading, null = none saved yet
  const [mealsByDay, setMealsByDay] = React.useState({});  // { "YYYY-MM-DD": [meal, ...] }
  const [error, setError] = React.useState("");

  React.useEffect(() => {
    api.getUser().then(setUser);
    return api.onAuthChange(setUser);
  }, []);

  // A password-reset email link signs the person in; ask for a new password before anything else
  const [recovering, setRecovering] = React.useState(false);
  React.useEffect(() => api.onPasswordRecovery(() => setRecovering(true)), []);

  // iPhone app: email links (plateiq://auth…) open the app; hand them to the data layer to sign in
  React.useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    const open = (url) => api.openAuthLink(url).catch(e => setError(`That email link didn't work: ${e.message}. Ask for a new one.`));
    const listener = CapApp.addListener("appUrlOpen", ({ url }) => open(url));
    CapApp.getLaunchUrl().then(r => open(r?.url)).catch(() => {});
    return () => { listener.then(h => h.remove()); };
  }, []);

  const userId = user?.id;
  React.useEffect(() => {
    if (!user) { setProfile(undefined); setMealsByDay({}); return; }
    let cancelled = false;
    setProfile(undefined);
    const from = dayFromOffset(-(HISTORY_DAYS - 1)), to = dayFromOffset(0);
    Promise.all([api.loadProfile(user), api.loadMeals(user.id, from, to)])
      .then(([p, meals]) => {
        if (cancelled) return;
        const byDay = {};
        for (let i = 0; i < HISTORY_DAYS; i++) byDay[dayFromOffset(-i)] = [];
        for (const m of meals) (byDay[m.day] ||= []).push(m);
        setMealsByDay(byDay);
        setProfile(p);
      })
      .catch(e => { if (!cancelled) { setError(`Couldn't load your data: ${e.message}`); setProfile(null); } });
    return () => { cancelled = true; };
  }, [userId]);

  // Meals are stored per calendar day; the dashboard swipes between days (0 = today, -1 = yesterday …)
  const [dayOffset, setDayOffset] = React.useState(0);
  const dayKey = dayFromOffset(dayOffset);
  const meals = mealsByDay[dayKey] || [];

  // Days older than the initial load are fetched when you navigate to them
  React.useEffect(() => {
    if (!user || profile === undefined || dayKey in mealsByDay) return;
    api.loadMeals(user.id, dayKey, dayKey)
      .then(list => setMealsByDay(all => ({ ...all, [dayKey]: list })))
      .catch(e => setError(`Couldn't load that day: ${e.message}`));
  }, [dayKey, userId, profile]);

  const setDayMeals = (day, fn) => setMealsByDay(all => ({ ...all, [day]: fn(all[day] || []) }));
  const [tab, setTab] = React.useState("home");

  // Routing within the home stack
  // route can be: { name: 'home' } | { name: 'mealDetail', slot } | { name: 'log', slot, custom?, quick?, editing? }
  const [route, setRoute] = React.useState({ name: "home" });
  const [mealSlot, setMealSlot] = React.useState("lunch");
  const [logView, setLogView] = React.useState("meals");

  const totals = meals.reduce((acc, m) => ({
    kcal: acc.kcal + m.kcal, p: acc.p + (+m.p), c: acc.c + (+m.c), f: acc.f + (+m.f),
  }), { kcal: 0, p: 0, c: 0, f: 0 });

  const me = user && profile ? fullProfile(profile, user, calcStreak(mealsByDay)) : null;

  const data = me && {
    consumed: Math.round(totals.kcal),
    calorieGoal: me.calorieGoal,
    p: Math.round(totals.p), c: Math.round(totals.c), f: Math.round(totals.f),
    pGoal: me.pGoal, cGoal: me.cGoal, fGoal: me.fGoal,
    meals,
    name: me.firstName, streak: me.streak,
    weight: me.weight, targetWeight: me.targetWeight,
  };

  const backTo = (slot) => {
    if (route.fromMealDetail) setRoute({ name: "mealDetail", slot });
    else setRoute({ name: "home" });
    setTab("home");
  };

  // Saves go to the server first; the screen updates once they succeed
  // A light "done" buzz on success, an error buzz on failure (iPhone only)
  const save = async (fn, failMsg, { quiet = false } = {}) => {
    setError("");
    try { await fn(); if (!quiet) haptic.success(); return true; }
    catch (e) { haptic.error(); setError(`${failMsg}: ${e.message}`); return false; }
  };

  const handleAddMeal = async (entry) => {
    const day = dayKey;
    // Logging to an earlier day: "now" isn't meaningful, so use the meal's typical time
    const toSave = dayOffset === 0 ? entry : { ...entry, time: TIME_FOR_SLOT[entry.slot] || entry.time };
    if (await save(async () => {
      const saved = await api.addMeal(user.id, day, toSave);
      setDayMeals(day, m => [...m, saved]);
    }, "Couldn't save that food")) backTo(route.slot);
  };

  const handleUpdateMeal = async (entry) => {
    const day = dayKey;
    if (await save(async () => {
      const saved = await api.updateMeal(user.id, entry);
      setDayMeals(day, m => m.map(x => x.id === saved.id ? saved : x));
    }, "Couldn't update that food")) backTo(entry.slot);
  };

  // Swipe-to-delete in a list: remove it and stay on the same screen
  const handleSwipeDelete = (entry) => {
    const day = dayKey;
    return save(async () => {
      await api.deleteMeal(user.id, entry.id);
      setDayMeals(day, m => m.filter(x => x.id !== entry.id));
    }, "Couldn't delete that food");
  };

  const handleDeleteMeal = async (entry) => {
    const day = dayKey;
    if (await save(async () => {
      await api.deleteMeal(user.id, entry.id);
      setDayMeals(day, m => m.filter(x => x.id !== entry.id));
    }, "Couldn't delete that food")) backTo(entry.slot);
  };

  // Resolves true once saved, so editors can close
  const handleUpdateProfile = (next) => save(async () => {
    await api.saveProfile(user.id, next);
    setProfile(next);
  }, "Couldn't save your profile");

  // Resolves { needsConfirmation } once requested, or null if it failed
  const handleChangeEmail = async (email) => {
    let result = null;
    await save(async () => {
      result = await api.changeEmail(email);
      setUser(result.user);
    }, "Couldn't change your email");
    return result;
  };

  const resetNav = () => { setTab("home"); setRoute({ name: "home" }); setDayOffset(0); setLogView("meals"); };

  const handleSignOut = async () => {
    if (!await confirmAction({ title: "Sign out of PlateIQ?", message: "Your plan and food log stay saved to your account.", action: "Sign out" })) return;
    if (await save(() => api.signOut(), "Couldn't sign out", { quiet: true })) resetNav();
  };

  const handleDeleteAccount = async () => {
    const ok = await save(() => api.deleteAccount(), "Couldn't delete your account");
    if (ok) { resetNav(); setUser(null); }
    return ok;
  };

  const openLog = (slot, opts = {}) => {
    if (slot) setMealSlot(slot);
    setRoute({ name: "log", slot: slot || mealSlot, ...opts });
  };

  const openMealDetail = (slot) => {
    setMealSlot(slot);
    setRoute({ name: "mealDetail", slot });
  };

  const editEntry = (entry, fromMealDetail) => {
    setMealSlot(entry.slot);
    setRoute({ name: "log", slot: entry.slot, editing: entry, fromMealDetail });
  };

  // Back from food log: return to mealDetail if we came from there, else home
  const backFromLog = () => {
    if (route.fromMealDetail) setRoute({ name: "mealDetail", slot: route.slot || mealSlot });
    else setRoute({ name: "home" });
  };

  const loading = user === undefined || (user && profile === undefined);
  const onboarded = !!me;
  const logging = route.name === "log";
  const inMealDetail = route.name === "mealDetail";
  const showTabbar = onboarded && !logging;

  return (
    <div className="stage">
      <BackdropDots/>
      <a href="canvas.html" className="desktop-only" style={{
        position: "fixed", top: 16, right: 16, zIndex: 50,
        padding: "10px 14px", borderRadius: 999,
        background: "var(--card)", border: "1px solid var(--border)",
        color: "var(--text)", fontFamily: "var(--f-mono)", fontSize: fs(12),
        letterSpacing: "0.12em", textTransform: "uppercase", textDecoration: "none",
        display: "flex", alignItems: "center", gap: 8,
      }}>
        <Icon name="chart" size={14}/> All screens
      </a>
      <div className="phone" data-screen-label={
        user && recovering ? "New password" :
        loading ? "Loading" :
        !onboarded ? "Onboarding" :
        logging ? "Food log" :
        inMealDetail ? "Meal detail" :
        tab === "home" ? "Dashboard" :
        tab === "log" ? "Food log" :
        tab === "macros" ? "Macros" :
        tab === "progress" ? "Progress" :
        "Settings"
      }>
        {error && <ErrorBanner message={error} onClose={() => setError("")}/>}
        {user && recovering ? (
          <>
            <StatusBar/>
            <NewPasswordForm email={user.email}
              onSave={async (password) => { await api.updatePassword(password); setRecovering(false); }}
              onSkip={() => { api.finishRecovery(); setRecovering(false); }}/>
          </>
        ) : loading ? (
          <Loading/>
        ) : !onboarded ? (
          <Onboarding key={userId || "signed-out"} needsProfile={!!user}
            onProfileCreated={handleUpdateProfile}/>
        ) : (
          <>
            <StatusBar/>
            {logging ? (
              <FoodLog
                onClose={backFromLog}
                onAdd={handleAddMeal}
                onUpdate={handleUpdateMeal}
                onDelete={handleDeleteMeal}
                mealSlot={mealSlot}
                setMealSlot={setMealSlot}
                editing={route.editing}
                custom={route.custom}
                quick={route.quick}
                mealsByDay={mealsByDay}
              />
            ) : inMealDetail ? (
              <MealDetail
                slotId={route.slot}
                meals={meals}
                onBack={() => setRoute({ name: "home" })}
                onEdit={(m) => editEntry(m, true)}
                onDelete={handleSwipeDelete}
                onAdd={(slot) => { setMealSlot(slot); setRoute({ name: "log", slot, fromMealDetail: true }); }}
              />
            ) : (
              <div className="phone-body">
                {tab === "home" && (
                  <DayContext.Provider value={{ offset: dayOffset, setOffset: setDayOffset }}>
                  <Dashboard data={data} layout={tw.dashLayout}
                    onLog={() => openLog()}
                    onMeal={(m) => editEntry(m, false)}
                    onDeleteMeal={handleSwipeDelete}
                    view={logView} onView={setLogView}
                    onOpenMeal={openMealDetail}
                  />
                  </DayContext.Provider>
                )}
                {tab === "log" && <FoodLogStub onLog={() => openLog()}/>}
                {tab === "macros" && <MacroBreakdown data={data} variant={tw.macroChart} mealsByDay={mealsByDay} profile={me}/>}
                {tab === "progress" && <Progress profile={me} mealsByDay={mealsByDay} onUpdate={handleUpdateProfile}/>}
                {tab === "profile" && <Settings data={me} onUpdate={handleUpdateProfile} onSignOut={handleSignOut} onDeleteAccount={handleDeleteAccount} onChangeEmail={handleChangeEmail}/>}
              </div>
            )}
            {showTabbar && (
              <TabBar active={tab} onChange={(t) => { setTab(t); setRoute({ name: "home" }); }} onPlus={() => openLog()}/>
            )}
          </>
        )}
      </div>
    </div>
  );
};

const Loading = () => (
  <div role="status" aria-label="Loading" style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", height: "100%" }}>
    <div className="mono up" style={{ fontSize: fs(12), color: "var(--text-3)", letterSpacing: "0.16em" }}>Loading…</div>
  </div>
);

const ErrorBanner = ({ message, onClose }) => (
  <div role="alert" style={{
    position: "absolute", top: "calc(env(safe-area-inset-top, 0px) + 52px)", left: 16, right: 16, zIndex: 20,
    padding: "12px 14px", borderRadius: 12, display: "flex", gap: 10, alignItems: "flex-start",
    background: "var(--card)", border: "1px solid var(--danger)", color: "var(--text)", fontSize: fs(13), lineHeight: 1.4,
  }}>
    <span style={{ flex: 1 }}>{message}</span>
    <button type="button" aria-label="Dismiss" onClick={onClose} style={{ color: "var(--text-2)", fontSize: fs(16), lineHeight: 1 }}>×</button>
  </div>
);

const FoodLogStub = ({ onLog }) => {
  React.useEffect(() => {
    const t = setTimeout(onLog, 50);
    return () => clearTimeout(t);
  }, []);
  return null;
};

const BackdropDots = () => (
  <div className="desktop-only" style={{
    position: "fixed", inset: 0, pointerEvents: "none",
    backgroundImage: "radial-gradient(circle, var(--border) 1px, transparent 1px)",
    backgroundSize: "32px 32px",
    opacity: 0.35,
    maskImage: "radial-gradient(ellipse at center, black 30%, transparent 70%)",
    WebkitMaskImage: "radial-gradient(ellipse at center, black 30%, transparent 70%)",
  }}/>
);

const TweaksUI = () => {
  const ACCENTS = ["#C6FF3A", "#3B82F6", "#FF5A1F", "#FF2D55", "#A78BFA"];
  return (
    <TweaksPanel title="PlateIQ tweaks">
      <TweakSection label="Theme">
        <TweakRadio tweakKey="theme" options={[["dark", "Dark"], ["light", "Light"]]}/>
      </TweakSection>
      <TweakSection label="Accent color">
        <TweakColor tweakKey="accent" options={ACCENTS}/>
      </TweakSection>
      <TweakSection label="Dashboard layout">
        <TweakRadio tweakKey="dashLayout" options={[["ring", "Ring"], ["split", "Split"], ["stacked", "Stacked"]]}/>
      </TweakSection>
      <TweakSection label="Macro chart">
        <TweakRadio tweakKey="macroChart" options={[["donut", "Donut"], ["bar", "Bar"], ["radial", "Radial"]]}/>
      </TweakSection>
    </TweaksPanel>
  );
};

export { App, TweaksUI };
