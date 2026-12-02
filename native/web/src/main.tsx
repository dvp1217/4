import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "../../../src/app/globals.css";
import App from "../../../src/client/App";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
