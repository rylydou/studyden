<script lang="ts">
	import Icon from '#lib/components/Icon.svelte';
	import { openAccount } from '#lib/account.ts';
	import MeetupCard from '#lib/components/MeetupCard.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<PageHeader title="Meetups">
	<a href="/meetups/new" class="btn btn-primary btn-sm gap-1.5"><Icon name="calendar-add" class="size-4.5" />New meetup</a>
</PageHeader>

<div role="tablist" class="tabs tabs-box tabs-sm mb-3 w-full">
	{#if data.user}
		<a role="tab" href="/meetups" class="tab flex-1" class:tab-active={data.view === 'mine'}>For my courses</a>
	{/if}
	<a role="tab" href="/meetups?view=all" class="tab flex-1" class:tab-active={data.view === 'all'}>All upcoming</a>
</div>

<div class="flex flex-col gap-2">
	{#each data.meetups as m (m.ID)}
		<MeetupCard meetup={m} loggedIn={!!data.user} error={form?.meetupId === m.ID ? form?.error : null} />
	{:else}
		<div class="flex flex-col items-start gap-2 rounded-box bg-base-200 p-4 text-sm">
			{#if data.view === 'mine'}
				<p>No upcoming meetups for your courses.</p>
				<div class="flex gap-2">
					<a href="/account" class="btn btn-sm" onclick={openAccount}>Add your courses</a>
					<a href="/meetups?view=all" class="btn btn-ghost btn-sm">See all meetups</a>
				</div>
			{:else}
				<p>No upcoming meetups yet.</p>
			{/if}
		</div>
	{/each}
</div>
