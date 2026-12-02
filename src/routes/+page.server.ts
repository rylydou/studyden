// Function 3: Search_study_spots. Selecting a building on the map is the building filter.
import { AMENITIES, type Amenity } from '#lib/constants.ts';
import { BUILDINGS } from '#lib/server/buildings.ts';
import { searchSpots } from '#lib/server/queries/spots.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ url }) => {
	const p = url.searchParams;
	const num = (key: string) => (p.get(key) ? Number(p.get(key)) : null);
	const filters = {
		building: p.get('building') || null,
		amenities: p.getAll('amenity').filter((a): a is Amenity => (AMENITIES as readonly string[]).includes(a)),
		maxNoise: num('noise'),
		maxBusy: num('busy')
	};
	const spots = await searchSpots(filters);

	// With other filters on, the map fades the spots that don't match, in every building.
	const filtering = filters.amenities.length > 0 || filters.maxNoise !== null || filters.maxBusy !== null;
	let matchIds: number[] | null = null;
	if (filtering) {
		const all = filters.building ? await searchSpots({ ...filters, building: null }) : spots;
		matchIds = all.map((s) => s.ID);
	}
	return { spots, filters, matchIds, buildingNames: BUILDINGS.map((b) => b.name).sort() };
};
