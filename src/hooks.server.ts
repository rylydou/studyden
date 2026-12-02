import type { Handle } from '@sveltejs/kit/hooks';
import { getSessionUserId, clearSession } from '#lib/server/session.ts';
import { getUser } from '#lib/server/queries/users.ts';

export const handle: Handle = async ({ event, resolve }) => {
	const userId = getSessionUserId(event.cookies);
	event.locals.user = userId === null ? null : await getUser(userId);
	if (userId !== null && !event.locals.user) clearSession(event.cookies); // account was deleted
	return resolve(event);
};
