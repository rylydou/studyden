// Function 1: Add_or_edit_study_spot (add)
import { redirect } from '@sveltejs/kit';
import { BUILDINGS } from '#lib/server/buildings.ts';
import { requireUser, userFailure } from '#lib/server/forms.ts';
import { saveSpot } from '#lib/server/queries/spots.ts';
import { readSpotForm } from '#lib/server/spot-form.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = (event) => {
	requireUser(event);
	// The map's building menu links here with the clicked point and building.
	const p = event.url.searchParams;
	const coord = (key: string) => (p.get(key) && Number.isFinite(Number(p.get(key))) ? Math.round(Number(p.get(key))) : null);
	const building = p.get('building') ?? '';
	return {
		buildings: BUILDINGS,
		initial: {
			x: coord('x'),
			y: coord('y'),
			building: BUILDINGS.some((b) => b.name === building) ? building : '',
			room: null,
			amenities: []
		}
	};
};

export const actions: Actions = {
	default: async (event) => {
		requireUser(event);
		let id: number;
		try {
			id = await saveSpot(null, readSpotForm(await event.request.formData()));
		} catch (err) {
			return userFailure(err);
		}
		redirect(303, `/spots/${id}`);
	}
};
