// Shared state between the full-screen campus map (in the root layout) and the page
// shown in the floating panel. Pages set these from effects, so only the browser uses them.

export type Picked = { x: number; y: number; building: string | null };

export const mapState = $state({
	/** Selected building name: drawn outlined, its study spots shown as dots. */
	selected: null as string | null,
	/** A spot to point out (the spot being viewed, or the one hovered in a list). */
	focusSpot: null as number | null,
	hoverSpot: null as number | null,
	/** When search filters are on: the spots that match. Others are drawn faded. */
	matchIds: null as number[] | null,
	/** Placing a spot: clicking the map sets `picked` instead of opening the menu. */
	picking: false,
	picked: null as Picked | null,
	/** Choosing a spot (meetup form): clicking a dot calls this instead of opening the spot
	 * (or, while picking, instead of dropping the pin). */
	onSpotPick: null as ((id: number) => void) | null
});

/** Camera commands, registered by the map once it has loaded. */
export const mapCamera = {
	overview: () => {},
	fitBuilding: (_name: string) => {},
	focus: (_x: number, _y: number) => {}
};
