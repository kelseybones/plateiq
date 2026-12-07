// Data layer: accounts, profile and logged meals.
//
// With VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY set (in .env.local), everything is stored in
// Supabase. Without them the app runs in "local mode": the same API, saved in this browser's
// localStorage, so the app stays usable before Supabase is set up. Local mode has no real
// password check and is for development only.

import { createClient } from "@supabase/supabase-js";
import { Capacitor } from "@capacitor/core";

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL;
const SUPABASE_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY;
const supabase = SUPABASE_URL && SUPABASE_KEY ? createClient(SUPABASE_URL, SUPABASE_KEY) : null;
const isLocalMode = !supabase;

// ---- Links in account emails (password reset, sign-up confirmation) ----
// Inside the iPhone app the page address is capacitor://localhost, which an email can't open, so emails
// link to plateiq://auth instead (registered under CFBundleURLTypes in ios/App/App/Info.plist). On the web
// they link back to this site. Both must be listed under Authentication → URL Configuration → Redirect URLs
// in Supabase, or Supabase silently sends people to its Site URL instead.
const APP_LINK = "plateiq://auth";
const authRedirect = () => (Capacitor.isNativePlatform() ? APP_LINK : window.location.origin);

// A password-reset link signs the person in; the app then asks for a new password.
// Tracked here (not only in the App) because on the web Supabase reads the link while the page is still loading.
let recoveryPending = false;
const recoveryListeners = new Set();
const startRecovery = () => { recoveryPending = true; recoveryListeners.forEach(cb => cb()); };
if (supabase) supabase.auth.onAuthStateChange((event) => { if (event === "PASSWORD_RECOVERY") startRecovery(); });
const handledLinks = new Set();

// ---- Dates: meals are stored against a calendar day, "YYYY-MM-DD" in the user's local time ----
const pad = (n) => String(n).padStart(2, "0");
const isoDay = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const startOfToday = () => { const n = new Date(); return new Date(n.getFullYear(), n.getMonth(), n.getDate()); };
const dateFromOffset = (offset) => { const t = startOfToday(); return new Date(t.getFullYear(), t.getMonth(), t.getDate() + offset); };
const dayFromOffset = (offset) => isoDay(dateFromOffset(offset));

// Only these profile fields are stored; name parts, initials, email and streak are derived
// weight / startWeight / targetWeight are always stored in lb, heightCm in cm; `units` only changes how they're shown
// weightLog: [{ day: "YYYY-MM-DD", lb }], oldest first, at most one per day. progressLayout: Progress section order/visibility.
const PROFILE_FIELDS = ["name", "goal", "calorieGoal", "pGoal", "cGoal", "fGoal", "weight", "startWeight", "targetWeight", "heightCm", "level", "bodyFat", "units", "weightLog", "progressLayout"];
const storedProfile = (p) => Object.fromEntries(PROFILE_FIELDS.filter(k => p[k] !== undefined).map(k => [k, p[k]]));

// Profile changes for recording a weigh-in: sets the current weight and adds (or replaces) that day's log entry
const withWeight = (profile, lb, day = isoDay(new Date())) => ({
  weight: lb,
  weightLog: [...(profile.weightLog || []).filter(e => e.day !== day), { day, lb }]
    .sort((a, b) => a.day.localeCompare(b.day)),
});

const MEAL_FIELDS = ["slot", "time", "name", "grams", "unit", "kcal", "p", "c", "f"];
const NUMERIC = new Set(["grams", "kcal", "p", "c", "f"]);
const mealFromRow = (r) => {
  const m = { id: r.id, day: r.day, _food: r.food || null };
  for (const k of MEAL_FIELDS) m[k] = NUMERIC.has(k) && r[k] != null ? Number(r[k]) : r[k];
  return m;
};
const mealToRow = (m) => {
  const r = { food: m._food || null };
  for (const k of MEAL_FIELDS) r[k] = m[k] ?? null;
  return r;
};

// ---- Supabase backend ----
const toUser = (u) => ({ id: u.id, email: u.email, pendingEmail: u.new_email || null, createdAt: u.created_at, meta: u.user_metadata || {} });

