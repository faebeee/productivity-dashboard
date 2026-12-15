import { getHost } from "@dashboard/platform/host";
import {
	minutesOfDay,
	preferences,
	QUICK_CAPTURE_SHORTCUT,
} from "@dashboard/platform/preferences";
import { Button } from "@dashboard/ui/components/button";
import { Input } from "@dashboard/ui/components/input";
import { Switch } from "@dashboard/ui/components/switch";
import { useQuery } from "@tanstack/react-query";
import { type ReactNode, useId, useSyncExternalStore } from "react";
import { UpdateSettings } from "#/features/updates/components/update-settings";
import {
	preferenceQueries,
	useRequestNotificationPermission,
	useSetLaunchAtLogin,
} from "../queries";

const isMac = /Mac/.test(navigator.userAgent);
/** "Control+Alt+Space" → "⌃⌥Space" on macOS. */
const shortcutLabel = isMac
	? QUICK_CAPTURE_SHORTCUT.replace("Control+", "⌃").replace("Alt+", "⌥")
	: QUICK_CAPTURE_SHORTCUT.replace("Control", "Ctrl");

export function GeneralSettings() {
	const { capabilities } = getHost().desktop;
	const prefs = useSyncExternalStore(preferences.subscribe, preferences.get);
	const launchAtLogin = useQuery({
		...preferenceQueries.launchAtLogin(),
		enabled: capabilities.launchAtLogin,
	});
	const setLaunchAtLogin = useSetLaunchAtLogin();
	const permission = useQuery(preferenceQueries.notificationPermission());
	const requestPermission = useRequestNotificationPermission();

	/** Only accept a workday that ends after it starts. */
	const setWorkday = (key: "workdayStart" | "workdayEnd", value: string) => {
		if (!/^\d{2}:\d{2}$/.test(value)) return;
		const next = { ...prefs, [key]: value };
		if (minutesOfDay(next.workdayEnd) <= minutesOfDay(next.workdayStart))
			return;
		preferences.set(key, value);
	};

	const toggleNotifications = (enabled: boolean) => {
		preferences.set("notifications", enabled);
		if (enabled && permission.data !== "granted") requestPermission.mutate();
	};

	return (
		<div className="max-w-2xl divide-y rounded-xl border bg-card shadow-xs">
			{capabilities.launchAtLogin && (
				<Row
					title="Open at login"
					description="Start the dashboard in the background when you log in, so the menu bar count and notifications are always there."
					control={(id) => (
						<Switch
							id={id}
							checked={launchAtLogin.data ?? false}
							disabled={launchAtLogin.isPending || setLaunchAtLogin.isPending}
							onCheckedChange={(enabled) => setLaunchAtLogin.mutate(enabled)}
						/>
					)}
					error={setLaunchAtLogin.error?.message}
				/>
			)}
			<Row
				title="Notify me about urgent items"
				description="A desktop notification when something becomes urgent: a meeting about to start, a new review request, an overdue issue. Each item notifies once (again if it escalates)."
				control={(id) => (
					<Switch
						id={id}
						checked={prefs.notifications}
						onCheckedChange={toggleNotifications}
					/>
				)}
			>
				{prefs.notifications &&
					permission.data &&
					permission.data !== "granted" && (
						<div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
							<span>
								{permission.data === "denied"
									? "Notifications are blocked. Allow them in System Settings → Notifications."
									: "The app isn't allowed to show notifications yet."}
							</span>
							{permission.data !== "denied" && (
								<Button
									size="sm"
									variant="outline"
									className="h-7"
									disabled={requestPermission.isPending}
									onClick={() => requestPermission.mutate()}
								>
									Allow notifications
								</Button>
							)}
						</div>
					)}
			</Row>
			<Row
				title="Workday"
				description="Used for free time on Today, the morning briefing and “tomorrow morning” snoozes."
				control={(id) => (
					<div className="flex items-center gap-2">
						<Input
							id={id}
							type="time"
							className="h-8 w-28"
							value={prefs.workdayStart}
							aria-label="Workday starts"
							onChange={(e) => setWorkday("workdayStart", e.target.value)}
						/>
						<span className="text-muted-foreground">–</span>
						<Input
							type="time"
							className="h-8 w-28"
							value={prefs.workdayEnd}
							aria-label="Workday ends"
							onChange={(e) => setWorkday("workdayEnd", e.target.value)}
						/>
					</div>
				)}
			/>
			<Row
				title="Morning briefing"
				description="Once a day, at the start of your workday: meetings, free time, what's due and what's waiting on you. Needs notifications."
				control={(id) => (
					<Switch
						id={id}
						checked={prefs.morningBriefing}
						onCheckedChange={(enabled) =>
							preferences.set("morningBriefing", enabled)
						}
					/>
				)}
			/>
			<Row
				title="End-of-day wrap-up"
				description="When your workday ends: a reminder to finish or drop open items and look at tomorrow (Wrap up, also offered on Today). Needs notifications for the reminder."
				control={(id) => (
					<Switch
						id={id}
						checked={prefs.eveningWrapUp}
						onCheckedChange={(enabled) =>
							preferences.set("eveningWrapUp", enabled)
						}
					/>
				)}
			/>
			<Row
				title="Digest"
				description="What changed in your tools that isn't urgent (mail, ticket and PR updates), as one notification at these times instead of interruptions. Read it under Digest. Needs notifications."
				control={(id) => (
					<Switch
						id={id}
						checked={prefs.digest.enabled}
						onCheckedChange={(enabled) =>
							preferences.set("digest", { ...prefs.digest, enabled })
						}
					/>
				)}
			>
				{prefs.digest.enabled && <DigestTimes times={prefs.digest.times} />}
			</Row>
			<Row
				title="Weekly report"
				description="Every Friday at this time, your week (numbers, highlights, what's open, your AI weekly summary if you made one) is saved under Reports. Saved reports can't be changed or deleted. If the app is closed then, it's saved when the app runs next."
				control={(id) => (
					<Switch
						id={id}
						checked={prefs.weeklyReport.enabled}
						onCheckedChange={(enabled) =>
							preferences.set("weeklyReport", {
								...prefs.weeklyReport,
								enabled,
							})
						}
					/>
				)}
			>
				{prefs.weeklyReport.enabled && (
					<div className="mt-2 flex items-center gap-2 text-xs text-muted-foreground">
						<span>Fridays at</span>
						<Input
							type="time"
							className="h-8 w-28"
							value={prefs.weeklyReport.time}
							aria-label="Weekly report time"
							onChange={(e) => {
								if (!/^\d{2}:\d{2}$/.test(e.target.value)) return;
								preferences.set("weeklyReport", {
									...prefs.weeklyReport,
									time: e.target.value,
								});
							}}
						/>
					</div>
				)}
			</Row>
			<Row
				title="Quick capture shortcut"
				description={
					capabilities.backgroundShortcuts
						? `Press ${shortcutLabel} anywhere, even with the app in the background, to add a note to Today.`
						: `Press ${shortcutLabel} while the dashboard is open to add a note to Today.`
				}
				control={(id) => (
					<Switch
						id={id}
						checked={prefs.quickCaptureShortcut}
						onCheckedChange={(enabled) =>
							preferences.set("quickCaptureShortcut", enabled)
						}
					/>
				)}
			/>
			<UpdateSettings />
			<div className="p-4 text-xs text-muted-foreground">
				{capabilities.runsInBackground ? (
					<>
						Closing the window keeps the app running in the menu bar. Quit with{" "}
						<kbd className="rounded border px-1">⌘Q</kbd> or from the menu bar
						icon.{" "}
					</>
				) : (
					<>
						Urgent count, notifications and the morning briefing work while a
						dashboard tab is open.{" "}
					</>
				)}
				Press <kbd className="rounded border px-1">⌘K</kbd> anywhere to search.
			</div>
		</div>
	);
}

