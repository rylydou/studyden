<script lang="ts">
	// Function 1 form. The spot's location is picked on the full-screen map (map picking mode).
	import { enhance } from '$app/forms';
	import Icon from './Icon.svelte';
	import { AMENITIES, AMENITY_ICONS } from '#lib/constants.ts';
	import { mapCamera, mapState } from '#lib/map-state.svelte.ts';

	type Building = { name: string; x: number; y: number };
	type Props = {
		buildings: Building[];
		initial?: { x: number | null; y: number | null; building: string; room: string | null; amenities: string[] } | null;
		error?: string | null;
		submitLabel: string;
	};
	let { buildings, initial = null, error = null, submitLabel }: Props = $props();

	// svelte-ignore state_referenced_locally
	let building = $state(initial?.building ?? '');
	let saving = $state(false);
	const sorted = $derived([...buildings].sort((a, b) => a.name.localeCompare(b.name)));
	const picked = $derived(mapState.picked);

	$effect(() => {
		mapState.picking = true;
		if (initial?.x != null && initial.y != null) mapState.picked = { x: initial.x, y: initial.y, building: initial.building || null };
		return () => {
			mapState.picking = false;
			mapState.picked = null;
			mapState.selected = null;
		};
	});

	// Clicking a building on the map fills in the building.
	$effect(() => {
		if (picked?.building) building = picked.building;
	});
	// The chosen building is outlined on the map.
	$effect(() => {
		mapState.selected = building || null;
	});

	// Picking a building from the list moves the pin there, if it isn't in that building yet.
	function onBuildingChange() {
		const b = buildings.find((b) => b.name === building);
		if (b && mapState.picked?.building !== building) mapState.picked = { x: b.x, y: b.y, building: b.name };
		if (b) mapCamera.fitBuilding(b.name);
	}
</script>

<form
	method="POST"
	class="flex flex-col gap-3"
	use:enhance={() => {
		saving = true;
		return async ({ update }) => {
			await update({ reset: false });
			saving = false;
		};
	}}
>
	<input type="hidden" name="x" value={picked?.x ?? ''} />
	<input type="hidden" name="y" value={picked?.y ?? ''} />

	<div class="flex items-center gap-2 rounded-box p-3 {picked ? 'bg-base-200' : 'bg-primary/15'}">
		<Icon name="pin-drop" class="size-6 text-accent" />
		<p class="text-sm">
			{#if picked}
				Pin placed. Click the map again to move it.
			{:else}
				<strong>Click the map</strong> where the spot is.
			{/if}
		</p>
	</div>

	<label class="floating-label">
		<span>Building</span>
		<select name="building" class="select w-full" bind:value={building} onchange={onBuildingChange} required>
			<option value="" disabled>Choose a building</option>
			{#each sorted as b}<option value={b.name}>{b.name}</option>{/each}
		</select>
	</label>

	<label class="floating-label">
		<span>Room number (optional)</span>
		<input name="room" class="input w-full" maxlength="10" placeholder="Room number (optional)" value={initial?.room ?? ''} />
	</label>

	<fieldset>
		<legend class="mb-1.5 text-sm font-medium">Amenities</legend>
		<div class="grid grid-cols-2 gap-1.5">
			{#each AMENITIES as a}
				<label
					class="btn btn-sm justify-start gap-2 border-base-300 font-normal has-checked:border-primary has-checked:bg-primary has-checked:text-primary-content"
				>
					<input type="checkbox" class="sr-only" name="amenity" value={a} checked={initial?.amenities.includes(a)} />
					<Icon name={AMENITY_ICONS[a]} class="size-4.5" />{a}
				</label>
			{/each}
		</div>
	</fieldset>

	{#if error}<div role="alert" class="alert alert-error alert-soft text-sm">{error}</div>{/if}

	<button class="btn btn-primary" disabled={!picked || saving}>
		{#if saving}<span class="loading loading-spinner loading-sm"></span>{/if}
		{submitLabel}
	</button>
</form>