const remote = {
  async getUser() {
    const { data } = await supabase.auth.getSession();
    return data.session ? toUser(data.session.user) : null;
  },
  onAuthChange(cb) {
    const { data } = supabase.auth.onAuthStateChange((_event, session) => cb(session ? toUser(session.user) : null));
    return () => data.subscription.unsubscribe();
  },
  async signUp({ email, password, profile }) {
    // The plan rides along in user metadata, so it survives email confirmation and is saved on first sign-in
    const { data, error } = await supabase.auth.signUp({
      email, password,
      options: { data: { pending_profile: storedProfile(profile) }, emailRedirectTo: authRedirect() },
    });
    if (error) throw error;
    if (!data.session) return { needsConfirmation: true };
    await remote.saveProfile(data.user.id, profile);
    return { user: toUser(data.user) };
  },
  async signIn({ email, password }) {
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw error;
    return { user: toUser(data.user) };
  },
  async resetPassword(email) {
    const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: authRedirect() });
    if (error) throw error;
  },
  // Calls cb when a password-reset link has signed someone in (straight away if one already has)
  onPasswordRecovery(cb) {
    recoveryListeners.add(cb);
    if (recoveryPending) cb();
    return () => recoveryListeners.delete(cb);
  },
  async updatePassword(password) {
    const { error } = await supabase.auth.updateUser({ password });
    if (error) throw error;
    recoveryPending = false;
  },
  finishRecovery() { recoveryPending = false; },
  // Supabase emails a confirmation link (to the new address, and to the old one too while
  // "Secure email change" is on). The address only changes once the link is opened.
  async changeEmail(email) {
    const { data, error } = await supabase.auth.updateUser({ email: email.trim() }, { emailRedirectTo: authRedirect() });
    if (error) throw error;
    return { user: toUser(data.user), needsConfirmation: data.user.email !== email.trim().toLowerCase() };
  },
  // iPhone app only: an email link opened the app (plateiq://auth#access_token=…&type=recovery).
  // On the web, supabase-js reads the link from the page address by itself.
  async openAuthLink(url) {
    if (!url || !url.startsWith(APP_LINK) || handledLinks.has(url)) return;
    handledLinks.add(url);
    const u = new URL(url);
    const params = new URLSearchParams(u.hash.slice(1));
    u.searchParams.forEach((v, k) => params.set(k, v));
    if (params.get("error_description")) throw new Error(params.get("error_description"));
    if (params.get("code")) {
      const { error } = await supabase.auth.exchangeCodeForSession(params.get("code"));
      if (error) throw error;
    } else if (params.get("access_token") && params.get("refresh_token")) {
      const { error } = await supabase.auth.setSession({
        access_token: params.get("access_token"), refresh_token: params.get("refresh_token"),
      });
      if (error) throw error;
    } else return;
    if (params.get("type") === "recovery") startRecovery();
  },
  async signOut() {
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
  },
  async loadProfile(user) {
    const { data, error } = await supabase.from("profiles").select("data").eq("id", user.id).maybeSingle();
    if (error) throw error;
    if (data) return data.data;
    const pending = user.meta.pending_profile;
    if (pending) { await remote.saveProfile(user.id, pending); return pending; }
    return null;
  },
  async saveProfile(userId, profile) {
    const { error } = await supabase.from("profiles")
      .upsert({ id: userId, data: storedProfile(profile), updated_at: new Date().toISOString() });
    if (error) throw error;
  },
  async loadMeals(userId, fromDay, toDay) {
    const { data, error } = await supabase.from("meals").select("*")
      .eq("user_id", userId).gte("day", fromDay).lte("day", toDay).order("time");
    if (error) throw error;
    return data.map(mealFromRow);
  },
  async addMeal(userId, day, entry) {
    const { data, error } = await supabase.from("meals")
      .insert({ ...mealToRow(entry), id: crypto.randomUUID(), user_id: userId, day })
      .select().single();
    if (error) throw error;
    return mealFromRow(data);
  },
  async updateMeal(userId, entry) {
    const { data, error } = await supabase.from("meals")
      .update(mealToRow(entry)).eq("id", entry.id).eq("user_id", userId)
      .select().single();
    if (error) throw error;
    return mealFromRow(data);
  },
  async deleteMeal(userId, id) {
    const { error } = await supabase.from("meals").delete().eq("id", id).eq("user_id", userId);
    if (error) throw error;
  },
  // Permanently deletes the signed-in account; its profile and meals go with it (see delete_account in schema.sql)
  async deleteAccount() {
    const { error } = await supabase.rpc("delete_account");
    if (error) {
      if (error.code === "PGRST202") throw new Error("Account deletion isn't set up in the database yet (run the delete_account part of supabase/schema.sql)");
      throw error;
    }
    await supabase.auth.signOut({ scope: "local" });
  },
};

