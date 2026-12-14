import type { AppDatabase } from "../db/client";
import { marks } from "../db/schema";

/** Small named values the app remembers between runs (see `marks`). */
export interface MarkRepository {
	list(): Promise<Record<string, string>>;
	set(key: string, value: string): Promise<void>;
}

export function createDrizzleMarkRepository(db: AppDatabase): MarkRepository {
	return {
		async list() {
			const rows = await db.select().from(marks).all();
			return Object.fromEntries(rows.map((row) => [row.key, row.value]));
		},

		async set(key, value) {
			const updatedAt = new Date();
			await db
				.insert(marks)
				.values({ key, value, updatedAt })
				.onConflictDoUpdate({ target: marks.key, set: { value, updatedAt } })
				.run();
		},
	};
}
