<script lang="ts">
	import Icon from './Icon.svelte';
	import RsvpButton from './RsvpButton.svelte';
	import { formatDate, formatTime, spotName } from '#lib/format.ts';
	import { mapState } from '#lib/map-state.svelte.ts';
	import type { MeetupRow } from '#lib/server/queries/meetups.ts';

	type Props = { meetup: MeetupRow; loggedIn: boolean; error?: string | null };
	let { meetup: m, loggedIn, error = null }: Props = $props();
</script>

<article
	class="flex flex-col gap-2 rounded-box border border-base-300 p-3 transition hover:border-primary"
	onmouseenter={() => (mapState.hoverSpot = m.Spot_ID)}
	onmouseleave={() => (mapState.hoverSpot = null)}
>
	<div class="flex items-start justify-between gap-2">
		<div class="min-w-0">
			<a href="/meetups/{m.ID}" class="font-semibold hover:underline">{formatDate(m.Date)} · {formatTime(m.Time)}</a>
			<a href="/spots/{m.Spot_ID}" class="flex items-center gap-1 text-sm text-base-content/70 hover:text-base-content">
				<Icon name="domain" class="size-4" /><span class="truncate">{spotName(m)}</span>
			</a>
		</div>
		{#if m.Is_future}
			<RsvpButton meetupId={m.ID} attending={!!m.Is_attending} {loggedIn} />
		{:else}
			<span class="badge badge-ghost">Past</span>
		{/if}
	</div>
	<div class="flex flex-wrap items-center gap-1">
		{#each m.Courses.split(',') as c}<span class="badge badge-sm border-primary/40 bg-primary/15">{c}</span>{/each}
		{#if m.Has_tutor}
			<span class="text-accent" data-tip="A tutor for this course is going"><Icon name="school" class="size-5" /></span>
		{/if}
		<span class="ml-auto flex items-center gap-1 text-sm text-base-content/70" data-tip="Going">
			<Icon name="groups" class="size-4.5" />{m.Attendees}
		</span>
	</div>
	{#if m.Note}<p class="text-sm text-base-content/80">{m.Note}</p>{/if}
	{#if error}<div role="alert" class="alert alert-error alert-soft py-2 text-sm">{error}</div>{/if}
</article>
