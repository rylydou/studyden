// Spot detail, and Function 2: Submit_crowd_report
import { error, fail } from '@sveltejs/kit';
import { idParam, optionalInt, optionalText, requireUser, text, userFailure } from '#lib/server/forms.ts';
import { getSpot, meetupsAtSpot, recentReports, submitReport } from '#lib/server/queries/spots.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params }) => {
	const id = idParam(params.id);
	const spot = id === null ? null : await getSpot(id);
	if (!spot) error(404, 'Study spot not found');
	const [reports, meetups] = await Promise.all([recentReports(spot.ID), meetupsAtSpot(spot.ID)]);
	return { spot, reports, meetups };
};

export const actions: Actions = {
	report: async (event) => {
		const user = requireUser(event);
		const spotId = idParam(event.params.id);
		if (spotId === null) error(404, 'Study spot not found');
		const form = await event.request.formData();
		const busy = text(form, 'busy');
		const input = {
			seats: optionalInt(form, 'seats'),
			noise: optionalInt(form, 'noise'),
			busy: busy === '' ? null : busy === 'yes',
			photoUrl: optionalText(form, 'photo_url')
		};
		if (Number.isNaN(input.seats)) return fail(400, { error: 'Open seats must be a number.' });
		try {
			await submitReport(user.ID, spotId, input);
		} catch (err) {
			return userFailure(err);
		}
		return { reported: true };
	}
};
