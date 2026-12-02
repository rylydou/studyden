// Meetups: Phase 2 Functions 6 (Create_meetup), 7 (List_meetups_for_my_courses)
// and 8 (RSVP_to_meetup), plus the meetup detail page.
import { select, run, transaction, sqlError, UserError } from '../db';
import { insertSpot, validateSpot, type SpotInput } from './spots';
import { unknownCourses } from './users';

export type MeetupRow = {
	ID: number;
	Date: string;
	Time: string;
	Note: string | null;
	Spot_ID: number;
	Building: string;
	Room_number: string | null;
	Courses: string; // comma-separated
	Attendees: number;
	Has_tutor: number; // 0 / 1
	Is_attending: number; // 0 / 1
	Is_future: number; // 0 / 1
};

// A meetup with its place, courses, attendee count, and tutor flag.
// The one parameter is the viewing user's ID (for Is_attending).
const MEETUP_COLUMNS = `
	M.ID, M.Date, M.Time, M.Note, M.Spot_ID, S.Building, S.Room_number,
	(SELECT GROUP_CONCAT(SB.Course_code ORDER BY SB.Course_code SEPARATOR ',')
	   FROM SUBJECTS AS SB WHERE SB.Meetup_ID = M.ID) AS Courses,
	(SELECT COUNT(*) FROM ATTENDING AS A WHERE A.Meetup_ID = M.ID) AS Attendees,
	EXISTS (SELECT *
	          FROM ATTENDING AS A
	          JOIN INTERESTED_IN AS I ON I.User_ID = A.User_ID AND I.Type = 'tutor'
	          JOIN SUBJECTS AS SB ON SB.Meetup_ID = A.Meetup_ID AND SB.Course_code = I.Course_code
	         WHERE A.Meetup_ID = M.ID) AS Has_tutor,
	EXISTS (SELECT * FROM ATTENDING AS A WHERE A.Meetup_ID = M.ID AND A.User_ID = ?) AS Is_attending,
	TIMESTAMP(M.Date, M.Time) > NOW() AS Is_future`;

// ---------------------------------------------------------------------------
// Function 7: List_meetups_for_my_courses
// ---------------------------------------------------------------------------
// (1) the user's courses (INTERESTED_IN), (2) upcoming meetups tagged with one of them,
// (3) join STUDY_SPOT for the place, (4)-(5) attendee count and tutor flag (MEETUP_COLUMNS),
// (6) sort by date and time.
export function meetupsForMyCourses(userId: number) {
	return select<MeetupRow>(
		`SELECT ${MEETUP_COLUMNS}
		   FROM MEETUP AS M
		   JOIN STUDY_SPOT AS S ON S.ID = M.Spot_ID
		  WHERE TIMESTAMP(M.Date, M.Time) > NOW()
		    AND M.ID IN (SELECT SB.Meetup_ID
		                   FROM SUBJECTS AS SB
		                   JOIN INTERESTED_IN AS I ON I.Course_code = SB.Course_code
		                  WHERE I.User_ID = ?)
		  ORDER BY M.Date, M.Time`,
		[userId, userId]
	);
}

/** Every upcoming meetup (for browsing, and for visitors who aren't logged in). */
export function allUpcomingMeetups(userId: number | null) {
	return select<MeetupRow>(
		`SELECT ${MEETUP_COLUMNS}
		   FROM MEETUP AS M
		   JOIN STUDY_SPOT AS S ON S.ID = M.Spot_ID
		  WHERE TIMESTAMP(M.Date, M.Time) > NOW()
		  ORDER BY M.Date, M.Time`,
		[userId]
	);
}

export async function getMeetup(id: number, userId: number | null) {
	const rows = await select<MeetupRow>(
		`SELECT ${MEETUP_COLUMNS}
		   FROM MEETUP AS M
		   JOIN STUDY_SPOT AS S ON S.ID = M.Spot_ID
		  WHERE M.ID = ?`,
		[userId, id]
	);
	return rows[0] ?? null;
}

export function attendees(meetupId: number) {
	return select<{ ID: number; First_name: string; Last_name: string; Is_tutor: number }>(
		`SELECT U.ID, U.First_name, U.Last_name,
		        EXISTS (SELECT *
		                  FROM INTERESTED_IN AS I
		                  JOIN SUBJECTS AS SB ON SB.Course_code = I.Course_code
		                 WHERE I.User_ID = U.ID AND SB.Meetup_ID = A.Meetup_ID AND I.Type = 'tutor') AS Is_tutor
		   FROM ATTENDING AS A
		   JOIN USER AS U ON U.ID = A.User_ID
		  WHERE A.Meetup_ID = ?
		  ORDER BY Is_tutor DESC, U.First_name, U.Last_name`,
		[meetupId]
	);
}

