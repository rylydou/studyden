// Meetup detail (with Function 8 actions)
import { error } from '@sveltejs/kit';
import { idParam } from '#lib/server/forms.ts';
import { attendees, getMeetup } from '#lib/server/queries/meetups.ts';
import { rsvpActions } from '#lib/server/rsvp-actions.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params, locals }) => {
	const id = idParam(params.id);
	const meetup = id === null ? null : await getMeetup(id, locals.user?.ID ?? null);
	if (!meetup) error(404, 'Meetup not found');
	return { meetup, attendees: await attendees(meetup.ID) };
};

export const actions: Actions = rsvpActions;
