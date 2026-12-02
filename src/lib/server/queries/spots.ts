// Study spot map: Phase 2 Functions 1 (Add_or_edit_study_spot), 2 (Submit_crowd_report)
// and 3 (Search_study_spots), plus the spot detail page.
import type { PoolConnection } from 'mysql2/promise';
import { select, run, transaction, sqlError, UserError } from '../db';
import { AMENITIES, MAP_HEIGHT, MAP_WIDTH, type Amenity } from '#lib/constants.ts';
import { isBuilding } from '../buildings';

export type SpotRow = {
	ID: number;
	X: number;
	Y: number;
	Building: string;
	Room_number: string | null;
	Recent_reports: number;
	Avg_noise_level: number | null;
	Avg_busyness: number | null;
	Num_of_seats: number | null;
	Photo_url: string | null;
	Minutes_since_report: number | null;
	Amenities: string | null; // comma-separated
};

// STUDY_SPOT joined with its derived attributes (view STUDY_SPOT_SUMMARY) and amenities.
const SPOT_COLUMNS = `
	S.ID, S.X, S.Y, S.Building, S.Room_number,
	V.Recent_reports, V.Avg_noise_level, V.Avg_busyness, V.Num_of_seats, V.Photo_url,
	TIMESTAMPDIFF(MINUTE, V.Last_report, NOW()) AS Minutes_since_report,
	(SELECT GROUP_CONCAT(A.Amenity ORDER BY A.Amenity SEPARATOR ',')
	   FROM STUDY_SPOT_AMENITY AS A
	  WHERE A.Spot_ID = S.ID) AS Amenities`;

// ---------------------------------------------------------------------------
// Function 3: Search_study_spots
// ---------------------------------------------------------------------------
export type SpotFilters = {
	building: string | null;
	amenities: Amenity[];
	maxNoise: number | null; // 1-3
	maxBusy: number | null; // percent
};

export async function searchSpots(f: SpotFilters) {
	const where: string[] = [];
	const params: unknown[] = [];
	// (1) Filter by building.
	if (f.building) {
		where.push('S.Building = ?');
		params.push(f.building);
	}
	// (2) Keep spots that have every required amenity.
	if (f.amenities.length) {
		where.push(`(SELECT COUNT(*) FROM STUDY_SPOT_AMENITY AS A
		              WHERE A.Spot_ID = S.ID AND A.Amenity IN (?)) = ?`);
		params.push(f.amenities, f.amenities.length);
	}
	// (3)-(5) The view computes the 30-day averages; drop spots above the limits.
	// Spots with no recent reports have unknown values and are kept.
	if (f.maxNoise !== null) {
		where.push('(V.Avg_noise_level IS NULL OR V.Avg_noise_level <= ?)');
		params.push(f.maxNoise);
	}
	if (f.maxBusy !== null) {
		where.push('(V.Avg_busyness IS NULL OR V.Avg_busyness <= ?)');
		params.push(f.maxBusy);
	}
	return select<SpotRow>(
		`SELECT ${SPOT_COLUMNS}
		   FROM STUDY_SPOT AS S
		   JOIN STUDY_SPOT_SUMMARY AS V ON V.Spot_ID = S.ID
		  ${where.length ? 'WHERE ' + where.join('\n		    AND ') : ''}
		  ORDER BY S.Building, S.Room_number`,
		params
	);
}

/** Buildings that have at least one spot (for the search filter). */
export async function spotBuildings() {
	const rows = await select<{ Building: string }>(
		'SELECT DISTINCT S.Building FROM STUDY_SPOT AS S ORDER BY S.Building'
	);
	return rows.map((r) => r.Building);
}

export type SpotOption = { ID: number; Building: string; Room_number: string | null };

/** All spots, for pickers (e.g. the meetup form). */
export function listSpots() {
	return select<SpotOption>(
		'SELECT S.ID, S.Building, S.Room_number FROM STUDY_SPOT AS S ORDER BY S.Building, S.Room_number'
	);
}

// ---------------------------------------------------------------------------
// Spot detail page
// ---------------------------------------------------------------------------
export async function getSpot(id: number) {
	const rows = await select<SpotRow>(
		`SELECT ${SPOT_COLUMNS}
		   FROM STUDY_SPOT AS S
		   JOIN STUDY_SPOT_SUMMARY AS V ON V.Spot_ID = S.ID
		  WHERE S.ID = ?`,
		[id]
	);
	return rows[0] ?? null;
}

export type ReportRow = {
	First_name: string;
	Last_name: string;
	Timestamp: string;
	Minutes_ago: number;
	Num_of_seats: number | null;
	Noise_level: number | null;
	Is_busy: number | null;
	Photo_url: string | null;
};

/** The spot's reports from the last 30 days, newest first. */
export function recentReports(spotId: number) {
	return select<ReportRow>(
		`SELECT U.First_name, U.Last_name, R.Timestamp,
		        TIMESTAMPDIFF(MINUTE, R.Timestamp, NOW()) AS Minutes_ago,
		        R.Num_of_seats, R.Noise_level, R.Is_busy, R.Photo_url
		   FROM CROWD_REPORT AS R
		   JOIN USER AS U ON U.ID = R.User_ID
		  WHERE R.Spot_ID = ? AND R.Timestamp >= NOW() - INTERVAL 30 DAY
		  ORDER BY R.Timestamp DESC
		  LIMIT 25`,
		[spotId]
	);
}

