import { installExternalLinkHandler } from "@dashboard/app/external-links";
import { createAppRouter } from "@dashboard/app/router";
import { getHost, setHost } from "@dashboard/platform/host";
import { RouterProvider } from "@tanstack/react-router";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { createDemoHost } from "./host/demo-host";
import { createNotificationCenter } from "./host/notification-center";
import { NotificationPanel } from "./notification-panel";
import { seedDemo } from "./seed";
import "./styles.css";

// A fresh browser profile each time: no stale preferences or marks.
const params = new URLSearchParams(location.search);
if (params.has("reset")) {
	localStorage.clear();
	// Once: a later reload (e.g. the pretend update's restart) keeps state.
	params.delete("reset");
	const query = params.toString();
	history.replaceState(
		null,
		"",
		`${location.pathname}${query ? `?${query}` : ""}${location.hash}`,
	);
}

const router = createAppRouter();
const notifications = createNotificationCenter(
	(path) => void router.navigate({ to: path }),
);
setHost(createDemoHost(notifications));
installExternalLinkHandler((url) => getHost().openExternal(url));

const rootElement = document.getElementById("root");
if (!rootElement) throw new Error("Missing #root element");

// Seeded before the first render, so pages start with their data.
await seedDemo();
document.documentElement.dataset.demoReady = "true";

createRoot(rootElement).render(
	<StrictMode>
		<RouterProvider router={router} />
		<NotificationPanel center={notifications} />
	</StrictMode>,
);
