import { error, redirect } from '@sveltejs/kit';
import { randomBytes } from 'node:crypto';
import { authorizeUrl, discordEnabled } from '#lib/server/discord.ts';
import { safeNext } from '#lib/server/forms.ts';
import { setOAuthState } from '#lib/server/session.ts';
import type { RequestHandler } from './$types';

// Function 4, start: send the user to Discord's consent page.
export const GET: RequestHandler = ({ url, cookies }) => {
	if (!discordEnabled()) error(404, 'Discord login is not configured');
	const state = `${randomBytes(16).toString('hex')}|${safeNext(url.searchParams.get('next'))}`;
	setOAuthState(cookies, state);
	redirect(302, authorizeUrl(url.origin, state), { external: true });
};
