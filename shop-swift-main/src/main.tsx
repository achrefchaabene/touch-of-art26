import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";
import "./i18n/index";

// 🌍 language direction
let savedLang = "fr";
try { savedLang = localStorage.getItem("shopswift_lang") || "fr"; } catch { /* Storage may be disabled. */ }
document.documentElement.setAttribute("dir", savedLang === "ar" ? "rtl" : "ltr");
document.documentElement.setAttribute("lang", savedLang);

// render app
createRoot(document.getElementById("root")!).render(<App />);

// service worker
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker
      .register("/sw.js")
      .then(() => console.log("✅ Service Worker enregistré"))
      .catch((err) => console.warn("SW non enregistré:", err));
  });
}