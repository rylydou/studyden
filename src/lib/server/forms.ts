import { fail, redirect, type RequestEvent } from '@sveltejs/kit';
import { UserError } from './db';

/** The logged-in user, or a redirect to the login page. */
export function requireUser(event: RequestEvent) {
	const user = event.locals.user;
	if (!user) redirect(303, `/login?next=${encodeURIComponent(event.url.pathname + event.url.search)}`);
	return user;
}

/** Turns a UserError into a 400 form failure with its message; rethrows anything else. */
export function userFailure<T extends Record<string, unknown> = {}>(err: unknown, values?: T) {
	if (err instanceof UserError) return fail(400, { ...(values as T), error: err.message });
	throw err;
}

export const text = (form: FormData, key: string) => String(form.get(key) ?? '').trim();
/** The course rows of an account form: parallel `course` and `type` fields. */
export function interests(form: FormData) {
	const types = form.getAll('type').map(String);
	return form.getAll('course').map((code, i) => ({ code: String(code), type: types[i] ?? '' }));
}

export const optionalText = (form: FormData, key: string) => text(form, key) || null;

export function optionalInt(form: FormData, key: string) {
	const value = text(form, key);
	return value === '' ? null : Number(value);
}

/** A route parameter that must be an integer ID. */
export function idParam(value: string) {
	const id = Number(value);
	return Number.isInteger(id) ? id : null;
}

/** Only follow same-site relative redirects. */
export const safeNext = (next: string | null) => (next && next.startsWith('/') && !next.startsWith('//') ? next : '/');
