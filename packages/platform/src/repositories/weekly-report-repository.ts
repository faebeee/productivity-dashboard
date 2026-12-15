import { and, desc, eq } from "drizzle-orm";
import type { SecretCipher } from "../crypto";
import type { AppDatabase } from "../db/client";
import { weeklyReports } from "../db/schema";

export interface StoredWeeklyReport {
	id: string;
	contextId: string;
	/** "YYYY-MM-DD" of the week's Monday. */
	weekKey: string;
	weekFrom: Date;
	weekTo: Date;
	/** The report as JSON; its shape belongs to the app. */
	content: string;
	createdAt: Date;
}

/**
 * Saved weekly reports, encrypted at rest. Insert-only: there is no way to
 * change or delete one (the database refuses it too).
 */
export interface WeeklyReportRepository {
	/**
	 * Saves the report of a week, unless that context already has one: then
	 * the existing report is returned and nothing changes.
	 */
	create(
		report: Omit<StoredWeeklyReport, "id" | "createdAt">,
	): Promise<StoredWeeklyReport>;
	get(id: string): Promise<StoredWeeklyReport | null>;
	find(contextId: string, weekKey: string): Promise<StoredWeeklyReport | null>;
	/** A context's reports, newest week first. */
	list(contextId: string): Promise<StoredWeeklyReport[]>;
}

export function createDrizzleWeeklyReportRepository(
	db: AppDatabase,
	cipher: SecretCipher,
): WeeklyReportRepository {
	const decrypt = async (
		row: typeof weeklyReports.$inferSelect,
	): Promise<StoredWeeklyReport> => ({
		...row,
		content: await cipher.decrypt(row.content),
	});
	const decryptOne = async (
		row: typeof weeklyReports.$inferSelect | undefined,
	) => (row ? decrypt(row) : null);

	const find = async (contextId: string, weekKey: string) =>
		decryptOne(
			await db
				.select()
				.from(weeklyReports)
				.where(
					and(
						eq(weeklyReports.contextId, contextId),
						eq(weeklyReports.weekKey, weekKey),
					),
				)
				.get(),
		);

	return {
		async create(report) {
			await db
				.insert(weeklyReports)
				.values({
					...report,
					id: crypto.randomUUID(),
					content: await cipher.encrypt(report.content),
					createdAt: new Date(),
				})
				.onConflictDoNothing()
				.run();
			const saved = await find(report.contextId, report.weekKey);
			if (!saved) throw new Error("The weekly report wasn't saved.");
			return saved;
		},

		async get(id) {
			return decryptOne(
				await db
					.select()
					.from(weeklyReports)
					.where(eq(weeklyReports.id, id))
					.get(),
			);
		},

		find,

		async list(contextId) {
			const rows = await db
				.select()
				.from(weeklyReports)
				.where(eq(weeklyReports.contextId, contextId))
				.orderBy(desc(weeklyReports.weekFrom))
				.all();
			return Promise.all(rows.map(decrypt));
		},
	};
}
