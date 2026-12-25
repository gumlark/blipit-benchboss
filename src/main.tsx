import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { IceApp } from "./IceApp";
import "./ice.css";

const root = document.getElementById("root");
if (root) createRoot(root).render(<StrictMode><IceApp /></StrictMode>);
