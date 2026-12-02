// Accounts: Phase 2 Functions 4 (Sign_in_with_Discord) and 5 (Update_account),
// plus the Phase 3 guest login.
import type { PoolConnection } from 'mysql2/promise';
import { select, run, transaction, sqlError, UserError } from '../db';

export type User = { ID: number; Discord_id: string | null; First_name: string; Last_name: string };

export async function getUser(id: number) {
	const rows = await select<User>(
		'SELECT U.ID, U.Discord_id, U.First_name, U.Last_name FROM USER AS U WHERE U.ID = ?',
		[id]
	);
	return rows[0] ?? null;
}

function validateName(first: string, last: string) {
	if (!first || !last) throw new UserError('First and last name are required.');
	if (first.length > 50 || last.length > 50) throw new UserError('Names are at most 50 characters.');
}

// ---------------------------------------------------------------------------
// Function 4: Sign_in_with_Discord
// ---------------------------------------------------------------------------

/** (1)-(2) Look up the Discord account. Returns null for a first-time sign-in. */
export async function findUserByDiscordId(discordId: string) {
	const rows = await select<User>(
		'SELECT U.ID, U.Discord_id, U.First_name, U.Last_name FROM USER AS U WHERE U.Discord_id = ?',
		[discordId]
	);
	return rows[0] ?? null;
}

/**
 * (3) First sign-in: create the account with the name (and any courses) the user entered.
 * Returns the new ID.
 */
export async function createDiscordUser(
	discordId: string,
	first: string,
	last: string,
	interests: InterestInput[] = []
) {
	validateName(first, last);
	await validateInterests(interests);
	try {
		return await transaction(async (conn) => {
			const result = await run(
				'INSERT INTO USER (Discord_id, First_name, Last_name) VALUES (?, ?, ?)',
				[discordId, first, last],
				conn
			);
			await insertInterests(result.insertId, interests, conn);
			return result.insertId;
		});
	} catch (err) {
		// UNIQUE (Discord_id): the account was created in another tab.
		if (sqlError(err) === 'ER_DUP_ENTRY') return (await findUserByDiscordId(discordId))!.ID;
		throw err;
	}
}

// ---------------------------------------------------------------------------
// Guest login (Phase 3): no Discord account, negative ID, Discord_id NULL.
// ---------------------------------------------------------------------------
export async function createGuestUser(first: string, last: string, interests: InterestInput[] = []) {
	validateName(first, last);
	await validateInterests(interests);
	return transaction(async (conn) => {
		// Next guest ID: one below the smallest existing guest ID (-1 for the first guest).
		// FOR UPDATE locks those rows so two guests can't get the same ID.
		const [row] = await select<{ Next_ID: number }>(
			'SELECT COALESCE(MIN(U.ID), 0) - 1 AS Next_ID FROM USER AS U WHERE U.ID < 0 FOR UPDATE',
			[],
			conn
		);
		await run(
			'INSERT INTO USER (ID, Discord_id, First_name, Last_name) VALUES (?, NULL, ?, ?)',
			[row.Next_ID, first, last],
			conn
		);
		await insertInterests(row.Next_ID, interests, conn);
		return row.Next_ID;
	});
}

// ---------------------------------------------------------------------------
// Function 5: Update_account
// ---------------------------------------------------------------------------
export type Interest = { Course_code: string; Name: string; Type: 'student' | 'tutor' };

export function getInterests(userId: number) {
	return select<Interest>(
		`SELECT I.Course_code, C.Name, I.Type
		   FROM INTERESTED_IN AS I
		   JOIN COURSE AS C ON C.Code = I.Course_code
		  WHERE I.User_ID = ?
		  ORDER BY I.Course_code`,
		[userId]
	);
}

export type Course = { Code: string; Name: string };

/** LIKE treats % and _ as wildcards; match them literally in what the user typed. */
const likeLiteral = (s: string) => s.replace(/[\\%_]/g, (c) => `\\${c}`);

