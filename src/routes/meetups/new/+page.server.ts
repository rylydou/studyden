// Function 6: Create_meetup (with Function 1 when the meetup is at a new spot)
import { redirect } from '@sveltejs/kit';
import { BUILDINGS } from '#lib/server/buildings.ts';
import { idParam, optionalText, requireUser, text, userFailure } from '#lib/server/forms.ts';
import { createMeetup } from '#lib/server/queries/meetups.ts';
import { listSpots } from '#lib/server/queries/spots.ts';
import { getInterests } from '#lib/server/queries/users.ts';
import { readSpotForm } from '#lib/server/spot-form.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async (event) => {
	const user = requireUser(event);
	const [spots, interests] = await Promise.all([listSpots(), getInterests(user.ID)]);
	// Preselect ?spot=, or the first spot in ?building= (from the map's building menu). A building
	// with no spots gets a new-spot pin, at ?x=&y= (the clicked point) or the building's center.
	const p = event.url.searchParams;
	const building = BUILDINGS.find((b) => b.name === p.get('building'));
	const spotId = idParam(p.get('spot') || 'none') ?? spots.find((s) => s.Building === building?.name)?.ID ?? null;
	const coord = (key: string) => (p.get(key) && Number.isFinite(Number(p.get(key))) ? Math.round(Number(p.get(key))) : null);
	const [x, y] = [coord('x'), coord('y')];
	const pin =
		spotId === null && building
			? { x: x ?? building.x, y: y ?? building.y, building: building.name }
			: null;
	return {
		spots,
		buildings: BUILDINGS,
		myCourses: interests.map((i) => ({ Code: i.Course_code, Name: i.Name })),
		spotId,
		pin
	};
};

export const actions: Actions = {
	default: async (event) => {
		requireUser(event);
		const form = await event.request.formData();
		// An empty spot_id means a new spot, placed on the map (building, room, x, y).
		const spotId = idParam(text(form, 'spot_id') || 'none');
		const newSpot = { ...readSpotForm(form), amenities: [] };
		const input = {
			spot: spotId !== null ? { id: spotId } : newSpot,
			date: text(form, 'date'),
			time: text(form, 'time'),
			note: optionalText(form, 'note'),
			courses: [...new Set(form.getAll('course').map(String))]
		};
		let id: number;
		try {
			id = await createMeetup(input);
		} catch (err) {
			return userFailure(err, { values: { ...input, spotId, newSpot } });
		}
		redirect(303, `/meetups/${id}`);
	}
};
