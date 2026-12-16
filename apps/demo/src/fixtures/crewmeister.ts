import { randomInt } from "./random";

/**
 * Sample Crewmeister API answers: the real client reads them, so the page,
 * its widgets, the clock in Today and Trends work in the demo. You started
 * at 8:50, took a break at 12:15 and have been working since 12:50.
 */

export const CREWMEISTER_DEMO_META = { userId: 7, crewId: 1 };
const { userId, crewId } = CREWMEISTER_DEMO_META;
const VACATION = 1;

const dayKey = (d: Date) =>
	`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const dateOf = (day: string) => new Date(`${day}T12:00:00`);
const shift = (day: string, days: number) => {
	const d = dateOf(day);
	d.setDate(d.getDate() + days);
	return dayKey(d);
};
const isWeekend = (day: string) => [0, 6].includes(dateOf(day).getDay());
const iso = (minutes: number): string =>
	minutes < 0
		? `-${iso(-minutes)}`
		: `PT${Math.floor(minutes / 60)}H${minutes % 60}M`;

/** "userId==7;date=ge=2026-12-14;date=le=2026-12-20" → its parts. */
function parseFilter(filter: string) {
	const parts = new Map<string, string>();
	for (const part of filter.split(";")) {
		const match = /^(\w+)(==|=ge=|=le=)(.+)$/.exec(part);
		if (match) parts.set(`${match[1]}${match[2]}`, match[3] ?? "");
	}
	return parts;
}

/** A vacation day on Wednesday two weeks ago, and a week off after Christmas. */
function absences(today: string) {
	const monday = shift(today, -((dateOf(today).getDay() + 6) % 7));
	const pastDay = shift(monday, -12);
	const holidayFrom = shift(monday, 14);
	const holidayTo = shift(monday, 18);
	const workingDays = (from: string, to: string) => {
		const days = [];
		for (let d = from; d <= to; d = shift(d, 1))
			if (!isWeekend(d)) days.push({ date: d, length: 1 });
		return days;
	};
	return [
		{
			id: 11,
			userId,
			absenceType: VACATION,
			from: pastDay,
			to: pastDay,
			state: "APPROVED",
			workingDays: workingDays(pastDay, pastDay),
		},
		{
			id: 12,
			userId,
			absenceType: VACATION,
			from: holidayFrom,
			to: holidayTo,
			state: "APPROVED",
			workingDays: workingDays(holidayFrom, holidayTo),
		},
	];
}

const onVacation = (day: string, today: string) =>
	absences(today).some((a) => a.from <= day && a.to >= day);

/** Today's stamps, up to now. */
function stamps(now: Date) {
	const at = (h: number, m: number) => {
		const d = new Date(now);
		d.setHours(h, m, 0, 0);
		return d;
	};
	const plan: [string, Date][] = [
		["START_WORK", at(8, 50)],
		["START_BREAK", at(12, 15)],
		["START_WORK", at(12, 50)],
	];
	const done = plan.filter(([, t]) => t <= now);
	return done.map(([stampType, t], i) => ({
		id: 100 + i,
		userId,
		crewId,
		stampType,
		stampStatus: i === done.length - 1 ? "OPEN" : "CLOSED",
		timestamp: t.toISOString(),
		allocationDate: dayKey(now),
		chainStartStampId: 100,
	}));
}

/** Worked minutes of a finished day: 7h–9h on workdays, none when away. */
const workedOn = (day: string, today: string) =>
	isWeekend(day) || onVacation(day, today) || day >= today
		? 0
		: randomInt(`crewmeister:${day}`, 7 * 60, 9 * 60 + 10);

const targetOn = (day: string, today: string) =>
	isWeekend(day) || onVacation(day, today) ? 0 : 8 * 60;

const page = (content: unknown[]) => ({ content, hasNextPage: false });

/** Answers for the Crewmeister endpoints; undefined for others. */
export function crewmeisterResponse(url: URL, now = new Date()): unknown {
	const today = dayKey(now);
	const filter = parseFilter(url.searchParams.get("filter") ?? "");
	const range = () => {
		const from = filter.get("date=ge=") ?? today;
		const to = filter.get("date=le=") ?? today;
		const days = [];
		for (let d = from; d <= to && days.length < 400; d = shift(d, 1))
			days.push(d);
		return days;
	};
	switch (url.pathname) {
		case "/api/v3/platform-app/users":
			return page([
				{ id: userId, name: "Demo User", email: "demo@acme.example" },
			]);
		case "/api/v3/timetracking/time-accounts":
			return page([{ crewId, type: "WORKING_TIME" }]);
		case "/api/v3/timetracking/stamps": {
			const day = filter.get("allocationDate==");
			return page(day && day !== today ? [] : stamps(now));
		}
		case "/api/v3/timetracking/durations":
			return page(
				range().flatMap((day) => [
					...(workedOn(day, today)
						? [
								{
									date: day,
									duration: iso(workedOn(day, today)),
									type: "WORKING_TIME",
									userId,
								},
							]
						: []),
					...(targetOn(day, today)
						? [
								{
									date: day,
									duration: iso(targetOn(day, today)),
									type: "TARGET",
									userId,
								},
							]
						: []),
				]),
			);
		case "/api/v3/timetracking/duration-balances": {
			let balance = 3 * 60 + 20;
			return page(
				range()
					.filter((day) => day < today)
					.map((day) => {
						balance += workedOn(day, today) - targetOn(day, today);
						return { date: day, balance: iso(balance), userId };
					}),
			);
		}
		case "/api/v3/timetracking/day-kind-calendar-days":
			return page([]);
		case "/api/v3/absencemanager/absences": {
			const from = filter.get("from=le=");
			const to = filter.get("to=ge=");
			return page(
				absences(today).filter(
					(a) => (!from || a.from <= from) && (!to || a.to >= to),
				),
			);
		}
		case "/api/v3/absencemanager/absence-type-settings":
			return page([
				{ absenceTypeId: VACATION, name: "Vacation", enabled: true },
			]);
		case "/api/v3/absencemanager/entitlement-balances":
			return page([{ remainingDays: 9.5 }]);
		default:
			return undefined;
	}
}
