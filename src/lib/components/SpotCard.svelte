<script lang="ts">
	import SpotStats from './SpotStats.svelte';
	import { busyTone } from '#lib/constants.ts';
	import { spotName } from '#lib/format.ts';
	import { mapState } from '#lib/map-state.svelte.ts';
	import type { SpotRow } from '#lib/server/queries/spots.ts';

	type Props = { spot: SpotRow; /** Inside a building's panel: show only the room. */ inBuilding?: boolean };
	let { spot, inBuilding = false }: Props = $props();

	const dot: Record<string, string> = { success: 'bg-success', warning: 'bg-warning', error: 'bg-error', neutral: 'bg-base-content/30' };
	const title = $derived(inBuilding ? (spot.Room_number ? `Room ${spot.Room_number}` : 'Open area') : spotName(spot));
</script>

<a
	href="/spots/{spot.ID}"
	class="flex flex-col gap-1.5 rounded-box border border-base-300 p-3 transition hover:border-primary hover:bg-primary/5"
	onmouseenter={() => (mapState.hoverSpot = spot.ID)}
	onmouseleave={() => (mapState.hoverSpot = null)}
>
	<div class="flex items-center gap-2">
		<span class="size-2.5 shrink-0 rounded-full {dot[busyTone(spot.Avg_busyness)]}"></span>
		<span class="min-w-0 flex-1 truncate font-semibold">{title}</span>
	</div>
	<SpotStats {spot} />
</a>
