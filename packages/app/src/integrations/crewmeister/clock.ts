import type { AttentionItem } from "@dashboard/core/attention";
import type { ClockState, ClockStatus } from "@dashboard/core/time-tracking";
import type {
	CrewmeisterAbsence,
	CrewmeisterDayKind,
	CrewmeisterDuration,
	CrewmeisterDurationBalance,
	CrewmeisterStamp,
} from "./api/schemas";
import {
	CLOCK_IN_GRACE_MINUTES,
	CLOCK_OUT_GRACE_MINUTES,
	CREWMEISTER_APP,
	CREWMEISTER_ID,
	LONG_DAY_MINUTES,
} from "./constants";

/**
 * Pure: an ISO-8601 duration in minutes. "PT8H30M" → 510, "-PT1H" → -60,
 * "PT-1H-30M" → -90, "P1DT2H" → 1560. Null when it isn't one.
 */
export function durationMinutes(iso: string): number | null {
	const match =
		/^([+-])?P(?:(-?\d+(?:\.\d+)?)D)?(?:T(?:(-?\d+(?:\.\d+)?)H)?(?:(-?\d+(?:\.\d+)?)M)?(?:(-?\d+(?:\.\d+)?)S)?)?$/.exec(
			iso.trim(),
		);
	if (!match || iso.trim() === "P" || iso.trim().endsWith("T")) return null;
	const [, sign, d, h, m, s] = match;
	const minutes =
		Number(d ?? 0) * 1440 +
		Number(h ?? 0) * 60 +
		Number(m ?? 0) +
		Number(s ?? 0) / 60;
	return sign === "-" ? -minutes : minutes;
}

const isBreak = (type: string) => /BREAK/i.test(type);
/** A stamp that ends the day rather than starting something. */
const isEnd = (type: string) => /(STOP|END)/i.test(type);

/**
 * Pure: where you stand from one day's stamps (any order). Each stamp
 * starts a span that lasts until the next one; the OPEN stamp's span runs
 * until now. Work spans are the ones that aren't breaks or a clock-out.
 */
export function clockFromStamps(
	stamps: readonly CrewmeisterStamp[],
	now: Date,
): { state: ClockState; since?: string; workedMinutes: number } {
	const sorted = [...stamps].sort(
		(a, b) => Date.parse(a.timestamp) - Date.parse(b.timestamp),
	);
	let workedMs = 0;
	sorted.forEach((stamp, i) => {
		if (isBreak(stamp.stampType) || isEnd(stamp.stampType)) return;
		const start = Date.parse(stamp.timestamp);
		const next = sorted[i + 1];
		const end = next
			? Date.parse(next.timestamp)
			: stamp.stampStatus === "OPEN"
				? now.getTime()
				: start; // closed with nothing after it: unknown, count none
		workedMs += Math.max(0, end - start);
	});
	const open = sorted.findLast((s) => s.stampStatus === "OPEN");
	const workedMinutes = workedMs / 60_000;
	if (!open || isEnd(open.stampType)) return { state: "off", workedMinutes };
	if (isBreak(open.stampType)) {
		return { state: "break", since: open.timestamp, workedMinutes };
	}
	// Working: since the start of today's first work span.
	const firstWork = sorted.find(
		(s) => !isBreak(s.stampType) && !isEnd(s.stampType),
	);
	return {
		state: "working",
		since: firstWork?.timestamp ?? open.timestamp,
		workedMinutes,
	};
}

/** Pure: today's target from the durations (type TARGET), null when none. */
export function targetMinutes(
	durations: readonly CrewmeisterDuration[],
	day: string,
): number | null {
	const target = durations.find((d) => d.date === day && d.type === "TARGET");
	return target ? durationMinutes(target.duration) : null;
}

/** Pure: the newest balance up to `day`, in minutes. */
export function latestBalanceMinutes(
	balances: readonly CrewmeisterDurationBalance[],
	day: string,
): number | null {
	const latest = balances
		.filter((b) => b.date <= day)
		.sort((a, b) => b.date.localeCompare(a.date))[0];
	return latest ? durationMinutes(latest.balance) : null;
}

/**
 * Pure: is `day` a working day? Half days count. Without calendar data,
 * a target above zero says so.
 */
export function isWorkingDay(
	dayKinds: readonly CrewmeisterDayKind[],
	day: string,
	target: number | null,
): boolean {
	const kind = dayKinds.find((d) => d.date === day);
	if (kind) {
		return kind.morning === "WORKING_DAY" || kind.afternoon === "WORKING_DAY";
	}
	return (target ?? 0) > 0;
}

