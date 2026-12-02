// Login page: Discord (Function 4) or guest (Phase 3 addition).
import { redirect } from '@sveltejs/kit';
import { discordEnabled } from '#lib/server/discord.ts';
import { interests, safeNext, text, userFailure } from '#lib/server/forms.ts';
import { createGuestUser } from '#lib/server/queries/users.ts';
import { setSession } from '#lib/server/session.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals, url }) => {
	if (locals.user) redirect(303, safeNext(url.searchParams.get('next')));
	return {
		discord: discordEnabled(),
		next: safeNext(url.searchParams.get('next')),
		discordError: url.searchParams.get('error') === 'discord'
	};
};

export const actions: Actions = {
	guest: async ({ request, cookies, url }) => {
		const form = await request.formData();
		let id: number;
		try {
			id = await createGuestUser(text(form, 'first_name') || 'Guest', text(form, 'last_name') || 'User', interests(form));
		} catch (err) {
			return userFailure(err);
		}
		setSession(cookies, id);
		redirect(303, safeNext(url.searchParams.get('next')));
	}
};