// ---- Local backend (this browser only) ----
const LS = "plateiq.local.";
const read = (k, fallback) => { try { return JSON.parse(localStorage.getItem(LS + k)) ?? fallback; } catch { return fallback; } };
const write = (k, v) => localStorage.setItem(LS + k, JSON.stringify(v));
const listeners = new Set();
const emit = (user) => listeners.forEach(cb => cb(user));
const normEmail = (e) => e.trim().toLowerCase();

const local = {
  async getUser() { return read("session", null); },
  onAuthChange(cb) { listeners.add(cb); return () => listeners.delete(cb); },
  async signUp({ email, profile }) {
    const users = read("users", {});
    const key = normEmail(email);
    if (users[key]) throw new Error("An account with that email already exists on this device. Sign in instead.");
    const user = { id: crypto.randomUUID(), email: key, createdAt: new Date().toISOString(), meta: {} };
    users[key] = user;
    write("users", users);
    write(`profile.${user.id}`, storedProfile(profile));
    write("session", user);
    emit(user);
    return { user };
  },
  async signIn({ email }) {
    const user = read("users", {})[normEmail(email)];
    if (!user) throw new Error("No account with that email on this device.");
    write("session", user);
    emit(user);
    return { user };
  },
  async resetPassword() { throw new Error("Password reset needs Supabase to be connected."); },
  onPasswordRecovery() { return () => {}; },
  async updatePassword() { throw new Error("Password reset needs Supabase to be connected."); },
  finishRecovery() {},
  async changeEmail(email) {
    const users = read("users", {});
    const session = read("session", null);
    const key = normEmail(email);
    if (users[key]) throw new Error("An account with that email already exists on this device.");
    const user = { ...session, email: key };
    delete users[session.email];
    users[key] = user;
    write("users", users);
    write("session", user);
    emit(user);
    return { user, needsConfirmation: false };
  },
  async openAuthLink() {},
  async signOut() { localStorage.removeItem(LS + "session"); emit(null); },
  async loadProfile(user) { return read(`profile.${user.id}`, null); },
  async saveProfile(userId, profile) { write(`profile.${userId}`, storedProfile(profile)); },
  async loadMeals(userId, fromDay, toDay) {
    return read(`meals.${userId}`, []).filter(m => m.day >= fromDay && m.day <= toDay)
      .sort((a, b) => (a.time || "").localeCompare(b.time || ""));
  },
  async addMeal(userId, day, entry) {
    const saved = { ...entry, id: crypto.randomUUID(), day };
    write(`meals.${userId}`, [...read(`meals.${userId}`, []), saved]);
    return saved;
  },
  async updateMeal(userId, entry) {
    const all = read(`meals.${userId}`, []);
    const saved = { ...all.find(m => m.id === entry.id), ...entry };
    write(`meals.${userId}`, all.map(m => m.id === entry.id ? saved : m));
    return saved;
  },
  async deleteMeal(userId, id) {
    write(`meals.${userId}`, read(`meals.${userId}`, []).filter(m => m.id !== id));
  },
  async deleteAccount() {
    const session = read("session", null);
    if (!session) return;
    const users = read("users", {});
    delete users[normEmail(session.email)];
    write("users", users);
    for (const k of [`profile.${session.id}`, `meals.${session.id}`, "session"]) localStorage.removeItem(LS + k);
    emit(null);
  },
};

const api = supabase ? remote : local;

export { api, isLocalMode, withWeight, isoDay, startOfToday, dateFromOffset, dayFromOffset };
