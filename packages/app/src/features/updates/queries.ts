import { type AvailableUpdate, getHost } from "@dashboard/platform/host";
import {
	queryOptions,
	useMutation,
	useQueryClient,
} from "@tanstack/react-query";
import { useState } from "react";

const CHECK_EVERY_MS = 6 * 60 * 60 * 1000;

/** Null when this build can't update itself (development, demo, no key). */
export const appUpdates = () => getHost().desktop.updates;

export const updateQueries = {
	/** The newer version, or null. Checked at start and every 6 hours. */
	available: () =>
		queryOptions<AvailableUpdate | null>({
			queryKey: ["app-update"],
			queryFn: async () => (await appUpdates()?.check()) ?? null,
			enabled: appUpdates() !== null,
			staleTime: CHECK_EVERY_MS,
			refetchInterval: CHECK_EVERY_MS,
			refetchOnWindowFocus: false,
			// Offline or GitHub down: try again at the next interval, quietly.
			retry: false,
		}),
};

/** "Check now": always asks again, even if the last answer is fresh. */
export function useCheckForUpdate() {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: () =>
			queryClient.fetchQuery({ ...updateQueries.available(), staleTime: 0 }),
	});
}

/** Downloads, installs and restarts; `progress` is the downloaded fraction. */
export function useInstallUpdate() {
	const [progress, setProgress] = useState<number | null>(null);
	const mutation = useMutation({
		mutationFn: async () => {
			const updates = appUpdates();
			if (!updates) throw new Error("This build can't update itself.");
			setProgress(null);
			await updates.install(setProgress);
		},
	});
	return { ...mutation, progress };
}
