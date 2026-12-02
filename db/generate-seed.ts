/**
 * Generates db/seed.sql: synthetic data for every table.
 *
 *   bun db/generate-seed.ts [path/to/classes.json]
 *
 * - COURSE comes from a snapshot of the public myZou class search (Spring 2027).
 * - Study spots sit in real campus buildings, at the building's position on
 *   campus map (src/lib/server/buildings.json).
 * - Everything else is random but deterministic (fixed PRNG seed).
 * - Dates are written relative to NOW()/CURDATE(), so meetups stay upcoming and
 *   reports stay "recent" no matter when the seed is loaded.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dir, '..');
const classesPath = process.argv[2] ?? join(process.env.HOME ?? '', 'Code/Mizzou Classes/27SP/classes.json');

// ---------- helpers ----------
let state = 3380;
function rand() {
	// mulberry32
	state |= 0;
	state = (state + 0x6d2b79f5) | 0;
	let t = Math.imul(state ^ (state >>> 15), 1 | state);
	t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
	return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const int = (lo: number, hi: number) => lo + Math.floor(rand() * (hi - lo + 1));
const pick = <T>(xs: T[]) => xs[Math.floor(rand() * xs.length)];
const chance = (p: number) => rand() < p;
function sample<T>(xs: T[], n: number): T[] {
	const copy = [...xs];
	const out: T[] = [];
	while (out.length < n && copy.length) out.push(copy.splice(Math.floor(rand() * copy.length), 1)[0]);
	return out;
}
const q = (v: string | number | boolean | null) =>
	v === null ? 'NULL' : typeof v === 'string' ? `'${v.replace(/\\/g, '\\\\').replace(/'/g, "''")}'` : String(v);

function insert(table: string, cols: string[], rows: string[][], chunk = 500) {
	const out: string[] = [];
	for (let i = 0; i < rows.length; i += chunk) {
		out.push(
			`INSERT INTO ${table} (${cols.join(', ')}) VALUES\n` +
				rows
					.slice(i, i + chunk)
					.map((r) => `  (${r.join(', ')})`)
					.join(',\n') +
				';'
		);
	}
	return out.join('\n');
}

// ---------- COURSE ----------
type Course = { course_code: string; title: string };
const classes = JSON.parse(readFileSync(classesPath, 'utf8'));
const CODE_RE = /^[A-Z_]+ [0-9]{4}[A-Z]{0,2}$/; // same rule as COURSE_CODE_CK
const courses: Course[] = classes.departments
	.flatMap((d: { courses: Course[] }) => d.courses)
	.filter((c: Course) => CODE_RE.test(c.course_code) && c.title.length <= 100);
const courseCodes = new Set(courses.map((c) => c.course_code));

const POPULAR = [
	'CMP_SC 1050', 'CMP_SC 2050', 'CMP_SC 2270', 'CMP_SC 3050', 'CMP_SC 3280', 'CMP_SC 3330',
	'CMP_SC 3380', 'CMP_SC 4320', 'MATH 1500', 'MATH 1700', 'MATH 2300', 'MATH 4140',
	'PHYSCS 2750', 'PHYSCS 2760', 'STAT 2500', 'ECONOM 1014', 'ENGLSH 1000', 'BIO_SC 1500',
	'PSYCH 1000', 'ACCTCY 2036'
].filter((c) => courseCodes.has(c));

// ---------- STUDY_SPOT ----------
type Building = { name: string; x: number; y: number };
const buildings: Building[] = JSON.parse(readFileSync(join(root, 'src/lib/server/buildings.json'), 'utf8'));
const byName = new Map(buildings.map((b) => [b.name, b]));

// [building, room, dx, dy, noise tendency 1-3, busy probability, amenities]
const SPOTS: [string, string | null, number, number, number, number, string[]][] = [
	['Ellis Library', null, 0, 0, 1.2, 0.7, ['Charging', 'Natural Light']],
	['Ellis Library', '114A', -25, 18, 1.0, 0.5, ['Charging', 'Whiteboard']],
	['Ellis Library 1987 Addition', '402', 10, -5, 1.1, 0.4, ['Charging', 'Whiteboard', 'TV']],
	['MU Student Center', null, 0, 0, 2.8, 0.85, ['Charging', 'TV', 'Natural Light']],
	['MU Student Center', '2206', 30, -20, 1.8, 0.5, ['Charging', 'Whiteboard', 'TV']],
	['Lafferre Hall', 'E1419', 0, 0, 2.0, 0.6, ['Charging', 'Whiteboard', 'Lab Equipment']],
	['Naka Hall', 'W0015', 0, 0, 1.7, 0.5, ['Charging', 'Whiteboard', 'TV']],
	['Naka Hall', null, 15, 20, 2.2, 0.4, ['Charging']],
	['Strickland Hall', '114', 0, 0, 1.5, 0.3, ['Whiteboard', 'Natural Light']],
	['Middlebush Hall', null, 0, 0, 2.0, 0.4, ['Natural Light']],
	['Tate Hall', '22', 0, 0, 1.4, 0.3, ['Whiteboard']],
	['Physics Building', '120', 0, 0, 1.5, 0.35, ['Whiteboard', 'Lab Equipment']],
	['Mathematical Sciences Building', '110', 0, 0, 1.3, 0.45, ['Whiteboard', 'Charging']],
	['Cornell Hall', null, 0, 0, 2.3, 0.65, ['Charging', 'TV', 'Natural Light']],
	['Cornell Hall', '216', 20, 15, 1.4, 0.4, ['Whiteboard', 'TV', 'Charging']],
	['Arts & Science Building', null, 0, 0, 1.9, 0.3, ['Natural Light', 'Charging']],
	['Memorial Union Tower', null, 0, 0, 2.4, 0.55, ['Natural Light']],
	['Bond Life Sciences Center', null, 0, 0, 1.3, 0.2, ['Natural Light', 'Charging']],
	['Lottes Health Sciences Library', '201', 0, 0, 1.0, 0.45, ['Charging', 'Whiteboard']],
	['Student Recreation Center', null, 0, 0, 2.9, 0.8, ['TV']],
	['Hulston Hall', '7', 0, 0, 1.2, 0.3, ['Whiteboard', 'Charging']],
	['Townsend Hall', '101', 0, 0, 1.6, 0.25, ['Whiteboard', 'TV']],
	['Gannett', null, 0, 0, 1.8, 0.3, ['Natural Light']],
	['Schweitzer Hall', '3', 0, 0, 1.4, 0.2, ['Lab Equipment', 'Whiteboard']]
];

const spots = SPOTS.map(([name, room, dx, dy, noise, busy, amenities], i) => {
	const b = byName.get(name);
	if (!b) throw new Error(`Building not on the map: ${name}`);
	return { id: i + 1, building: name, room, x: b.x + dx, y: b.y + dy, noise, busy, amenities };
});

// ---------- USER ----------
const NAMES = [
	['Ava', 'Martinez'], ['Ethan', 'Nguyen'], ['Sophia', 'Patel'], ['Liam', 'Johnson'],
	['Maya', 'Kim'], ['Noah', 'Williams'], ['Olivia', 'Brown'], ['Lucas', 'Garcia'],
	['Emma', 'Davis'], ['Mason', 'Lee'], ['Isabella', 'Wilson'], ['James', 'Anderson'],
	['Mia', 'Thomas'], ['Benjamin', 'Moore'], ['Harper', 'Jackson'], ['Elijah', 'White'],
	['Amelia', 'Harris'], ['Henry', 'Clark']
];
const users = NAMES.map(([first, last], i) => ({
	id: i + 1,
	discord: String(400000000000000000n + BigInt(int(1, 9) * 1e15 + int(0, 999999) * 1e6 + i)),
	first,
	last
}));
// Two guest accounts (no Discord login): negative IDs, Discord_id NULL.
const guests = [
	{ id: -1, first: 'Guest', last: 'Visitor' },
	{ id: -2, first: 'Taylor', last: 'Guest' }
];

// ---------- INTERESTED_IN ----------
const interests: { user: number; course: string; type: 'student' | 'tutor' }[] = [];
for (const u of users) {
	for (const c of sample(POPULAR, int(2, 5))) {
		interests.push({ user: u.id, course: c, type: chance(0.2) ? 'tutor' : 'student' });
	}
}
for (const g of guests) for (const c of sample(POPULAR, 2)) interests.push({ user: g.id, course: c, type: 'student' });

// ---------- MEETUP / SUBJECTS / ATTENDING ----------
const NOTES = [
	'Exam 2 review, bring practice problems',
	'Homework help, first come first served',
	'Group project work session',
	'Going over last week\'s lecture notes',
	'Quiet study, just here to focus together',
	'Practice midterm walkthrough',
	null,
	null
];
const meetups: { id: number; dayOffset: number; time: string; note: string | null; spot: number }[] = [];
const subjects: { meetup: number; course: string }[] = [];
const attending = new Set<string>();
for (let i = 1; i <= 26; i++) {
	// 20 upcoming (tomorrow .. 14 days out), 6 in the past.
	const dayOffset = i <= 20 ? int(1, 14) : -int(1, 20);
	const time = `${String(int(9, 20)).padStart(2, '0')}:${pick(['00', '30'])}:00`;
	meetups.push({ id: i, dayOffset, time, note: pick(NOTES), spot: pick(spots).id });
	const cs = sample(POPULAR, chance(0.3) ? 2 : 1);
	for (const c of cs) subjects.push({ meetup: i, course: c });
	// Attendees: mostly people interested in one of the courses.
	const fans = [...new Set(interests.filter((x) => cs.includes(x.course)).map((x) => x.user))];
	for (const u of sample(fans, int(1, Math.min(6, fans.length)))) attending.add(`${u},${i}`);
	if (chance(0.3)) attending.add(`${pick(users).id},${i}`);
}

// ---------- CROWD_REPORT ----------
const reports = new Map<string, string[]>();
const reporters = [...users.map((u) => u.id), -1, -2];
while (reports.size < 220) {
	const s = pick(spots);
	const u = pick(reporters);
	// Mostly the last 30 days; ~15% are older so the 30-day window visibly matters.
	const minutesAgo = chance(0.85) ? int(5, 30 * 24 * 60 - 60) : int(31 * 24 * 60, 45 * 24 * 60);
	const key = `${s.id},${u},${minutesAgo}`;
	if (reports.has(key)) continue;
	const noise = Math.max(1, Math.min(3, Math.round(s.noise + (rand() - 0.5) * 1.4)));
	let seats: number | null = chance(0.6) ? int(0, 40) : null;
	let noiseLevel: number | null = chance(0.75) ? noise : null;
	let busy: boolean | null = chance(0.75) ? chance(s.busy) : null;
	const photo = chance(0.12) ? `https://picsum.photos/seed/spot${s.id}-${int(1, 4)}/640/400` : null;
	if (seats === null && noiseLevel === null && busy === null && photo === null) noiseLevel = noise;
	reports.set(key, [
		q(s.id), q(u), `NOW() - INTERVAL ${minutesAgo} MINUTE`,
		q(seats), q(noiseLevel), busy === null ? 'NULL' : busy ? 'TRUE' : 'FALSE', q(photo)
	]);
}

// ---------- write ----------
const sql = [
	'-- Synthetic data for the study_spots database. Generated by db/generate-seed.ts; do not edit by hand.',
	'-- Run after db/schema.sql (bun run db:reset does both).',
	'USE study_spots;',
	"SET time_zone = 'America/Chicago';",
	'SET autocommit = 0;',
	'',
	`-- COURSE: ${courses.length} courses from the Spring 2027 myZou class search`,
	insert('COURSE', ['Code', 'Name'], courses.map((c) => [q(c.course_code), q(c.title)])),
	'',
	insert(
		'USER',
		['ID', 'Discord_id', 'First_name', 'Last_name'],
		[
			...users.map((u) => [q(u.id), q(u.discord), q(u.first), q(u.last)]),
			...guests.map((g) => [q(g.id), 'NULL', q(g.first), q(g.last)])
		]
	),
	'',
	insert(
		'STUDY_SPOT',
		['ID', 'X', 'Y', 'Building', 'Room_number'],
		spots.map((s) => [q(s.id), q(s.x), q(s.y), q(s.building), q(s.room)])
	),
	'',
	insert(
		'STUDY_SPOT_AMENITY',
		['Spot_ID', 'Amenity'],
		spots.flatMap((s) => s.amenities.map((a) => [q(s.id), q(a)]))
	),
	'',
	insert(
		'INTERESTED_IN',
		['User_ID', 'Course_code', 'Type'],
		interests.map((x) => [q(x.user), q(x.course), q(x.type)])
	),
	'',
	insert(
		'MEETUP',
		['ID', 'Date', 'Time', 'Note', 'Spot_ID'],
		meetups.map((m) => [
			q(m.id),
			m.dayOffset >= 0 ? `CURDATE() + INTERVAL ${m.dayOffset} DAY` : `CURDATE() - INTERVAL ${-m.dayOffset} DAY`,
			q(m.time),
			q(m.note),
			q(m.spot)
		])
	),
	'',
	insert('SUBJECTS', ['Meetup_ID', 'Course_code'], subjects.map((s) => [q(s.meetup), q(s.course)])),
	'',
	insert('ATTENDING', ['User_ID', 'Meetup_ID'], [...attending].map((k) => k.split(','))),
	'',
	insert(
		'CROWD_REPORT',
		['Spot_ID', 'User_ID', 'Timestamp', 'Num_of_seats', 'Noise_level', 'Is_busy', 'Photo_url'],
		[...reports.values()]
	),
	'',
	'COMMIT;',
	''
].join('\n');

writeFileSync(join(root, 'db/seed.sql'), sql);
console.log(
	`db/seed.sql: ${courses.length} courses, ${users.length + guests.length} users, ${spots.length} spots, ` +
		`${meetups.length} meetups, ${attending.size} RSVPs, ${reports.size} crowd reports`
);
