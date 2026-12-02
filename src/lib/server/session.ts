import { createHmac, timingSafeEqual } from 'node:crypto';
import type { Cookies } from '@sveltejs/kit';
import { SESSION_SECRET } from '$app/env/private';
import { dev } from '$app/env';

// Sessions are signed cookies, so they need no table outside the ER model.

const sign = (value: string) => createHmac('sha256', SESSION_SECRET).update(value).digest('base64url');

function seal(payload: unknown) {
	const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
	return `${body}.${sign(body)}`;
}

function unseal<T>(cookie: string | undefined): T | null {
	if (!cookie) return null;
	const [body, sig] = cookie.split('.');
	if (!body || !sig) return null;
	const expected = Buffer.from(sign(body));
	const given = Buffer.from(sig);
	if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
	try {
		return JSON.parse(Buffer.from(body, 'base64url').toString());
	} catch {
		return null;
	}
}

const options = (maxAge: number) =>
	({ path: '/', httpOnly: true, sameSite: 'lax', secure: !dev, maxAge }) as const;

export type Session = { userId: number; issuedAt: number };

export function setSession(cookies: Cookies, userId: number) {
	const session: Session = { userId, issuedAt: Math.floor(Date.now() / 1000) };
	cookies.set('session', seal(session), options(60 * 60 * 24 * 30));
}

export function getSession(cookies: Cookies): Session | null {
	const session = unseal<Partial<Session>>(cookies.get('session'));
	if (typeof session?.userId !== 'number') return null;
	return { userId: session.userId, issuedAt: session.issuedAt ?? 0 };
}

export function clearSession(cookies: Cookies) {
	cookies.delete('session', { path: '/' });
}

/** A Discord login that still needs a first and last name (Function 4, step 3). */
export type PendingDiscord = { discordId: string; suggestedFirst: string; suggestedLast: string };

export function setPendingDiscord(cookies: Cookies, pending: PendingDiscord) {
	cookies.set('discord_pending', seal(pending), options(60 * 15));
}

export function getPendingDiscord(cookies: Cookies) {
	return unseal<PendingDiscord>(cookies.get('discord_pending'));
}

export function clearPendingDiscord(cookies: Cookies) {
	cookies.delete('discord_pending', { path: '/' });
}

export function setOAuthState(cookies: Cookies, state: string) {
	cookies.set('oauth_state', seal(state), options(60 * 10));
}

export function takeOAuthState(cookies: Cookies) {
	const state = unseal<string>(cookies.get('oauth_state'));
	cookies.delete('oauth_state', { path: '/' });
	return state;
}