// ---------------------------------------------------------------------------
// Function 6: Create_meetup
// ---------------------------------------------------------------------------
export type MeetupInput = {
	/** An existing spot, or a new one to add with the meetup. */
	spot: { id: number } | SpotInput;
	date: string;
	time: string;
	note: string | null;
	courses: string[];
};

export async function createMeetup(m: MeetupInput): Promise<number> {
	// (1) The spot exists (or the new spot is valid), the time is in the future, and there is
	// at least one course.
	if (!/^\d{4}-\d{2}-\d{2}$/.test(m.date) || !/^\d{2}:\d{2}(:\d{2})?$/.test(m.time))
		throw new UserError('Enter a date and time.');
	if (m.note && m.note.length > 255) throw new UserError('Note is at most 255 characters.');
	if (!m.courses.length) throw new UserError('Add at least one course.');
	if ('id' in m.spot) {
		const spot = await select('SELECT S.ID FROM STUDY_SPOT AS S WHERE S.ID = ?', [m.spot.id]);
		if (!spot.length) throw new UserError('Choose a study spot.');
	} else validateSpot(m.spot);
	const [when] = await select<{ Is_future: number | null }>('SELECT TIMESTAMP(?, ?) > NOW() AS Is_future', [
		m.date,
		m.time
	]);
	if (when.Is_future === null) throw new UserError('That date or time is not valid.');
	if (!when.Is_future) throw new UserError('Meetups must be scheduled in the future.');
	// (2) Every course code exists.
	const unknown = await unknownCourses(m.courses);
	if (unknown.length) throw new UserError(`Unknown course: ${unknown.join(', ')}`);

	// (3) Begin a transaction, so a meetup is never saved without its courses, and a new
	// spot is never saved without its meetup.
	const newSpot = 'id' in m.spot ? null : m.spot;
	return transaction(async (conn) => {
		// (4) A new spot: reuse the building's spot with that room number if there is one,
		// otherwise insert it (Function 1).
		let spotId = 'id' in m.spot ? m.spot.id : 0;
		if (newSpot) {
			const same = newSpot.room
				? await select<{ ID: number }>(
						'SELECT S.ID FROM STUDY_SPOT AS S WHERE S.Building = ? AND S.Room_number = ? LIMIT 1',
						[newSpot.building, newSpot.room],
						conn
					)
				: [];
			spotId = same[0]?.ID ?? (await insertSpot(conn, newSpot));
		}
		// (5) Insert the meetup.
		const result = await run(
			'INSERT INTO MEETUP (Date, Time, Note, Spot_ID) VALUES (?, ?, ?, ?)',
			[m.date, m.time, m.note, spotId],
			conn
		);
		// (6) One SUBJECTS row per course.
		await run(
			'INSERT INTO SUBJECTS (Meetup_ID, Course_code) VALUES ?',
			[m.courses.map((c) => [result.insertId, c])],
			conn
		);
		// (7) Commit, then the page displays the meetup.
		return result.insertId;
	});
}

// ---------------------------------------------------------------------------
// Function 8: RSVP_to_meetup
// ---------------------------------------------------------------------------
async function requireFutureMeetup(meetupId: number) {
	// (1) The meetup exists and is in the future.
	const rows = await select<{ Is_future: number }>(
		'SELECT TIMESTAMP(M.Date, M.Time) > NOW() AS Is_future FROM MEETUP AS M WHERE M.ID = ?',
		[meetupId]
	);
	if (!rows.length) throw new UserError('That meetup does not exist.');
	if (!rows[0].Is_future) throw new UserError('That meetup has already started.');
}

export async function rsvp(userId: number, meetupId: number) {
	await requireFutureMeetup(meetupId);
	try {
		// (2) The primary key (User_ID, Meetup_ID) rejects a duplicate RSVP.
		await run('INSERT INTO ATTENDING (User_ID, Meetup_ID) VALUES (?, ?)', [userId, meetupId]);
	} catch (err) {
		if (sqlError(err) === 'ER_DUP_ENTRY') throw new UserError("You're already going to this meetup.");
		throw err;
	}
}

export async function cancelRsvp(userId: number, meetupId: number) {
	await requireFutureMeetup(meetupId);
	// (3) Remove the RSVP.
	await run('DELETE FROM ATTENDING WHERE User_ID = ? AND Meetup_ID = ?', [userId, meetupId]);
	// (4) The page reloads the attendee count.
}