/**
 * Course search for the course pickers (fuzzy, best matches first):
 *   0. the code starts with what was typed, ignoring spaces and underscores ("cmpsc 33")
 *   1. the title starts with it ("database")
 *   2. every typed word is somewhere in the code or title ("systems database", "3380 cmp")
 *   3. every typed word's first three letters are there, and the rest in order (typos:
 *      "databse systms" in Database Systems)
 *   4. every typed word's letters appear in that order ("cs3380" in CMP_SC 3380)
 */
export function searchCourses(q: string, limit = 8) {
	const words = q.toLowerCase().split(/\s+/).filter(Boolean).slice(0, 6);
	if (!words.length) return Promise.resolve([] as Course[]);
	const compact = words.join('').replace(/_/g, '');
	const haystack = "CONCAT(C.Code, ' ', C.Name)";
	const each = words.map(() => `${haystack} LIKE ?`).join(' AND ');
	const inOrder = words.map((w) => `%${[...w.replace(/_/g, '')].map(likeLiteral).join('%')}%`);
	const anywhere = words.map((w) => `%${likeLiteral(w)}%`);
	const starts = words.map((w) => `%${likeLiteral(w.slice(0, 3))}%`);
	return select<Course>(
		`SELECT C.Code, C.Name
		   FROM COURSE AS C
		  WHERE ${each}
		  ORDER BY CASE
		             WHEN REPLACE(REPLACE(C.Code, '_', ''), ' ', '') LIKE ? THEN 0
		             WHEN C.Name LIKE ? THEN 1
		             WHEN ${each} THEN 2
		             WHEN ${each} THEN 3
		             ELSE 4
		           END,
		           C.Code
		  LIMIT ${Math.trunc(limit)}`,
		[...inOrder, `${likeLiteral(compact)}%`, `${likeLiteral(words.join(' '))}%`, ...anywhere, ...starts]
	);
}

/** Returns the codes in the list that are not in COURSE. */
export async function unknownCourses(codes: string[]) {
	if (!codes.length) return [];
	const found = await select<{ Code: string }>('SELECT C.Code FROM COURSE AS C WHERE C.Code IN (?)', [codes]);
	const known = new Set(found.map((c) => c.Code));
	return codes.filter((c) => !known.has(c));
}

/** A course the user studies or tutors, as entered in a form. */
export type InterestInput = { code: string; type: string };

/** Every course code must exist and be listed once; every type is student or tutor. */
async function validateInterests(interests: InterestInput[]) {
	const codes = interests.map((i) => i.code);
	if (new Set(codes).size !== codes.length) throw new UserError('Each course can be listed once.');
	if (!interests.every((i) => i.type === 'student' || i.type === 'tutor'))
		throw new UserError('Type must be student or tutor.');
	const unknown = await unknownCourses(codes);
	if (unknown.length) throw new UserError(`Unknown course: ${unknown.join(', ')}`);
}

async function insertInterests(userId: number, interests: InterestInput[], conn: PoolConnection) {
	if (!interests.length) return;
	await run(
		'INSERT INTO INTERESTED_IN (User_ID, Course_code, Type) VALUES ?',
		[interests.map((i) => [userId, i.code, i.type])],
		conn
	);
}

export async function updateAccount(userId: number, first: string, last: string, interests: InterestInput[]) {
	// (1) Check the names, every course code, and every type.
	validateName(first, last);
	await validateInterests(interests);

	// (2) Begin a transaction.
	await transaction(async (conn) => {
		// (3) Update the name.
		await run('UPDATE USER SET First_name = ?, Last_name = ? WHERE ID = ?', [first, last, userId], conn);
		// (4) Replace the user's courses.
		await run('DELETE FROM INTERESTED_IN WHERE User_ID = ?', [userId], conn);
		await insertInterests(userId, interests, conn);
	});
	// (5) Commit, then the page shows the updated profile.
}