const MAX_DIGESTS = 4;

/** The digest times: edit, add (up to 4) and remove (at least one stays). */
function DigestTimes({ times }: { times: string[] }) {
	const save = (next: string[]) =>
		preferences.set("digest", {
			...preferences.get().digest,
			times: [...new Set(next)].sort(),
		});
	return (
		<div className="mt-2 flex flex-wrap items-center gap-2">
			{times.map((time, i) => (
				<span key={time} className="inline-flex items-center gap-1">
					<Input
						type="time"
						className="h-8 w-28"
						defaultValue={time}
						aria-label={`Digest ${i + 1}`}
						onBlur={(e) => {
							const value = e.target.value;
							if (/^\d{2}:\d{2}$/.test(value) && value !== time)
								save(times.map((t) => (t === time ? value : t)));
						}}
					/>
					{times.length > 1 && (
						<Button
							size="sm"
							variant="ghost"
							className="h-8 px-2 text-muted-foreground"
							aria-label={`Remove the digest at ${time}`}
							onClick={() => save(times.filter((t) => t !== time))}
						>
							×
						</Button>
					)}
				</span>
			))}
			{times.length < MAX_DIGESTS && (
				<Button
					size="sm"
					variant="outline"
					className="h-8"
					onClick={() => {
						const free = ["09:00", "12:00", "14:00", "16:00", "18:00"].find(
							(t) => !times.includes(t),
						);
						if (free) save([...times, free]);
					}}
				>
					Add a time
				</Button>
			)}
		</div>
	);
}

function Row({
	title,
	description,
	control,
	error,
	children,
}: {
	title: string;
	description: string;
	control: (id: string) => ReactNode;
	error?: string;
	children?: ReactNode;
}) {
	const id = useId();
	return (
		<div className="flex items-start gap-4 p-4">
			<div className="min-w-0 flex-1">
				<label htmlFor={id} className="text-sm font-medium">
					{title}
				</label>
				<p className="mt-0.5 text-sm text-muted-foreground">{description}</p>
				{error && <p className="mt-1 text-xs text-destructive">{error}</p>}
				{children}
			</div>
			<div className="pt-0.5">{control(id)}</div>
		</div>
	);
}
