// Function 1: Add_or_edit_study_spot (edit)
import { error, redirect } from '@sveltejs/kit';
import { BUILDINGS } from '#lib/server/buildings.ts';
import { idParam, requireUser, userFailure } from '#lib/server/forms.ts';
import { getSpot, saveSpot } from '#lib/server/queries/spots.ts';
import { readSpotForm } from '#lib/server/spot-form.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
	requireUser(event);
	const id = idParam(event.params.id);
	const spot = id === null ? null : await getSpot(id);
	if (!spot) error(404, 'Study spot not found');
	return { spot, buildings: BUILDINGS };
};

export const actions: Actions = {
	default: async (event) => {
		requireUser(event);
		const id = idParam(event.params.id);
		if (id === null) error(404, 'Study spot not found');
		try {
			await saveSpot(id, readSpotForm(await event.request.formData()));
		} catch (err) {
			return userFailure(err);
		}
		redirect(303, `/spots/${id}`);
	}
};
