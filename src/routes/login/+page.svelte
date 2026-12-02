<script lang="ts">
	// The /login page (redirects from pages that need a login, no-JS links): the same
	// dialog as the "Log in" button, over the map.
	import { afterNavigate, goto } from '$app/navigation';
	import AccountDialog from '#lib/components/AccountDialog.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	// Closing goes back to where the user came from, or to the map.
	let cameFromApp = false;
	afterNavigate(({ from }) => (cameFromApp = !!from));
</script>

<svelte:head><title>Log in · Mizzou Study Spots</title></svelte:head>

<AccountDialog
	next={data.next}
	discord={data.discord}
	discordError={data.discordError}
	error={form?.error}
	onclose={() => (cameFromApp ? history.back() : goto('/'))}
/>
