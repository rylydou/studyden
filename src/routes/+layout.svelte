<script lang="ts">
	import './layout.css';
	import logo from '#lib/assets/logo.png';
	import { afterNavigate } from '$app/navigation';
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import CampusMap from '#lib/components/CampusMap.svelte';
	import Icon from '#lib/components/Icon.svelte';
	import AccountDialog from '#lib/components/AccountDialog.svelte';
	import Tooltips from '#lib/components/Tooltips.svelte';
	import WelcomeDialog from '#lib/components/WelcomeDialog.svelte';
	import { openAccount } from '#lib/account.ts';
	import type { LayoutProps } from './$types';

	let { children, data }: LayoutProps = $props();

	// The map fills the window; everything else floats over it.
	let innerWidth = $state(1280);
	const wide = $derived(innerWidth >= 1024);
	let panelOpen = $state(true);
	let panelW = $state(400);
	let panelH = $state(0);
	const insets = $derived({
		top: 0, // the top bar's pieces are measured by the map (data-map-obstacle)
		right: 0,
		bottom: !wide && panelOpen ? panelH + 8 : 0,
		left: wide && panelOpen ? panelW + 12 : 0
	});

	// A new page always shows its panel.
	afterNavigate(({ from, to }) => {
		if (from?.url.pathname !== to?.url.pathname) panelOpen = true;
	});

	const links = [
		{ href: '/', label: 'Study spots', icon: 'map' },
		{ href: '/meetups', label: 'Meetups', icon: 'event' }
	] as const;
	const isActive = (href: string) =>
		href === '/' ? page.url.pathname === '/' || page.url.pathname.startsWith('/spots') : page.url.pathname.startsWith(href);

	// The Popover API is Baseline 2025: load the polyfill only where it's missing.
	onMount(() => {
		if (!Object.hasOwn(HTMLElement.prototype, 'popover')) import('@oddbird/popover-polyfill');
	});

	// /login, /signup and /account are the account dialog over the map, with no panel behind it.
	const onDialogPage = $derived(['/login', '/signup', '/account'].includes(page.url.pathname));
	const currentUrl = $derived(page.url.pathname + page.url.search);

</script>

<svelte:window bind:innerWidth />
<svelte:head>
	<link rel="icon" type="image/png" href={logo} />
	<meta name="color-scheme" content="light" />
	<title>Study Den</title>
</svelte:head>

<div class="fixed inset-0 overflow-hidden bg-base-200">
	<CampusMap spots={data.mapSpots} {insets} />

	<!-- Top bar -->
	<header class="pointer-events-none absolute inset-x-0 top-0 z-30 flex items-start justify-between gap-2 p-3">
		<nav data-map-obstacle class="pointer-events-auto flex items-center gap-1 rounded-box border border-base-300 bg-base-100 p-1 shadow-lg">
			<a href="/" class="flex items-center gap-1.5 px-2 font-bold tracking-tight">
				<img src={logo} alt="" width="28" height="28" class="size-7" />
				<span class="hidden sm:inline">Study <span class="text-accent">Den</span></span>
			</a>
			{#each links as link}
				<a href={link.href} aria-label={link.label} class="btn btn-sm gap-1.5 {isActive(link.href) ? 'btn-primary' : 'btn-ghost'}">
					<Icon name={link.icon} class="size-4.5" /><span class="max-sm:hidden">{link.label}</span>
				</a>
			{/each}
		</nav>

		<div data-map-obstacle class="pointer-events-auto">
			{#if data.user}
				<a
					href="/account"
					onclick={(e) => !onDialogPage && openAccount(e)}
					class="btn gap-2 rounded-box border-base-300 bg-base-100 pr-3 pl-1.5 shadow-lg"
					aria-label="Your account"
				>
					<span class="avatar avatar-placeholder">
						<span class="w-7 rounded-full bg-neutral text-xs text-neutral-content">
							{data.user.First_name[0]}{data.user.Last_name[0]}
						</span>
					</span>
					<span class="hidden sm:inline">{data.user.First_name}</span>
					{#if data.user.Discord_id === null}<span class="badge badge-ghost badge-sm">guest</span>{/if}
				</a>
			{:else}
				<a
					href="/login?next={encodeURIComponent(currentUrl)}"
					onclick={(e) => !onDialogPage && openAccount(e)}
					class="btn btn-neutral gap-1.5 rounded-box whitespace-nowrap shadow-lg"
				>
					<Icon name="login" class="size-4.5" />Log in
				</a>
			{/if}
		</div>
	</header>

	<!-- The page, in a floating panel: left column on wide screens, bottom sheet on phones -->
	{#if panelOpen && !onDialogPage}
		<section
			bind:clientWidth={panelW}
			bind:clientHeight={panelH}
			class="absolute z-20 flex flex-col overflow-hidden rounded-box border border-base-300 bg-base-100 shadow-2xl
				max-lg:inset-x-2 max-lg:bottom-2 max-lg:max-h-[50%]
				lg:top-[4.25rem] lg:left-3 lg:max-h-[calc(100%-5.25rem)] lg:w-[400px]"
		>
			<div class="overflow-y-auto overscroll-contain p-4">
				{@render children()}
			</div>
		</section>
	{:else if onDialogPage}
		{@render children()}
	{/if}
	<button
		type="button"
		data-map-obstacle
		class="btn btn-sm btn-square absolute z-20 border-base-300 bg-base-100 shadow-lg"
		style:left={wide ? `${panelOpen ? panelW + 20 : 12}px` : '8px'}
		style:top={wide ? '4.25rem' : undefined}
		style:bottom={wide ? undefined : `${panelOpen ? panelH + 16 : 8}px`}
		aria-label={panelOpen ? 'Hide panel' : 'Show panel'}
		aria-expanded={panelOpen}
		onclick={() => (panelOpen = !panelOpen)}
	>
		<Icon name={panelOpen ? 'chevron-left' : 'chevron-right'} class={wide ? '' : '-rotate-90'} />
	</button>

	{#if page.state.accountDialog && !onDialogPage}
		<AccountDialog
			user={data.user}
			interests={data.interests}
			next={currentUrl}
			discord={data.discord}
			onclose={() => history.back()}
		/>
	{/if}
	<!-- Not over the login dialog: it shows on the first map page instead. -->
	{#if !onDialogPage}<WelcomeDialog />{/if}
	<Tooltips />
</div>
