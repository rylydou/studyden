// Every page sits over the campus map, so the layout loads the spots the map draws:
// Function 3 (Search_study_spots) with no filters, i.e. every spot with its 30-day summary.
// The account dialog can open on any page, so the user's courses come along too.
import { discordEnabled } from '#lib/server/discord.ts';
import { searchSpots } from '#lib/server/queries/spots.ts';
import { getInterests } from '#lib/server/queries/users.ts';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = async ({ locals }) => {
	const [mapSpots, interests] = await Promise.all([
		searchSpots({ building: null, amenities: [], maxNoise: null, maxBusy: null }),
		locals.user ? getInterests(locals.user.ID) : []
	]);
	return { user: locals.user, discord: discordEnabled(), mapSpots, interests };
};
