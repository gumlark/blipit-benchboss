import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { IceApp } from "./IceApp";
import "./ice.css";

if (import.meta.env.PROD && "serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    void navigator.serviceWorker.register("/sw.js", { type: "module" }).catch(() => undefined);
  });
}

const root = document.getElementById("root");
if (root) createRoot(root).render(<StrictMode><IceApp /></StrictMode>);

