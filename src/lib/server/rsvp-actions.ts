// Function 8: RSVP_to_meetup, shared by the meetup list and detail pages.
import { error, type RequestEvent } from '@sveltejs/kit';
import { idParam, requireUser, text, userFailure } from './forms';
import { cancelRsvp, rsvp } from './queries/meetups';

async function handle(event: RequestEvent, action: 'rsvp' | 'cancel') {
	const user = requireUser(event);
	const meetupId = idParam(text(await event.request.formData(), 'meetup_id'));
	if (meetupId === null) error(400, 'Missing meetup');
	try {
		if (action === 'rsvp') await rsvp(user.ID, meetupId);
		else await cancelRsvp(user.ID, meetupId);
	} catch (err) {
		return userFailure(err, { meetupId });
	}
	return { meetupId, done: action };
}

export const rsvpActions = {
	rsvp: (event: RequestEvent) => handle(event, 'rsvp'),
	cancel: (event: RequestEvent) => handle(event, 'cancel')
};
