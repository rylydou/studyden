// Function 4, step 3: the first Discord sign-in asks for a name (and, optionally, courses),
// in the login dialog over the map.
import { redirect } from '@sveltejs/kit';
import { discordEnabled } from '#lib/server/discord.ts';
import { interests, safeNext, text, userFailure } from '#lib/server/forms.ts';
import { createDiscordUser } from '#lib/server/queries/users.ts';
import { clearPendingDiscord, getPendingDiscord, setSession } from '#lib/server/session.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ cookies, locals, url }) => {
	const next = safeNext(url.searchParams.get('next'));
	if (locals.user) redirect(303, next);
	const pending = getPendingDiscord(cookies);
	if (!pending) redirect(303, `/login?next=${encodeURIComponent(next)}`);
	return {
		next,
		discord: discordEnabled(),
		signup: { first: pending.suggestedFirst, last: pending.suggestedLast }
	};
};

export const actions: Actions = {
	default: async ({ cookies, request, url }) => {
		const pending = getPendingDiscord(cookies);
		if (!pending) redirect(303, '/login');
		const form = await request.formData();
		let id: number;
		try {
			id = await createDiscordUser(
				pending.discordId,
				text(form, 'first_name'),
				text(form, 'last_name'),
				interests(form)
			);
		} catch (err) {
			return userFailure(err);
		}
		clearPendingDiscord(cookies);
		setSession(cookies, id);
		redirect(303, safeNext(url.searchParams.get('next')));
	}
};
