<script lang="ts">
	import { enhance } from '$app/forms';
	import { untrack } from 'svelte';
	import { SvelteMap } from 'svelte/reactivity';
	import CourseInput from '#lib/components/CourseInput.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import SpotSearch from '#lib/components/SpotSearch.svelte';
	import { spotName } from '#lib/format.ts';
	import { mapCamera, mapState } from '#lib/map-state.svelte.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	// svelte-ignore state_referenced_locally
	let selected: string[] = $state(form?.values?.courses ?? []);
	// The meetup is at an existing spot (spotId), or at a new spot: a pin placed on the map
	// (mapState.picked) with a building and an optional room number.
	// svelte-ignore state_referenced_locally
	const failed = form?.values;
	// svelte-ignore state_referenced_locally
	let spotId = $state(String(failed ? (failed.spotId ?? '') : (data.spotId ?? '')));
	// svelte-ignore state_referenced_locally
	const initialPin = failed?.newSpot && Number.isFinite(failed.newSpot.x) && !failed.spotId
		? { x: failed.newSpot.x, y: failed.newSpot.y, building: failed.newSpot.building || null }
		: data.pin;
	let newBuilding = $state(initialPin?.building ?? '');
	// svelte-ignore state_referenced_locally
	let newRoom = $state(failed?.newSpot?.room ?? '');
	let saving = $state(false);
	// Course titles, for the chosen courses' tooltips.
	// svelte-ignore state_referenced_locally
	const names = new SvelteMap(data.myCourses.map((c) => [c.Code, c.Name]));
	const suggestions = $derived(data.myCourses.filter((c) => !selected.includes(c.Code)));
	const spot = $derived(data.spots.find((s) => String(s.ID) === spotId));
	const pin = $derived(spot ? null : mapState.picked);
	const sortedBuildings = $derived([...data.buildings].sort((a, b) => a.name.localeCompare(b.name)));

	// On the map, clicking a spot's dot chooses it, and clicking anywhere else places a new spot.
	$effect(() => {
		mapState.picking = true;
		mapState.picked = initialPin;
		mapState.onSpotPick = (id) => {
			mapState.picked = null;
			spotId = String(id);
		};
		return () => {
			mapState.picking = false;
			mapState.picked = null;
			mapState.onSpotPick = null;
			mapState.selected = null;
			mapState.focusSpot = null;
		};
	});
	// A placed pin replaces the chosen spot, and fills in the building it's in.
	$effect(() => {
		const p = mapState.picked;
		if (!p) return;
		untrack(() => {
			spotId = '';
			if (p.building) newBuilding = p.building;
		});
	});
	// The chosen spot (or the new spot's building) is shown on the map.
	$effect(() => {
		mapState.selected = spot?.Building ?? (pin && newBuilding) ?? null;
		mapState.focusSpot = spot?.ID ?? null;
	});

	function place(b: { name: string; x: number; y: number }, room: string | null) {
		mapState.picked = { x: b.x, y: b.y, building: b.name };
		newBuilding = b.name;
		newRoom = room ?? '';
	}
	// Picking a building from the list moves the pin there, if it isn't in that building yet.
	function onBuildingChange() {
		const b = data.buildings.find((b) => b.name === newBuilding);
		if (b && mapState.picked?.building !== newBuilding) mapState.picked = { x: b.x, y: b.y, building: b.name };
		if (b) mapCamera.fitBuilding(b.name);
	}
	function clearSpot() {
		spotId = '';
		mapState.picked = null;
	}

	// Tomorrow, in the browser's calendar, as the default date.
	const tomorrow = new Date(Date.now() + 864e5).toLocaleDateString('en-CA');
	const add = (course: { Code: string; Name: string }) => {
		names.set(course.Code, course.Name);
		if (!selected.includes(course.Code)) selected = [...selected, course.Code];
	};
</script>

<PageHeader title="New meetup" back={{ href: '/meetups', label: 'Meetups' }} />

<form
	method="POST"
	class="flex flex-col gap-4"
	use:enhance={() => {
		saving = true;
		return async ({ update }) => {
			await update({ reset: false });
			saving = false;
		};
	}}
