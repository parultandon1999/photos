import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@/styles/tokens.css";
import "@/styles/themes.css";
import "@/styles/global.css";
import "@/styles/layout.css";
import "@/styles/viewer.css";
import "@/styles/gallery.css";
import "@/styles/organization.css";
import "@/styles/advanced.css";
import "@/styles/extras.css";
import "@/styles/studio.css";
import "@/styles/signature.css";
import "@/styles/fluent.css";
import "@/styles/responsive.css";
import { App } from "@/app/App";

const rootElement = document.getElementById("root");
if (!rootElement) {
  throw new Error("Root element '#root' was not found.");
}

createRoot(rootElement).render(
  <StrictMode>
    <App />
  </StrictMode>
);
