// Formatting for the strings MySQL returns (dateStrings: true). Values are campus time,
// so they are split into parts instead of being parsed into a time-zone-aware Date.

export function formatDate(date: string) {
	const [y, m, d] = date.split('-').map(Number);
	return new Date(y, m - 1, d).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
}

export function formatTime(time: string) {
	const [h, min] = time.split(':').map(Number);
	const suffix = h >= 12 ? 'PM' : 'AM';
	return `${((h + 11) % 12) + 1}:${String(min).padStart(2, '0')} ${suffix}`;
}

export function formatAgo(minutes: number | null) {
	if (minutes === null || minutes === undefined) return 'never';
	if (minutes < 1) return 'just now';
	if (minutes < 60) return `${minutes} min ago`;
	const hours = Math.floor(minutes / 60);
	if (hours < 24) return `${hours} h ago`;
	const days = Math.floor(hours / 24);
	return `${days} day${days === 1 ? '' : 's'} ago`;
}

/** "5m", "3h", "2d": for tight spaces. */
export function formatAgoShort(minutes: number | null) {
	if (minutes === null || minutes === undefined) return 'never';
	if (minutes < 60) return `${Math.max(1, minutes)}m`;
	if (minutes < 60 * 24) return `${Math.floor(minutes / 60)}h`;
	return `${Math.floor(minutes / 1440)}d`;
}

export const spotName = (s: { Building: string; Room_number: string | null }) =>
	s.Room_number ? `${s.Building} ${s.Room_number}` : s.Building;
