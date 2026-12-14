import type { SqlDriver } from "@dashboard/platform/db/driver";
import initSqlJs, { type SqlValue } from "sql.js";
import wasmUrl from "sql.js/dist/sql-wasm.wasm?url";

/** Pure: a bound value sql.js accepts (it has no booleans or undefined). */
export function toSqlValue(value: unknown): SqlValue {
	if (value === undefined || value === null) return null;
	if (typeof value === "boolean") return value ? 1 : 0;
	if (typeof value === "bigint") return Number(value);
	if (value instanceof Date) return value.getTime();
	if (typeof value === "number" || typeof value === "string") return value;
	if (value instanceof Uint8Array) return value;
	return JSON.stringify(value);
}

/**
 * SQLite in the browser (WebAssembly), in memory: every page load starts
 * from an empty database, migrated and seeded with demo data.
 */
export async function createSqlJsDriver(): Promise<SqlDriver> {
	const SQL = await initSqlJs({ locateFile: () => wasmUrl });
	const db = new SQL.Database();
	return {
		async execute(sql, params) {
			db.run(sql, params.map(toSqlValue));
		},
		async select(sql, params) {
			const statement = db.prepare(sql, params.map(toSqlValue));
			const rows: unknown[][] = [];
			try {
				while (statement.step()) rows.push(statement.get());
			} finally {
				statement.free();
			}
			return rows;
		},
	};
}
