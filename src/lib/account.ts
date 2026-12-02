import { pushState } from '$app/navigation';

/**
 * Click handler for links to /login or /account: opens the account dialog (log in, create
 * an account, or edit yours) over the current page with shallow routing, so Back closes
 * it. Without JavaScript, or with a modifier key, the link goes to that page instead.
 */
export function openAccount(e: MouseEvent) {
	if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
	e.preventDefault();
	pushState('', { accountDialog: true });
}
