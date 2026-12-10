import { z } from "zod";

/** Every list answers with a page: `content` plus paging flags. */
export const page = <T extends z.ZodType>(item: T) =>
	z.object({
		content: z.array(item).default([]),
		hasNextPage: z.boolean().optional(),
		totalElements: z.number().optional(),
	});

/** GET /api/v3/platform-app/users: only yourself, for a regular member. */
export const crewmeisterUserSchema = z.object({
	id: z.number(),
	name: z.string().nullable().optional(),
	email: z.string().nullable().optional(),
	language: z.string().nullable().optional(),
});

/** GET /api/v3/timetracking/time-accounts: carries your crew's id. */
export const crewmeisterTimeAccountSchema = z.object({
	crewId: z.number(),
	type: z.string(),
});

/** A clock event: START_WORK, START_BREAK…; the running one is OPEN. */
export const crewmeisterStampSchema = z.object({
	id: z.number(),
	userId: z.number(),
	crewId: z.number(),
	stampType: z.string(),
	stampStatus: z.string(),
	/** ISO, UTC. */
	timestamp: z.string(),
	/** yyyy-MM-dd: the day the stamp counts for. */
	allocationDate: z.string().nullable().optional(),
	chainStartStampId: z.number().nullable().optional(),
});

/** Per day and type: WORKING_TIME, TARGET… as an ISO duration ("PT8H30M"). */
export const crewmeisterDurationSchema = z.object({
	date: z.string(),
	duration: z.string(),
	type: z.string(),
	userId: z.number().optional(),
});

/** Overtime balance at the end of a day, as an ISO duration (may be negative). */
export const crewmeisterDurationBalanceSchema = z.object({
	date: z.string(),
	balance: z.string(),
	userId: z.number().optional(),
});

/** Half-day kinds: WORKING_DAY, PUBLIC_HOLIDAY… */
export const crewmeisterDayKindSchema = z.object({
	date: z.string(),
	morning: z.string().nullable().optional(),
	afternoon: z.string().nullable().optional(),
	morningNote: z.string().nullable().optional(),
	afternoonNote: z.string().nullable().optional(),
});

export const crewmeisterAbsenceSchema = z.object({
	id: z.number(),
	userId: z.number(),
	absenceType: z.number(),
	/** yyyy-MM-dd, inclusive. */
	from: z.string(),
	to: z.string(),
	fromDayPart: z.string().nullable().optional(),
	toDayPart: z.string().nullable().optional(),
	/** DRAFT, REQUESTED, PRE_APPROVED, APPROVED, REJECTED, REVOKED. */
	state: z.string(),
	workingDays: z
		.array(z.object({ date: z.string(), length: z.number() }))
		.default([]),
});

export const crewmeisterAbsenceTypeSchema = z.object({
	absenceTypeId: z.number(),
	name: z.string().nullable().optional(),
	enabled: z.boolean().optional(),
});

/**
 * Vacation balance. Its fields weren't seen yet: kept loose, read by
 * `vacationDaysLeft`.
 */
export const crewmeisterEntitlementBalanceSchema = z.record(
	z.string(),
	z.unknown(),
);

export const crewmeisterUserPageSchema = page(crewmeisterUserSchema);
export const crewmeisterTimeAccountPageSchema = page(
	crewmeisterTimeAccountSchema,
);
export const crewmeisterStampPageSchema = page(crewmeisterStampSchema);
export const crewmeisterDurationPageSchema = page(crewmeisterDurationSchema);
export const crewmeisterDurationBalancePageSchema = page(
	crewmeisterDurationBalanceSchema,
);
export const crewmeisterDayKindPageSchema = page(crewmeisterDayKindSchema);
export const crewmeisterAbsencePageSchema = page(crewmeisterAbsenceSchema);
export const crewmeisterAbsenceTypePageSchema = page(
	crewmeisterAbsenceTypeSchema,
);
export const crewmeisterEntitlementBalancePageSchema = page(
	crewmeisterEntitlementBalanceSchema,
);

export type CrewmeisterStamp = z.infer<typeof crewmeisterStampSchema>;
export type CrewmeisterDuration = z.infer<typeof crewmeisterDurationSchema>;
export type CrewmeisterDurationBalance = z.infer<
	typeof crewmeisterDurationBalanceSchema
>;
export type CrewmeisterDayKind = z.infer<typeof crewmeisterDayKindSchema>;
export type CrewmeisterAbsence = z.infer<typeof crewmeisterAbsenceSchema>;
export type CrewmeisterAbsenceType = z.infer<
	typeof crewmeisterAbsenceTypeSchema
>;
