<script lang="ts">
	import { enhance } from '$app/forms';
	import { page } from '$app/state';
	import Icon from '#lib/components/Icon.svelte';
	import PageHeader from '#lib/components/PageHeader.svelte';
	import SpotStats from '#lib/components/SpotStats.svelte';
	import { NOISE_ICONS, NOISE_LABELS } from '#lib/constants.ts';
	import { formatAgo, formatDate, formatTime } from '#lib/format.ts';
	import { openAccount } from '#lib/account.ts';
	import { mapState } from '#lib/map-state.svelte.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const s = $derived(data.spot);
	let sending = $state(false);

	$effect(() => {
		mapState.selected = s.Building;
		mapState.focusSpot = s.ID;
		return () => {
			mapState.selected = null;
			mapState.focusSpot = null;
		};
	});
</script>

<PageHeader
	title={s.Room_number ? `Room ${s.Room_number}` : 'Open area'}
	back={{ href: `/?building=${encodeURIComponent(s.Building)}`, label: s.Building }}
>
	<a href="/spots/{s.ID}/edit" class="btn btn-ghost btn-sm btn-square" data-tip="Edit spot" aria-label="Edit spot">
		<Icon name="edit" />
	</a>
</PageHeader>

<div class="flex flex-col gap-4">
	<SpotStats spot={s} large />

	{#if s.Photo_url}
		<figure class="h-44 overflow-hidden rounded-box bg-base-200">
			<img src={s.Photo_url} alt="The spot, from the latest report" class="h-full w-full object-cover" loading="lazy" />
		</figure>
	{/if}

	<a href="/meetups/new?spot={s.ID}" class="btn btn-sm gap-1.5"><Icon name="calendar-add" class="size-4.5 text-accent" />Schedule a meetup here</a>

	<!-- Function 2: Submit_crowd_report -->
	<section id="report" class="scroll-mt-4 rounded-box bg-base-200 p-3">
		<h2 class="mb-2 flex items-center gap-1.5 font-semibold"><Icon name="rate-review" class="size-5 text-accent" />How is it right now?</h2>
		{#if data.user}
			<form
				method="POST"
				action="?/report"
				class="flex flex-col gap-2"
				use:enhance={() => {
					sending = true;
					return async ({ update }) => {
						await update();
						sending = false;
					};
				}}
			>
				<div class="flex items-center gap-2">
					<span class="w-6 text-base-content/70" data-tip="Busy?"><Icon name="groups" /></span>
					<div class="join flex-1">
						{#each [['no', 'Not busy'], ['yes', 'Busy']] as [value, label]}
							<label class="btn join-item btn-sm flex-1 bg-base-100 has-checked:bg-primary has-checked:text-primary-content">
								<input class="sr-only" type="radio" name="busy" {value} />{label}
							</label>
						{/each}
					</div>
				</div>
				<div class="flex items-center gap-2">
					<span class="w-6 text-base-content/70" data-tip="Noise"><Icon name="volume-down" /></span>
					<div class="join flex-1">
						{#each [1, 2, 3] as n}
							<label class="btn join-item btn-sm flex-1 gap-1 bg-base-100 has-checked:bg-primary has-checked:text-primary-content">
								<input class="sr-only" type="radio" name="noise" value={n} />
								<Icon name={NOISE_ICONS[n]} class="size-4" />{NOISE_LABELS[n]}
							</label>
						{/each}
					</div>
				</div>
				<label class="input input-sm w-full">
					<span data-tip="Open seats"><Icon name="seat" class="size-4.5 opacity-70" /></span>
					<input type="number" name="seats" min="0" max="32767" placeholder="Open seats" />
				</label>
				<label class="input input-sm w-full">
					<Icon name="image" class="size-4.5 opacity-70" />
					<input type="url" name="photo_url" maxlength="500" placeholder="Photo URL (optional)" />
				</label>

				{#if form?.error}<div role="alert" class="alert alert-error alert-soft py-2 text-sm">{form.error}</div>{/if}
				{#if form?.reported}<div role="status" class="alert alert-success alert-soft py-2 text-sm">Thanks! Report saved.</div>{/if}
				<button class="btn btn-primary btn-sm" disabled={sending}>
					{#if sending}<span class="loading loading-spinner loading-xs"></span>{/if}
					Submit report
				</button>
			</form>
		{:else}
			<a class="btn btn-primary btn-sm w-full" href="/login?next={encodeURIComponent(page.url.pathname)}" onclick={openAccount}>Log in to report</a>
		{/if}
	</section>

	<section>
		<h2 class="mb-1 flex items-center gap-1.5 font-semibold"><Icon name="event" class="size-5 text-accent" />Upcoming meetups</h2>
		{#each data.meetups as m}
			<a href="/meetups/{m.ID}" class="-mx-2 flex flex-col rounded-field px-2 py-1.5 hover:bg-base-200">
				<span class="text-sm font-medium">{formatDate(m.Date)}, {formatTime(m.Time)}</span>
				<span class="text-xs text-base-content/60">{m.Courses.replaceAll(',', ', ')}{m.Note ? ` · ${m.Note}` : ''}</span>
			</a>
		{:else}
			<p class="text-sm text-base-content/60">None scheduled.</p>
		{/each}
	</section>

	<section>
		<h2 class="mb-1 flex items-center gap-1.5 font-semibold"><Icon name="history" class="size-5 text-accent" />Reports, last 30 days</h2>
		<ul class="flex flex-col divide-y divide-base-300">
			{#each data.reports as r}
				<li class="flex items-center gap-3 py-1.5 text-sm">
					<span class="w-24 shrink-0 truncate" title={r.Timestamp}>
						{r.First_name} {r.Last_name[0]}.
						<span class="block text-xs text-base-content/50">{formatAgo(r.Minutes_ago)}</span>
					</span>
					<span class="flex flex-1 flex-wrap items-center gap-x-3 text-base-content/80">
						{#if r.Is_busy !== null}
							<span class="flex items-center gap-1" data-tip="Busy?"><Icon name="groups" class="size-4" />{r.Is_busy ? 'Yes' : 'No'}</span>
						{/if}
						{#if r.Noise_level}
							<span class="flex items-center" data-tip="Noise: {NOISE_LABELS[r.Noise_level]}"><Icon name={NOISE_ICONS[r.Noise_level]} class="size-4" /></span>
						{/if}
						{#if r.Num_of_seats !== null}
							<span class="flex items-center gap-1" data-tip="Open seats"><Icon name="seat" class="size-4" />{r.Num_of_seats}</span>
						{/if}
						{#if r.Photo_url}
							<a class="flex items-center text-accent" data-tip="Photo" href={r.Photo_url} target="_blank" rel="noreferrer" aria-label="Photo">
								<Icon name="image" class="size-4" />
							</a>
						{/if}
					</span>
				</li>
			{:else}
				<li class="py-1.5 text-sm text-base-content/60">No reports yet. Be the first.</li>
			{/each}
		</ul>
	</section>
</div>