/** Upcoming meetups at the spot. */
export function meetupsAtSpot(spotId: number) {
	return select<{ ID: number; Date: string; Time: string; Note: string | null; Courses: string }>(
		`SELECT M.ID, M.Date, M.Time, M.Note,
		        (SELECT GROUP_CONCAT(SB.Course_code ORDER BY SB.Course_code SEPARATOR ', ')
		           FROM SUBJECTS AS SB WHERE SB.Meetup_ID = M.ID) AS Courses
		   FROM MEETUP AS M
		  WHERE M.Spot_ID = ? AND TIMESTAMP(M.Date, M.Time) > NOW()
		  ORDER BY M.Date, M.Time`,
		[spotId]
	);
}

// ---------------------------------------------------------------------------
// Function 1: Add_or_edit_study_spot
// ---------------------------------------------------------------------------
export type SpotInput = {
	building: string;
	room: string | null;
	x: number;
	y: number;
	amenities: string[];
};

export function validateSpot(s: SpotInput) {
	// (1) Check X and Y, the building, and every amenity.
	if (!Number.isInteger(s.x) || !Number.isInteger(s.y) || s.x < 0 || s.y < 0 || s.x > MAP_WIDTH || s.y > MAP_HEIGHT)
		throw new UserError('Pick a location on the map.');
	if (!isBuilding(s.building)) throw new UserError('Choose a building from the campus list.');
	if (s.room && s.room.length > 10) throw new UserError('Room number is at most 10 characters.');
	if (!s.amenities.every((a) => (AMENITIES as readonly string[]).includes(a)))
		throw new UserError('Unknown amenity.');
}

/** Inserts a new spot and its amenities on `conn` (inside the caller's transaction). Returns its ID. */
export async function insertSpot(conn: PoolConnection, s: SpotInput): Promise<number> {
	try {
		const result = await run(
			'INSERT INTO STUDY_SPOT (X, Y, Building, Room_number) VALUES (?, ?, ?, ?)',
			[s.x, s.y, s.building, s.room],
			conn
		);
		await insertAmenities(conn, result.insertId, s.amenities);
		return result.insertId;
	} catch (err) {
		throw duplicatePoint(err);
	}
}

async function insertAmenities(conn: PoolConnection, spotId: number, amenities: string[]) {
	if (!amenities.length) return;
	await run('INSERT INTO STUDY_SPOT_AMENITY (Spot_ID, Amenity) VALUES ?', [amenities.map((a) => [spotId, a])], conn);
}

/** The candidate key (X, Y) rejects a second spot at the same point. */
function duplicatePoint(err: unknown) {
	return sqlError(err) === 'ER_DUP_ENTRY'
		? new UserError('Another study spot is already at that exact point. Move the pin slightly.')
		: err;
}

/** Saves a new spot (id = null) or edits an existing one. Returns the spot ID. */
export async function saveSpot(id: number | null, s: SpotInput): Promise<number> {
	validateSpot(s);
	// (2) Begin a transaction.
	return transaction(async (conn) => {
		// (3) Insert the new spot (with its amenities)...
		if (id === null) return insertSpot(conn, s);
		// (3) ...or update the existing one.
		try {
			const result = await run(
				'UPDATE STUDY_SPOT SET X = ?, Y = ?, Building = ?, Room_number = ? WHERE ID = ?',
				[s.x, s.y, s.building, s.room, id],
				conn
			);
			if (result.affectedRows === 0) throw new UserError('That study spot no longer exists.');
		} catch (err) {
			throw duplicatePoint(err);
		}
		// (4) Replace the spot's amenities.
		await run('DELETE FROM STUDY_SPOT_AMENITY WHERE Spot_ID = ?', [id], conn);
		await insertAmenities(conn, id, s.amenities);
		// (5) Commit (in transaction()), then the page displays the spot.
		return id;
	});
}

// ---------------------------------------------------------------------------
// Function 2: Submit_crowd_report
// ---------------------------------------------------------------------------
export type ReportInput = {
	seats: number | null;
	noise: number | null;
	busy: boolean | null;
	photoUrl: string | null;
};

export async function submitReport(userId: number, spotId: number, r: ReportInput) {
	// (1) Check that the spot exists.
	const spot = await select('SELECT S.ID FROM STUDY_SPOT AS S WHERE S.ID = ?', [spotId]);
	if (!spot.length) throw new UserError('That study spot does not exist.');
	// (2) Reject an empty report or an out-of-range value. (CHECK constraints enforce this too.)
	if (r.seats === null && r.noise === null && r.busy === null && r.photoUrl === null)
		throw new UserError('Fill in at least one field.');
	if (r.noise !== null && ![1, 2, 3].includes(r.noise)) throw new UserError('Noise level must be 1, 2 or 3.');
	if (r.seats !== null && (!Number.isInteger(r.seats) || r.seats < 0 || r.seats > 32767))
		throw new UserError('Open seats must be a whole number, 0 or more.');
	if (r.photoUrl !== null && (!/^https?:\/\/\S+$/.test(r.photoUrl) || r.photoUrl.length > 500))
		throw new UserError('Photo must be an http(s) URL of at most 500 characters.');
	// (3) Insert the report, timestamped by the database.
	try {
		await run(
			`INSERT INTO CROWD_REPORT (Spot_ID, User_ID, Timestamp, Num_of_seats, Noise_level, Is_busy, Photo_url)
			 VALUES (?, ?, NOW(), ?, ?, ?, ?)`,
			[spotId, userId, r.seats, r.noise, r.busy, r.photoUrl]
		);
	} catch (err) {
		// PK (Spot_ID, User_ID, Timestamp): one report per user per spot per second.
		if (sqlError(err) === 'ER_DUP_ENTRY') throw new UserError('You just reported this spot. Try again in a moment.');
		if (sqlError(err) === 'ER_CHECK_CONSTRAINT_VIOLATED') throw new UserError('The report has an invalid value.');
		throw err;
	}
	// (4) The page reloads the spot's updated summary.
}
