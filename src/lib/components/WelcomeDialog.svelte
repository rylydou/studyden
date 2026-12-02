<script lang="ts">
	// The intro, shown as a native modal <dialog> the first time someone opens the app each
	// campus day. Which day it was last shown lives in localStorage, a per-browser convenience:
	// if storage is blocked, the intro shows on every visit.
	import logo from '#lib/assets/logo.png';
	import { lightDismissFallback } from '#lib/dialog.ts';
	import { onMount } from 'svelte';
	import Icon from './Icon.svelte';

	const KEY = 'welcome-shown-on';
	let dialog: HTMLDialogElement;

	onMount(() => {
		// The database resets on campus time, so the day is the campus date, as YYYY-MM-DD.
		const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Chicago' }).format(new Date());
		try {
			if (localStorage.getItem(KEY) === today) return;
			localStorage.setItem(KEY, today);
		} catch {}
		dialog.showModal();
		return lightDismissFallback(dialog);
	});
</script>

<dialog
	bind:this={dialog}
	closedby="any"
	aria-labelledby="welcome-title"
	class="app-dialog m-auto max-h-[calc(100dvh-2rem)] w-[min(26rem,calc(100%-2rem))] overflow-y-auto rounded-box bg-base-100 p-6 text-base-content shadow-2xl"
>
	<form method="dialog" class="absolute top-3 right-3">
		<button class="btn btn-ghost btn-sm btn-square" aria-label="Close"><Icon name="close" /></button>
	</form>

	<div class="flex flex-col items-center text-center">
		<img src={logo} alt="" width="72" height="72" class="size-18" />
		<h1 id="welcome-title" class="mt-2 text-2xl font-bold tracking-tight">
			Welcome to Study <span class="text-accent">Den</span>
		</h1>
		<p class="mt-1 text-base-content/70">Find a place to study at Mizzou, and people to study with.</p>
	</div>

	<div class="mt-5 grid grid-cols-2 gap-3">
		<div class="flex flex-col gap-2 rounded-box bg-base-200 p-3">
			<div class="flex items-center justify-between">
				<span class="grid size-9 place-items-center rounded-full bg-primary text-primary-content">
					<Icon name="map" />
				</span>
				<span class="flex gap-1" aria-hidden="true">
					<span class="size-2.5 rounded-full bg-success"></span>
					<span class="size-2.5 rounded-full bg-warning"></span>
					<span class="size-2.5 rounded-full bg-error"></span>
				</span>
			</div>
			<h2 class="font-semibold">Study spots</h2>
			<p class="text-sm text-base-content/70">See how busy and loud each spot is.</p>
		</div>
		<div class="flex flex-col gap-2 rounded-box bg-base-200 p-3">
			<span class="grid size-9 place-items-center rounded-full bg-neutral text-neutral-content">
				<Icon name="groups" />
			</span>
			<h2 class="font-semibold">Meetups</h2>
			<p class="text-sm text-base-content/70">Join study groups for your courses.</p>
		</div>
	</div>

	<div class="mt-3 flex items-center gap-3 rounded-box border border-dashed border-base-300 p-3 text-sm">
		<Icon name="history" class="size-6 text-accent" />
		<p>A small class project for CMP_SC 3380. The database resets every day.</p>
	</div>

	<form method="dialog" class="mt-5">
		<!-- svelte-ignore a11y_autofocus -->
		<button class="btn btn-primary w-full" autofocus>Start exploring</button>
	</form>
</dialog>
