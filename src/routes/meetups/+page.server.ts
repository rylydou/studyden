// Function 7: List_meetups_for_my_courses (and Function 8 actions)
import { allUpcomingMeetups, meetupsForMyCourses } from '#lib/server/queries/meetups.ts';
import { rsvpActions } from '#lib/server/rsvp-actions.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals, url }) => {
	const user = locals.user;
	const view = user && url.searchParams.get('view') !== 'all' ? 'mine' : 'all';
	const meetups = view === 'mine' ? await meetupsForMyCourses(user!.ID) : await allUpcomingMeetups(user?.ID ?? null);
	return { view, meetups };
};

export const actions: Actions = rsvpActions;
