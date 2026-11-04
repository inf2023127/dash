import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./App";
import { applyDoc } from "./game/i18n";

// Mark <html lang / data-lang> before first paint so the Greek font stack applies.
applyDoc();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
