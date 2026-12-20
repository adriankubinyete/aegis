import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import { startAppearance } from "./appearance";
import { trackInputModality } from "./input-modality";
import { openSession } from "./session";
import "./styles.css";

startAppearance();
trackInputModality();
await openSession();
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
