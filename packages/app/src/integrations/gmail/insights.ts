/** Gmail accepts Unix seconds in after:/before:, so ranges are exact. */
const epoch = (date: Date) => Math.floor(date.getTime() / 1000);

export const insightQueries = {
	sent: (from: Date, to: Date) =>
		`in:sent after:${epoch(from)} before:${epoch(to)} -in:chats`,
};
