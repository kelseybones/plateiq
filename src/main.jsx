import React from "react";
import ReactDOM from "react-dom/client";
import "./fonts.js";
import "./styles.css";
import { Capacitor } from "@capacitor/core";
import { App, TweaksUI } from "./app.jsx";
import { initNative } from "./native.js";

// Inside the iPhone app (or any phone-sized browser) the app fills the screen;
// on a computer it shows inside the phone-shaped preview frame.
const fullscreen = Capacitor.isNativePlatform() || window.matchMedia("(max-width: 500px)").matches;
document.documentElement.classList.toggle("fullscreen", fullscreen);
document.documentElement.classList.toggle("native", Capacitor.isNativePlatform());
initNative();

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <App/>
    <TweaksUI/>
  </React.StrictMode>
);
