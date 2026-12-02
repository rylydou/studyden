import { defineEnvVars } from '@sveltejs/kit/env';
import { randomBytes } from 'node:crypto';

const optional = (value: string | undefined) => value || undefined;

export const variables = defineEnvVars({
	DATABASE_URL: {
		description: 'MySQL connection string',
		schema: (value) => value || 'mysql://root@localhost:3306/study_spots'
	},
	SESSION_SECRET: {
		description: 'Key used to sign session cookies (any long random string)',
		// Without one, sessions only last until the server restarts.
		schema: (value) => value || randomBytes(32).toString('hex')
	},
	DISCORD_CLIENT_ID: {
		description: 'Discord application ID (OAuth2 client ID). Discord login is hidden if unset.',
		schema: optional
	},
	DISCORD_CLIENT_SECRET: {
		description: 'Discord OAuth2 client secret',
		schema: optional
	}
});
