// iPhone-only touches: haptics, the iPhone's text size (Dynamic Type), tap-the-clock-to-scroll-up,
// and the standard "are you sure?" sheet. Everything here does nothing harmful in a browser.
import { Capacitor } from "@capacitor/core";
import { App as CapApp } from "@capacitor/app";
import { Haptics, ImpactStyle, NotificationType } from "@capacitor/haptics";
import { TextZoom } from "@capacitor/text-zoom";
import { ActionSheet, ActionSheetButtonStyle } from "@capacitor/action-sheet";
import "@capacitor/status-bar"; // registers the plugin that reports taps on the status bar ("statusTap")

const native = Capacitor.isNativePlatform();
const quiet = (p) => { p?.catch?.(() => {}); };

// ---- Haptics: light, Apple-style feedback. Silent when the phone's vibration is off. ----
const haptic = {
  tap: () => native && quiet(Haptics.impact({ style: ImpactStyle.Light })),       // buttons that do something
  select: () => native && quiet(Haptics.selectionChanged()),                       // picking an option, switches, chips
  success: () => native && quiet(Haptics.notification({ type: NotificationType.Success })), // saved / logged
  warning: () => native && quiet(Haptics.notification({ type: NotificationType.Warning })), // something destructive
  error: () => native && quiet(Haptics.notification({ type: NotificationType.Error })),     // something failed
};

// ---- Text size (Dynamic Type) ----
// iPhone Settings → Display & Brightness → Text Size (and Accessibility → Larger Text).
// 1 = the iPhone default. We never go smaller than the design (12px minimum stays) and cap
// the largest accessibility sizes so screens stay usable; layouts switch to stacked versions
// from "large" upwards (see styles.css, html[data-text="large"]).
const MAX_SCALE = 1.8;
const applyTextScale = (raw) => {
  const s = Math.min(MAX_SCALE, Math.max(1, +raw || 1));
  const root = document.documentElement;
  root.style.setProperty("--ts", s.toFixed(3));
  // Big display numbers grow more gently, like Apple's large titles
  root.style.setProperty("--ts-lg", (1 + (s - 1) * 0.5).toFixed(3));
  root.dataset.text = s >= 1.5 ? "xlarge" : s >= 1.2 ? "large" : "default";
};

const initTextSize = () => {
  // Browser preview: ?ts=1.4 shows how a bigger iPhone text size looks
  const fromUrl = new URLSearchParams(location.search).get("ts");
  applyTextScale(fromUrl || 1);
  if (!native) return;
  const read = () => TextZoom.getPreferred().then(r => applyTextScale(r.value)).catch(() => {});
  read();
  CapApp.addListener("resume", read); // picks up a change made in Settings while the app was in the background
};

// ---- Tap the status bar (clock) to scroll back to the top ----
const initStatusTap = () => {
  window.addEventListener("statusTap", () => {
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    document.querySelectorAll(".phone-body").forEach(el => el.scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" }));
  });
};

// ---- "Are you sure?" ----
// Native: the standard iPhone action sheet from the bottom, red destructive button + Cancel.
// Browser preview: the browser's own confirm box.
const confirmAction = async ({ title, message, action }) => {
  haptic.warning();
  if (!native) return window.confirm(message ? `${title}\n\n${message}` : title);
  try {
    const r = await ActionSheet.showActions({
      title, message,
      options: [
        { title: action, style: ActionSheetButtonStyle.Destructive },
        { title: "Cancel", style: ActionSheetButtonStyle.Cancel },
      ],
    });
    return !r.canceled && r.index === 0;
  } catch { return false; }
};

const initNative = () => { initTextSize(); initStatusTap(); };

export { haptic, confirmAction, initNative };
