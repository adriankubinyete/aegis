import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import { startAppearance } from "./appearance";
import "./styles.css";

startAppearance();
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
