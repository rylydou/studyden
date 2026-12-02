// Discord OAuth2 (authorization code flow), used by Function 4.
import { DISCORD_CLIENT_ID, DISCORD_CLIENT_SECRET } from '$app/env/private';

export const discordEnabled = () => !!(DISCORD_CLIENT_ID && DISCORD_CLIENT_SECRET);

const redirectUri = (origin: string) => `${origin}/auth/discord/callback`;

export function authorizeUrl(origin: string, state: string) {
	const params = new URLSearchParams({
		client_id: DISCORD_CLIENT_ID!,
		redirect_uri: redirectUri(origin),
		response_type: 'code',
		scope: 'identify',
		state
	});
	return `https://discord.com/oauth2/authorize?${params}`;
}

export type DiscordProfile = { id: string; username: string; global_name: string | null };

/** Exchanges the code for a token and returns the Discord account. */
export async function fetchProfile(origin: string, code: string): Promise<DiscordProfile> {
	const tokenRes = await fetch('https://discord.com/api/v10/oauth2/token', {
		method: 'POST',
		headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
		body: new URLSearchParams({
			client_id: DISCORD_CLIENT_ID!,
			client_secret: DISCORD_CLIENT_SECRET!,
			grant_type: 'authorization_code',
			code,
			redirect_uri: redirectUri(origin)
		})
	});
	if (!tokenRes.ok) throw new Error(`Discord token exchange failed (${tokenRes.status}): ${await tokenRes.text()}`);
	const { access_token } = (await tokenRes.json()) as { access_token: string };

	const userRes = await fetch('https://discord.com/api/v10/users/@me', {
		headers: { Authorization: `Bearer ${access_token}` }
	});
	if (!userRes.ok) throw new Error(`Discord profile request failed (${userRes.status})`);
	return (await userRes.json()) as DiscordProfile;
}
