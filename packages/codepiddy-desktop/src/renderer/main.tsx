import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource/ibm-plex-mono/latin-400.css";
import "@fontsource/ibm-plex-mono/latin-500.css";
import { App } from "./App.tsx";
import { RenderErrorBoundary } from "./components/render-error-boundary.tsx";
import "./styles.css";
import "./stage3.css";

const root = document.getElementById("root");
if (!root) throw new Error("Missing root element");

createRoot(root).render(
	<StrictMode>
		<RenderErrorBoundary>
			<App />
		</RenderErrorBoundary>
	</StrictMode>,
);
