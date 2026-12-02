import mysql from 'mysql2/promise';
import type { Pool, PoolConnection, ResultSetHeader } from 'mysql2/promise';
import { DATABASE_URL } from '$app/env/private';
import { dev } from '$app/env';

/** Every date and time in the database is America/Chicago (campus) local time. */
export const TIME_ZONE = 'America/Chicago';

export const pool: Pool = mysql.createPool({
	uri: DATABASE_URL,
	connectionLimit: 10,
	// DATE / TIME / DATETIME come back as plain strings, never shifted into JS Date time zones.
	dateStrings: true,
	// AVG() returns DECIMAL; return it as a number instead of a string.
	decimalNumbers: true
});

/** Current UTC offset of America/Chicago, e.g. "-06:00" (used only if MySQL lacks time zone tables). */
function chicagoOffset() {
	const part = new Intl.DateTimeFormat('en-US', { timeZone: TIME_ZONE, timeZoneName: 'longOffset' })
		.formatToParts(new Date())
		.find((p) => p.type === 'timeZoneName')?.value;
	return part?.replace('GMT', '') || '-06:00';
}

// Each new connection runs in campus time, so NOW() and CURDATE() mean campus time.
pool.pool.on('connection', (conn) => {
	conn.query('SET time_zone = ?', [TIME_ZONE], (err) => {
		if (err) {
			console.warn(
				`MySQL has no time zone tables; falling back to a fixed offset. ` +
					`Load them with: mysql_tzinfo_to_sql /usr/share/zoneinfo | mysql -u root mysql`
			);
			conn.query('SET time_zone = ?', [chicagoOffset()]);
		}
	});
});

type Runner = Pool | PoolConnection;

function log(sql: string, params: unknown[]) {
	if (!dev) return;
	const flat = sql.replace(/\s+/g, ' ').trim();
	console.log(`\x1b[36m[sql]\x1b[0m ${flat}${params.length ? `  \x1b[2m${JSON.stringify(params)}\x1b[0m` : ''}`);
}

/** Runs a SELECT and returns its rows. */
export async function select<T>(sql: string, params: unknown[] = [], db: Runner = pool): Promise<T[]> {
	log(sql, params);
	const [rows] = await db.query(sql, params);
	return rows as T[];
}

/** Runs an INSERT / UPDATE / DELETE and returns the result header (insertId, affectedRows). */
export async function run(sql: string, params: unknown[] = [], db: Runner = pool): Promise<ResultSetHeader> {
	log(sql, params);
	const [result] = await db.query(sql, params);
	return result as ResultSetHeader;
}

/** Runs fn inside a transaction: COMMIT if it returns, ROLLBACK if it throws. */
export async function transaction<T>(fn: (conn: PoolConnection) => Promise<T>): Promise<T> {
	const conn = await pool.getConnection();
	try {
		log('START TRANSACTION', []);
		await conn.beginTransaction();
		const result = await fn(conn);
		await conn.commit();
		log('COMMIT', []);
		return result;
	} catch (err) {
		await conn.rollback();
		log('ROLLBACK', []);
		throw err;
	} finally {
		conn.release();
	}
}

/**
 * When schema.sql last created the database, in Unix seconds. A reset starts user IDs over, so a session
 * from before it may point at someone else's account. Not logged: it runs on every request.
 */
export async function databaseCreatedAt(): Promise<number> {
	const [rows] = await pool.query(
		`SELECT UNIX_TIMESTAMP(CREATE_TIME) AS Created FROM information_schema.TABLES
		WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'USER'`
	);
	return (rows as { Created: number }[])[0]?.Created ?? 0;
}

/** MySQL error code of a failed query, e.g. 'ER_DUP_ENTRY'. */
export function sqlError(err: unknown): string | undefined {
	return (err as { code?: string })?.code;
}

/** A rule violation the user can fix; pages show its message. */
export class UserError extends Error {}
