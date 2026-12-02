<script lang="ts">
	import Icon from '#lib/components/Icon.svelte';
	import MeetupCard from '#lib/components/MeetupCard.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import { formatDate } from '#lib/format.ts';
	import { mapState } from '#lib/map-state.svelte.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const m = $derived(data.meetup);

	$effect(() => {
		mapState.selected = m.Building;
		mapState.focusSpot = m.Spot_ID;
		return () => {
			mapState.selected = null;
			mapState.focusSpot = null;
		};
	});
</script>

<PageHeader title="Meetup, {formatDate(m.Date)}" back={{ href: '/meetups', label: 'Meetups' }} />

<div class="flex flex-col gap-4">
	<MeetupCard meetup={m} loggedIn={!!data.user} error={form?.error} />

	<section>
		<h2 class="mb-2 flex items-center gap-1.5 font-semibold">
			<Icon name="groups" class="size-5 text-accent" />Who's going ({data.attendees.length})
		</h2>
		<ul class="flex flex-col gap-1.5">
			{#each data.attendees as a}
				<li class="flex items-center gap-2 text-sm">
					<span class="avatar avatar-placeholder">
						<span class="w-7 rounded-full bg-neutral text-xs text-neutral-content">{a.First_name[0]}{a.Last_name[0]}</span>
					</span>
					{a.First_name} {a.Last_name}
					{#if a.Is_tutor}
						<span class="text-accent" data-tip="Tutors this course"><Icon name="school" class="size-4.5" /></span>
					{/if}
					{#if a.ID === data.user?.ID}<span class="badge badge-ghost badge-sm">you</span>{/if}
				</li>
			{:else}
				<li class="text-sm text-base-content/60">Nobody yet.</li>
			{/each}
		</ul>
	</section>
</div>
