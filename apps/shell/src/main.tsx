import { followSystemColorScheme } from "@hookferry/ui";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router";
import { App } from "./App";
import "./index.css";

const root = document.getElementById("root");
if (!root) {
  throw new Error("index.html has no #root element");
}

// The Shell owns the theme: the "dark" class on <html> follows the system's colour scheme. Mini Apps only use the tokens.
followSystemColorScheme();

// The Shell owns the only router; federated Mini Apps render their routes inside it.
createRoot(root).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>,
);
