import { redirect } from '@sveltejs/kit';
import { fetchProfile } from '#lib/server/discord.ts';
import { safeNext } from '#lib/server/forms.ts';
import { findUserByDiscordId } from '#lib/server/queries/users.ts';
import { setPendingDiscord, setSession, takeOAuthState } from '#lib/server/session.ts';
import type { RequestHandler } from './$types';

// Function 4: Sign_in_with_Discord
export const GET: RequestHandler = async ({ url, cookies }) => {
	const code = url.searchParams.get('code');
	const state = url.searchParams.get('state');
	const expected = takeOAuthState(cookies);
	if (!code || !state || state !== expected) redirect(303, '/login?error=discord');

	let profile;
	try {
		profile = await fetchProfile(url.origin, code);
	} catch (err) {
		console.error(err);
		redirect(303, '/login?error=discord');
	}
	const next = safeNext(state.split('|')[1] ?? '/');

	// (1)-(2) Known Discord account: log in.
	const user = await findUserByDiscordId(profile.id);
	if (user) {
		setSession(cookies, user.ID);
		redirect(303, next);
	}

	// (3) First sign-in: ask for a first and last name, then create the account.
	const [first = '', ...rest] = (profile.global_name ?? '').trim().split(/\s+/);
	setPendingDiscord(cookies, { discordId: profile.id, suggestedFirst: first, suggestedLast: rest.join(' ') });
	redirect(303, `/signup?next=${encodeURIComponent(next)}`);
};
