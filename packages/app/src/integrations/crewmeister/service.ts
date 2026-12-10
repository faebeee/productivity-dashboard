import type { AttentionItem } from "@dashboard/core/attention";
import type { ClockStatus } from "@dashboard/core/time-tracking";
import { localDayKey } from "#/lib/time";
import {
	type CrewmeisterApi,
	type CrewmeisterScope,
	crewmeisterFilter,
} from "./api/client";
import type { CrewmeisterAbsence } from "./api/schemas";
import {
	absenceDays,
	absenceRequestAttention,
	clockAttention,
	durationMinutes,
	toClockStatus,
	vacationDaysLeft,
} from "./clock";
import { BALANCE_LOOKBACK_DAYS } from "./constants";

/** Pure: "2026-12-10" moved by `days`. */
export function shiftDay(day: string, days: number): string {
	const date = new Date(`${day}T12:00:00`);
	date.setDate(date.getDate() + days);
	return localDayKey(date.getTime());
}

/** Pure: Monday of `day`'s week. */
export function weekStart(day: string): string {
	const weekday = new Date(`${day}T12:00:00`).getDay();
	return shiftDay(day, -((weekday + 6) % 7));
}

/** Absences that keep you off work (approved or about to be). */
const counts = (a: CrewmeisterAbsence) =>
	a.state === "APPROVED" || a.state === "PRE_APPROVED";

/** Absences you can ignore: withdrawn or turned down. */
const dropped = (a: CrewmeisterAbsence) =>
	a.state === "REJECTED" || a.state === "REVOKED" || a.state === "DRAFT";

export interface UpcomingAbsence {
	id: number;
	type: string;
	span: { from: string; to: string };
	days: number;
	state: string;
}

export interface CrewmeisterOverview {
	clock: ClockStatus;
	/** Monday to today. */
	week: { workedMinutes: number; targetMinutes: number };
	/** Null when the balance couldn't be read or understood. */
	vacationDaysLeft: number | null;
	upcoming: UpcomingAbsence[];
}

const soft = <T>(promise: Promise<T>, fallback: T) =>
	promise.catch(() => fallback);

export function createCrewmeisterService(
	api: CrewmeisterApi,
	who: CrewmeisterScope,
) {
	const typeNames = async () => {
		const { content } = await soft(api.absenceTypes(), { content: [] });
		const names = new Map(
			content.map((t) => [t.absenceTypeId, t.name ?? "Absence"]),
		);
		return (id: number) => names.get(id) ?? "Absence";
	};

	const clockStatus = async (now: Date): Promise<ClockStatus> => {
		const day = localDayKey(now.getTime());
		const today = { from: day, to: day };
		const [stamps, durations, balances, dayKinds, absences] = await Promise.all(
			[
				api.stampsOn(who.userId, day),
				soft(api.durations(who, today), { content: [] }),
				soft(
					api.durationBalances(who, {
						from: shiftDay(day, -BALANCE_LOOKBACK_DAYS),
						to: day,
					}),
					{ content: [] },
				),
				soft(api.dayKinds(who, today), { content: [] }),
				soft(
					api.absences(
						`${crewmeisterFilter({ userId: who.userId })};from=le=${day};to=ge=${day}`,
					),
					{ content: [] },
				),
			],
		);
		const status = toClockStatus({
			stamps: stamps.content,
			durations: durations.content,
			balances: balances.content,
			dayKinds: dayKinds.content,
			day,
			now,
		});
		const away = absences.content.some(
			(a) => counts(a) && a.from <= day && a.to >= day,
		);
		return away ? { ...status, workingDay: false } : status;
	};

	return {
		clockStatus,

		/** Clock reminders plus absence requests that wait for you. */
		async attention(
			now: Date,
			workday: { start: number; end: number },
		): Promise<AttentionItem[]> {
			const day = localDayKey(now.getTime());
			const [status, requests, names] = await Promise.all([
				clockStatus(now),
				soft(api.absences(`state==REQUESTED;to=ge=${day}`), { content: [] }),
				typeNames(),
			]);
			return [
				...clockAttention(status, workday, now, day),
				...absenceRequestAttention(requests.content, who.userId, names),
			];
		},

		async overview(now: Date): Promise<CrewmeisterOverview> {
			const day = localDayKey(now.getTime());
			const week = { from: weekStart(day), to: day };
			const [clock, durations, entitlements, absences, names] =
				await Promise.all([
					clockStatus(now),
					soft(api.durations(who, week), { content: [] }),
					soft(api.entitlementBalances(who, day), { content: [] }),
					soft(
						api.absences(
							`${crewmeisterFilter({ userId: who.userId })};to=ge=${day}`,
						),
						{ content: [] },
					),
					typeNames(),
				]);
			const sum = (type: string, until: string) =>
				durations.content
					.filter((d) => d.type === type && d.date <= until)
					.reduce((total, d) => total + (durationMinutes(d.duration) ?? 0), 0);
			// Today's worked time comes from the stamps (it includes the running part).
			const workedBefore = sum("WORKING_TIME", shiftDay(day, -1));
			return {
				clock,
				week: {
					workedMinutes: workedBefore + clock.workedMinutes,
					targetMinutes: sum("TARGET", day),
				},
				vacationDaysLeft: vacationDaysLeft(entitlements.content),
				upcoming: absences.content
					.filter((a) => a.userId === who.userId && !dropped(a))
					.map((a) => ({
						id: a.id,
						type: names(a.absenceType),
						span: { from: a.from, to: a.to },
						days: absenceDays(a),
						state: a.state,
					})),
			};
		},
	};
}
