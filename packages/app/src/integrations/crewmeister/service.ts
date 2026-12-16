import type { AttentionItem } from "@dashboard/core/attention";
import type { ClockStatus } from "@dashboard/core/time-tracking";
import { localDayKey } from "#/lib/time";
import {
	type CrewmeisterApi,
	type CrewmeisterScope,
	crewmeisterFilter,
	type DayRange,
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

/** Durations per request: a week has a handful per day. */
const DURATION_PAGE_SIZE = 200;
/** Days per durations request when reading a long range: a week. */
const CHUNK_DAYS = 7;

/** Pure: a day range cut into pieces of at most `size` days. */
export function dayChunks(range: DayRange, size: number): DayRange[] {
	const chunks: DayRange[] = [];
	for (let from = range.from; from <= range.to; from = shiftDay(from, size)) {
		const to = shiftDay(from, size - 1);
		chunks.push({ from, to: to < range.to ? to : range.to });
	}
	return chunks;
}

export interface WorkedDay {
	/** "YYYY-MM-DD" */
	date: string;
	workedMinutes: number;
	targetMinutes: number;
}

/** Pure: Crewmeister durations → worked and target minutes per day, by date. */
export function workedDays(
	durations: readonly { date: string; duration: string; type: string }[],
): WorkedDay[] {
	const days = new Map<string, WorkedDay>();
	for (const d of durations) {
		const day = days.get(d.date) ?? {
			date: d.date,
			workedMinutes: 0,
			targetMinutes: 0,
		};
		const minutes = durationMinutes(d.duration) ?? 0;
		if (d.type === "WORKING_TIME") day.workedMinutes += minutes;
		else if (d.type === "TARGET") day.targetMinutes += minutes;
		days.set(d.date, day);
	}
	return [...days.values()].sort((a, b) => a.date.localeCompare(b.date));
}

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

export interface WeekDay {
	/** "YYYY-MM-DD" */
	date: string;
	workedMinutes: number;
	targetMinutes: number;
	/** Name of an absence that day (vacation, sickness…), if any. */
	absence: string | null;
	/** Only half the day is off. */
	halfDay: boolean;
	isToday: boolean;
	/** Still ahead: nothing to count yet. */
	isFuture: boolean;
}

export interface CrewmeisterWeek {
	/** Monday, "YYYY-MM-DD". */
	from: string;
	days: WeekDay[];
	workedMinutes: number;
	/** Target of the days up to today. */
	targetMinutes: number;
	/** Worked minus target of the finished days (today still runs). */
	differenceMinutes: number;
	/** The week is the current one (today's time keeps counting). */
	current: boolean;
}

/**
 * Pure: Monday to Sunday with worked and target time and absences. Today's
 * worked time can come from the stamps (`todayWorked`), which include the
 * running part the durations don't have yet.
 */
export function buildWeek(input: {
	monday: string;
	today: string;
	durations: readonly { date: string; duration: string; type: string }[];
	absences: readonly CrewmeisterAbsence[];
	typeName: (id: number) => string;
	todayWorked?: number;
}): CrewmeisterWeek {
	const totals = new Map(workedDays(input.durations).map((d) => [d.date, d]));
	const days = Array.from({ length: 7 }, (_, i): WeekDay => {
		const date = shiftDay(input.monday, i);
		const absence = input.absences.find(
			(a) => counts(a) && a.from <= date && a.to >= date,
		);
		const length = absence?.workingDays.find((d) => d.date === date)?.length;
		const isToday = date === input.today;
		return {
			date,
			workedMinutes:
				isToday && input.todayWorked !== undefined
					? input.todayWorked
					: (totals.get(date)?.workedMinutes ?? 0),
			targetMinutes: totals.get(date)?.targetMinutes ?? 0,
			absence: absence ? input.typeName(absence.absenceType) : null,
			halfDay: length !== undefined && length > 0 && length < 1,
			isToday,
			isFuture: date > input.today,
		};
	});
	return {
		from: input.monday,
		days,
		workedMinutes: days.reduce((n, d) => n + d.workedMinutes, 0),
		targetMinutes: days
			.filter((d) => !d.isFuture)
			.reduce((n, d) => n + d.targetMinutes, 0),
		current:
			input.today >= input.monday && input.today <= shiftDay(input.monday, 6),
		differenceMinutes: days
			.filter((d) => d.date < input.today)
			.reduce((n, d) => n + d.workedMinutes - d.targetMinutes, 0),
	};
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

		/**
		 * Worked and target minutes per day in a range (Trends), read a week
		 * at a time so no page runs over.
		 */
		async workedPerDay(range: DayRange): Promise<WorkedDay[]> {
			const pages = await Promise.all(
				dayChunks(range, CHUNK_DAYS).map((chunk) =>
					api.durations(who, chunk, DURATION_PAGE_SIZE),
				),
			);
			return workedDays(pages.flatMap((p) => p.content));
		},

		/** A week, Monday to Sunday, day by day (`monday` as "YYYY-MM-DD"). */
		async week(monday: string, now: Date): Promise<CrewmeisterWeek> {
			const today = localDayKey(now.getTime());
			const sunday = shiftDay(monday, 6);
			const current = today >= monday && today <= sunday;
			const [durations, absences, typeName, clock] = await Promise.all([
				api.durations(who, { from: monday, to: sunday }, DURATION_PAGE_SIZE),
				soft(
					api.absences(
						`${crewmeisterFilter({ userId: who.userId })};from=le=${sunday};to=ge=${monday}`,
					),
					{ content: [] },
				),
				typeNames(),
				current ? soft(clockStatus(now), null) : null,
			]);
			return buildWeek({
				monday,
				today,
				durations: durations.content,
				absences: absences.content.filter((a) => a.userId === who.userId),
				typeName,
				todayWorked: clock?.workedMinutes,
			});
		},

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
