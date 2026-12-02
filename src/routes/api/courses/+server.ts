// Course search for the course pickers: GET /api/courses?q=cmpsc 33
import { json } from '@sveltejs/kit';
import { searchCourses } from '#lib/server/queries/users.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ url }) => {
	const q = (url.searchParams.get('q') ?? '').slice(0, 60);
	return json(await searchCourses(q), { headers: { 'cache-control': 'public, max-age=300' } });
};
