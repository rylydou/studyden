<script lang="ts">
	// A study spot's 30-day summary (view STUDY_SPOT_SUMMARY) and amenities as one row of
	// icons. Values carry no units; each one's tooltip says what it is.
	import Icon, { type IconName } from './Icon.svelte';
	import { AMENITY_ICONS, NOISE_ICONS, NOISE_LABELS, busyTone, type Amenity } from '#lib/constants.ts';
	import { formatAgoShort } from '#lib/format.ts';

	type Props = {
		spot: {
			Avg_noise_level: number | null;
			Avg_busyness: number | null;
			Num_of_seats: number | null;
			Recent_reports: number;
			Minutes_since_report?: number | null;
			Amenities?: string | null;
		};
		/** Bigger values, plus the report count (spot page). */
		large?: boolean;
		/** On a dark background (map hover label): no tooltips, light text. */
		dark?: boolean;
	};
	let { spot, large = false, dark = false }: Props = $props();

	const noise = $derived(spot.Avg_noise_level === null ? null : Math.round(spot.Avg_noise_level));
	const amenities = $derived((spot.Amenities?.split(',') ?? []) as Amenity[]);
	const toneText: Record<string, string> = {
		success: 'text-success',
		warning: 'text-warning',
		error: 'text-error',
		neutral: ''
	};
	const size = $derived(large ? 'size-6' : 'size-[1.125rem]');
</script>

{#snippet stat(tip: string, icon: IconName, value: string | number, color = '')}
	<span
		class="flex items-center gap-1 {color}"
		data-tip={dark ? undefined : tip}
		aria-label="{tip}: {value}"
	>
		<Icon name={icon} class={size} />
		<span class={large ? 'text-xl font-semibold' : 'font-medium'}>{value}</span>
	</span>
{/snippet}

<div class="flex flex-wrap items-center gap-x-3 gap-y-1 {large ? 'text-base' : 'text-sm'} {dark ? '' : 'text-base-content/80'}">
	{#if spot.Recent_reports === 0}
		<span class="text-xs {dark ? 'opacity-70' : 'text-base-content/50'}">No reports in 30 days</span>
	{:else}
		{#if spot.Avg_busyness !== null}
			{@render stat('Average busyness (last 30 days)', 'groups', `${Math.round(spot.Avg_busyness)}%`, dark ? '' : toneText[busyTone(spot.Avg_busyness)])}
		{/if}
		{#if noise !== null}
			{@render stat(`Average noise, ${spot.Avg_noise_level?.toFixed(1)} of 3 (last 30 days)`, NOISE_ICONS[noise], NOISE_LABELS[noise])}
		{/if}
		{#if spot.Num_of_seats !== null}
			{@render stat('Open seats (latest report)', 'seat', spot.Num_of_seats)}
		{/if}
		{#if large}
			{@render stat('Reports in the last 30 days', 'rate-review', spot.Recent_reports)}
		{/if}
	{/if}
	{#each amenities as a}
		<span data-tip={dark ? undefined : a} aria-label={a}>
			<Icon name={AMENITY_ICONS[a]} class={size} />
		</span>
	{/each}
	{#if spot.Minutes_since_report != null && spot.Recent_reports > 0}
		<span
			class="ml-auto flex items-center gap-0.5 text-xs {dark ? 'opacity-70' : 'text-base-content/50'}"
			data-tip={dark ? undefined : 'Latest report'}
		>
			<Icon name="history" class="size-3.5" />{formatAgoShort(spot.Minutes_since_report)}
		</span>
	{/if}
</div>