>
	<fieldset class="flex flex-col gap-2">
		<legend class="mb-1.5 text-sm font-medium">Study spot</legend>
		<input type="hidden" name="spot_id" value={spot ? spotId : ''} />
		<SpotSearch spots={data.spots} buildings={data.buildings} onpick={(s) => mapState.onSpotPick?.(s.ID)} onplace={place} />

		{#if spot}
			<div class="flex items-center gap-2 rounded-box bg-base-200 p-3">
				<Icon name="pin-drop" class="size-6 shrink-0 text-accent" />
				<span class="grow font-medium">{spot.Room_number ? spotName(spot) : `${spot.Building} (open area)`}</span>
				<button type="button" class="btn btn-ghost btn-sm btn-circle" aria-label="Clear study spot" onclick={clearSpot}>
					<Icon name="close" class="size-4.5" />
				</button>
			</div>
		{:else if pin}
			<div class="flex flex-col gap-3 rounded-box bg-base-200 p-3">
				<input type="hidden" name="x" value={pin.x} />
				<input type="hidden" name="y" value={pin.y} />
				<div class="flex items-center gap-2">
					<Icon name="add-location" class="size-6 shrink-0 text-accent" />
					<p class="grow text-sm"><strong>New spot.</strong> Click the map to move the pin.</p>
					<button type="button" class="btn btn-ghost btn-sm btn-circle" aria-label="Remove new spot" onclick={clearSpot}>
						<Icon name="close" class="size-4.5" />
					</button>
				</div>
				<label class="floating-label">
					<span>Building</span>
					<select name="building" class="select w-full bg-base-100" bind:value={newBuilding} onchange={onBuildingChange} required>
						<option value="" disabled>Choose a building</option>
						{#each sortedBuildings as b}<option value={b.name}>{b.name}</option>{/each}
					</select>
				</label>
				<label class="floating-label">
					<span>Room number (optional)</span>
					<input name="room" class="input w-full bg-base-100" maxlength="10" placeholder="Room number (optional)" bind:value={newRoom} />
				</label>
			</div>
		{:else}
			<div class="flex items-center gap-2 rounded-box bg-primary/15 p-3">
				<Icon name="pin-drop" class="size-6 shrink-0 text-accent" />
				<p class="text-sm"><strong>Click a spot</strong> on the map, or anywhere to place a new one.</p>
			</div>
		{/if}
	</fieldset>

	<div class="grid grid-cols-2 gap-3">
		<label class="floating-label">
			<span>Date</span>
			<input type="date" name="date" class="input w-full" required value={form?.values?.date ?? tomorrow} />
		</label>
		<label class="floating-label">
			<span>Time</span>
			<input type="time" name="time" class="input w-full" required step="900" value={form?.values?.time ?? '18:00'} />
		</label>
	</div>

	<div class="flex flex-col gap-2">
		<span class="text-sm font-medium">Courses (at least one)</span>
		{#each selected as code}<input type="hidden" name="course" value={code} />{/each}
		{#if selected.length}
			<div class="flex flex-wrap gap-1">
				{#each selected as code}
					<span class="badge gap-0.5 border-primary/40 bg-primary/15 pr-1" title={names.get(code)}>
						{code}
						<button type="button" class="rounded-full hover:bg-base-content/10" aria-label="Remove {code}" onclick={() => (selected = selected.filter((c) => c !== code))}>
							<Icon name="close" class="size-3.5" />
						</button>
					</span>
				{/each}
			</div>
		{/if}
		<CourseInput exclude={selected} onadd={add} />
		{#if suggestions.length}
			<div class="flex flex-wrap items-center gap-1 text-xs">
				<span class="text-base-content/60">Your courses:</span>
				{#each suggestions as c (c.Code)}
					<button type="button" class="btn btn-ghost btn-xs gap-0.5" data-tip={c.Name} onclick={() => add(c)}><Icon name="add" class="size-3.5" />{c.Code}</button>
				{/each}
			</div>
		{/if}
	</div>

	<label class="floating-label">
		<span>Note (optional)</span>
		<textarea name="note" class="textarea w-full" maxlength="255" placeholder="Note (optional)">{form?.values?.note ?? ''}</textarea>
	</label>

	{#if form?.error}<div role="alert" class="alert alert-error alert-soft text-sm">{form.error}</div>{/if}
	<button class="btn btn-primary" disabled={saving || !selected.length || !(spot || pin)}>
		{#if saving}<span class="loading loading-spinner loading-sm"></span>{/if}
		Create meetup
	</button>
</form>
