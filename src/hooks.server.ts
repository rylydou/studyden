import type { Handle } from '@sveltejs/kit/hooks';
import { getSession, clearSession } from '#lib/server/session.ts';
import { getUser } from '#lib/server/queries/users.ts';
import { databaseCreatedAt } from '#lib/server/db.ts';

export const handle: Handle = async ({ event, resolve }) => {
	const session = getSession(event.cookies);
	event.locals.user = null;
	if (session) {
		const [user, createdAt] = await Promise.all([getUser(session.userId), databaseCreatedAt()]);
		// A user that was deleted, or a login from before the last database reset.
		if (user && session.issuedAt >= createdAt) event.locals.user = user;
		else clearSession(event.cookies);
	}
	return resolve(event);
};
