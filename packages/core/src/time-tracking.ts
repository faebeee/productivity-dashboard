/** Time tracking (clocking in and out), e.g. from Crewmeister. */

export type ClockState = "working" | "break" | "off";

/** Where you stand today, from a time-tracking source. */
export interface ClockStatus {
	/** Integration id. */
	source: string;
	state: ClockState;
	/** ISO: when the current work or break started (absent when off). */
	since?: string;
	/** Worked so far today, in minutes, including the running part. */
	workedMinutes: number;
	/** Today's target in minutes; null when the source doesn't say. */
	targetMinutes: number | null;
	/** Overtime balance in minutes (negative: behind); null when unknown. */
	balanceMinutes: number | null;
	/** Today is a working day for you (not a holiday, weekend or absence). */
	workingDay: boolean;
	/** Where to clock in or out. */
	url: string;
}