/** Pure: everything for the Today page's clock line. */
export function toClockStatus(input: {
	stamps: readonly CrewmeisterStamp[];
	durations: readonly CrewmeisterDuration[];
	balances: readonly CrewmeisterDurationBalance[];
	dayKinds: readonly CrewmeisterDayKind[];
	day: string;
	now: Date;
}): ClockStatus {
	const clock = clockFromStamps(input.stamps, input.now);
	const target = targetMinutes(input.durations, input.day);
	// Crewmeister's own total wins when it's more (e.g. a clock-out that
	// closed the last stamp without one of its own).
	const recorded = input.durations.find(
		(d) => d.date === input.day && d.type === "WORKING_TIME",
	);
	const workedMinutes = Math.max(
		clock.workedMinutes,
		recorded ? (durationMinutes(recorded.duration) ?? 0) : 0,
	);
	return {
		source: CREWMEISTER_ID,
		...clock,
		workedMinutes,
		targetMinutes: target,
		balanceMinutes: latestBalanceMinutes(input.balances, input.day),
		workingDay: isWorkingDay(input.dayKinds, input.day, target),
		url: CREWMEISTER_APP,
	};
}

/** Minutes after midnight, local time. */
const minuteOfDay = (date: Date) => date.getHours() * 60 + date.getMinutes();

const hhmm = (minutes: number) =>
	`${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;

const hoursAndMinutes = (minutes: number) => {
	const total = Math.max(0, Math.round(minutes));
	const h = Math.floor(total / 60);
	const m = total % 60;
	return h === 0 ? `${m}m` : m === 0 ? `${h}h` : `${h}h ${m}m`;
};

/**
 * Pure: time-tracking reminders for the Urgent view.
 *
 * - Not clocked in: a working day, nothing worked yet, your workday began
 *   more than `CLOCK_IN_GRACE_MINUTES` ago and hasn't ended.
 * - Still clocked in: an hour after your workday ended, or after a long day.
 *
 * Ids carry the day, so *Done* hides a reminder for that day only.
 */
export function clockAttention(
	status: ClockStatus,
	workday: { start: number; end: number },
	now: Date,
	day: string,
): AttentionItem[] {
	const minute = minuteOfDay(now);
	const base = {
		source: CREWMEISTER_ID,
		reason: "time_tracking" as const,
		url: status.url,
		at: now.toISOString(),
	};
	if (
		status.workingDay &&
		status.state === "off" &&
		status.workedMinutes < 1 &&
		minute >= workday.start + CLOCK_IN_GRACE_MINUTES &&
		minute < workday.end
	) {
		return [
			{
				...base,
				id: `${CREWMEISTER_ID}:clock-in:${day}`,
				urgency: "now",
				title: "You're not clocked in",
				label: `Workday started at ${hhmm(workday.start)}`,
				context: "Crewmeister",
			},
		];
	}
	if (
		status.state !== "off" &&
		(minute >= workday.end + CLOCK_OUT_GRACE_MINUTES ||
			status.workedMinutes >= LONG_DAY_MINUTES)
	) {
		return [
			{
				...base,
				id: `${CREWMEISTER_ID}:clock-out:${day}`,
				urgency: "now",
				title:
					status.state === "break"
						? "Still on a break: clock out?"
						: "You're still clocked in",
				label: `${hoursAndMinutes(status.workedMinutes)} today`,
				context: "Crewmeister",
			},
		];
	}
	return [];
}

const dayLabel = (day: string) =>
	new Date(`${day}T00:00:00`).toLocaleDateString(undefined, {
		day: "numeric",
		month: "short",
	});

/** Pure: "24 Dec – 31 Dec", or one day. */
export function absenceSpan(absence: Pick<CrewmeisterAbsence, "from" | "to">) {
	return absence.from === absence.to
		? dayLabel(absence.from)
		: `${dayLabel(absence.from)} – ${dayLabel(absence.to)}`;
}

/** Pure: working days an absence takes (half days count half). */
export const absenceDays = (absence: CrewmeisterAbsence) =>
	absence.workingDays.reduce((sum, d) => sum + d.length, 0);

/** Pure: other people's absence requests that wait for you (approvers only see them). */
export function absenceRequestAttention(
	absences: readonly CrewmeisterAbsence[],
	userId: number,
	typeName: (id: number) => string,
): AttentionItem[] {
	return absences
		.filter((a) => a.state === "REQUESTED" && a.userId !== userId)
		.map((a) => ({
			id: `${CREWMEISTER_ID}:absence-request:${a.id}`,
			source: CREWMEISTER_ID,
			reason: "absence_request" as const,
			urgency: "soon" as const,
			title: `${typeName(a.absenceType)} request: ${absenceSpan(a)}`,
			label: "Waiting for approval",
			url: CREWMEISTER_APP,
			at: `${a.from}T00:00:00.000Z`,
			context: `${absenceDays(a)} day${absenceDays(a) === 1 ? "" : "s"}`,
		}));
}

/**
 * Pure: vacation days left from an entitlement balance, whose fields we
 * haven't seen: the first numeric field named like a remaining balance.
 */
export function vacationDaysLeft(
	balances: readonly Record<string, unknown>[],
): number | null {
	for (const balance of balances) {
		for (const key of [
			"remaining",
			"remainingDays",
			"balance",
			"available",
			"availableDays",
			"value",
		]) {
			const value = balance[key];
			if (typeof value === "number" && Number.isFinite(value)) return value;
			if (typeof value === "string") {
				const minutes = durationMinutes(value);
				if (minutes !== null) return minutes / 1440;
				if (/^-?\d+(\.\d+)?$/.test(value)) return Number(value);
			}
		}
	}
	return null;
}
