<script lang="ts">
	import Icon from '#lib/components/Icon.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import SpotCard from '#lib/components/SpotCard.svelte';
	import { AMENITIES, AMENITY_ICONS } from '#lib/constants.ts';
	import { mapCamera, mapState } from '#lib/map-state.svelte.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const f = $derived(data.filters);
	const filtering = $derived(f.amenities.length > 0 || f.maxNoise !== null || f.maxBusy !== null);

	// The selected building (the `building` filter) is the one outlined on the map.
	$effect(() => {
		mapState.selected = f.building;
		mapState.matchIds = data.matchIds;
		return () => {
			mapState.selected = null;
			mapState.matchIds = null;
		};
	});

	/** This page's URL with some parameters changed. */
	function href(change: Record<string, string | null>) {
		const p = new URLSearchParams();
		if (f.building) p.set('building', f.building);
		if (f.maxNoise !== null) p.set('noise', String(f.maxNoise));
		if (f.maxBusy !== null) p.set('busy', String(f.maxBusy));
		for (const a of f.amenities) p.append('amenity', a);
		for (const [k, v] of Object.entries(change)) {
			p.delete(k);
			if (v !== null) p.set(k, v);
		}
		return p.size ? `/?${p}` : '/';
	}

	const here = $derived(f.building ? `?building=${encodeURIComponent(f.building)}` : '');
	// Spots are listed for a building or a filter; the map alone is the overview.
	const listing = $derived(!!f.building || filtering);
	const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
</script>

{#if f.building}
	<PageHeader title={f.building} back={{ href: href({ building: null }), label: 'All study spots' }} onback={() => mapCamera.overview()} />
{:else}
	<PageHeader title="Find a study spot" />
{/if}

<div class="mb-4 grid grid-cols-2 gap-2">
	<a href="/spots/new{here}" class="btn btn-primary btn-sm gap-1.5">
		<Icon name="add-location" class="size-4.5" />{f.building ? 'Add a spot here' : 'Add a spot'}
	</a>
	<a href="/meetups/new{here}" class="btn btn-sm gap-1.5">
		<Icon name="calendar-add" class="size-4.5" />{f.building ? 'Meetup here' : 'New meetup'}
	</a>
</div>

<form
	method="GET"
	class="mb-4 flex flex-col gap-2"
	data-sveltekit-keepfocus
	data-sveltekit-noscroll
	data-sveltekit-replacestate
	onchange={(e) => e.currentTarget.requestSubmit()}
>
	{#if f.building}
		<input type="hidden" name="building" value={f.building} />
	{:else}
		<label class="input input-sm w-full">
			<Icon name="search" class="size-4.5 opacity-60" />
			<input type="search" name="building" list="building-names" placeholder="Search buildings" autocomplete="off" />
		</label>
		<datalist id="building-names">
			{#each data.buildingNames as name}<option value={name}></option>{/each}
		</datalist>
	{/if}

	<div class="flex flex-wrap items-center gap-2">
		<label class="select select-sm w-auto flex-1" data-tip="Average noise">
			<Icon name="volume-down" class="size-4.5 opacity-60" />
			<select name="noise" value={f.maxNoise?.toString() ?? ''} aria-label="Average noise">
				<option value="">Any noise</option>
				<option value="1.5">Quiet</option>
				<option value="2.5">Not loud</option>
			</select>
		</label>
		<label class="select select-sm w-auto flex-1" data-tip="Average busyness">
			<Icon name="groups" class="size-4.5 opacity-60" />
			<select name="busy" value={f.maxBusy?.toString() ?? ''} aria-label="Average busyness">
				<option value="">Any</option>
				<option value="25">Under 25%</option>
				<option value="50">Under 50%</option>
				<option value="75">Under 75%</option>
			</select>
		</label>
	</div>
	<div class="flex flex-wrap items-center gap-1" role="group" aria-label="Must have">
		{#each AMENITIES as a}
			<label
				class="btn btn-sm btn-square border-base-300 has-checked:border-primary has-checked:bg-primary has-checked:text-primary-content"
				data-tip={a}
			>
				<input type="checkbox" class="sr-only" name="amenity" value={a} checked={f.amenities.includes(a)} aria-label={a} />
				<Icon name={AMENITY_ICONS[a]} class="size-4.5" />
			</label>
		{/each}
		{#if filtering}
			<a href={href({ noise: null, busy: null, amenity: null })} class="btn btn-ghost btn-sm ml-auto gap-1">
				<Icon name="close" class="size-4" />Clear
			</a>
		{/if}
	</div>
	<noscript><button class="btn btn-sm">Search</button></noscript>
</form>

{#if listing}
	<h2 class="mb-2 text-sm text-base-content/60">{plural(data.spots.length, 'spot')}</h2>
	<ul class="flex flex-col gap-2">
		{#each data.spots as spot (spot.ID)}
			<li><SpotCard {spot} inBuilding={!!f.building} /></li>
		{:else}
			<li class="rounded-box bg-base-200 p-4 text-sm text-base-content/70">
				{#if f.building && !filtering}
					No study spots here yet.
				{:else}
					No spots match these filters.
				{/if}
			</li>
		{/each}
	</ul>
{/if}
