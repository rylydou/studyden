// See https://svelte.dev/docs/kit/types#app.d.ts
import type { User } from '#lib/server/queries/users.ts';

declare global {
	namespace App {
		interface Locals {
			user: User | null;
		}
		interface PageState {
			/** The login dialog is open over the current page (shallow routing). */
			accountDialog?: boolean;
		}
	}
}

export {};
