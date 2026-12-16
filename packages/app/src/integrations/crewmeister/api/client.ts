import { TTL, ttlByPath } from "@dashboard/platform/cache-ttl";
import { createHttpClient, type FetchFn } from "@dashboard/platform/http";
import { CREWMEISTER_API, CREWMEISTER_ID } from "../constants";
import {
	crewmeisterAbsencePageSchema,
	crewmeisterAbsenceTypePageSchema,
	crewmeisterDayKindPageSchema,
	crewmeisterDurationBalancePageSchema,
	crewmeisterDurationPageSchema,
	crewmeisterEntitlementBalancePageSchema,
	crewmeisterStampPageSchema,
	crewmeisterTimeAccountPageSchema,
	crewmeisterUserPageSchema,
} from "./schemas";

/** You and your crew: every computed resource needs both. */
export interface CrewmeisterScope {
	userId: number;
	crewId: number;
}

/** A closed date range, yyyy-MM-dd, both ends included. */
export interface DayRange {
	from: string;
	to: string;
}

/** Pure: Crewmeister's filter syntax, `a==1;date=ge=2026-12-01;date=le=…`. */
export function crewmeisterFilter(
	equals: Record<string, string | number>,
	range?: DayRange,
	field = "date",
): string {
	return [
		...Object.entries(equals).map(([key, value]) => `${key}==${value}`),
		...(range ? [`${field}=ge=${range.from}`, `${field}=le=${range.to}`] : []),
	].join(";");
}

const TIME = "/api/v3/timetracking";
const ABSENCES = "/api/v3/absencemanager";

/** Thin, typed wrapper over the Crewmeister API v3. No mapping, no policy. */
export function createCrewmeisterApi(connection: string, fetch?: FetchFn) {
	const http = createHttpClient({
		integrationId: CREWMEISTER_ID,
		baseUrl: CREWMEISTER_API,
		connection,
		fetch,
		ttl: ttlByPath(
			[
				[/\/(users|time-accounts|absence-type-settings)$/, TTL.stable],
				// Clocking in or out should show within seconds.
				[/\/stamps$/, TTL.live],
				[
					/\/(duration-balances|entitlement-balances|day-kind-calendar-days)$/,
					TTL.slow,
				],
			],
			TTL.list,
		),
	});
	const scope = ({ userId, crewId }: CrewmeisterScope) => ({ crewId, userId });

	return {
		/** Users you can see: only yourself, for a regular member. */
		users: () =>
			http.get("/api/v3/platform-app/users", crewmeisterUserPageSchema),

		/** Your crew's time accounts (each carries the crew id). */
		timeAccounts: () =>
			http.get(`${TIME}/time-accounts`, crewmeisterTimeAccountPageSchema),

		/** Your stamps of one day, oldest first. */
		stampsOn: (userId: number, day: string) =>
			http.get(`${TIME}/stamps`, crewmeisterStampPageSchema, {
				filter: crewmeisterFilter({ userId, allocationDate: day }),
				sort: "timestamp",
			}),

		/** Your newest stamp (it names your crew). */
		latestStamp: (userId: number) =>
			http.get(`${TIME}/stamps`, crewmeisterStampPageSchema, {
				filter: crewmeisterFilter({ userId }),
				sort: "-timestamp",
				size: 1,
			}),

		/** Worked, target… time per day. */
		durations: (who: CrewmeisterScope, range: DayRange, size?: number) =>
			http.get(`${TIME}/durations`, crewmeisterDurationPageSchema, {
				filter: crewmeisterFilter(scope(who), range),
				size,
			}),

		/** Overtime balance at the end of each day. */
		durationBalances: (who: CrewmeisterScope, range: DayRange) =>
			http.get(
				`${TIME}/duration-balances`,
				crewmeisterDurationBalancePageSchema,
				{ filter: crewmeisterFilter(scope(who), range) },
			),

		/** Working day, public holiday… per half day. */
		dayKinds: (who: CrewmeisterScope, range: DayRange) =>
			http.get(`${TIME}/day-kind-calendar-days`, crewmeisterDayKindPageSchema, {
				filter: crewmeisterFilter(scope(who), range),
			}),

		/** Absences matching a filter, earliest first. */
		absences: (filter: string) =>
			http.get(`${ABSENCES}/absences`, crewmeisterAbsencePageSchema, {
				filter,
				sort: "from",
			}),

		/** Absence types and their names (vacation, sickness…). */
		absenceTypes: () =>
			http.get(
				`${ABSENCES}/absence-type-settings`,
				crewmeisterAbsenceTypePageSchema,
			),

		/** Vacation balances on one day (takes exactly one date filter). */
		entitlementBalances: (who: CrewmeisterScope, day: string) =>
			http.get(
				`${ABSENCES}/entitlement-balances`,
				crewmeisterEntitlementBalancePageSchema,
				{ filter: crewmeisterFilter({ ...scope(who), date: day }) },
			),
	};
}

export type CrewmeisterApi = ReturnType<typeof createCrewmeisterApi>;
