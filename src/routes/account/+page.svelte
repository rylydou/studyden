<script lang="ts">
	// The /account page (no-JS links, reloads): the account dialog over the map.
	import { afterNavigate, goto } from '$app/navigation';
	import AccountDialog from '#lib/components/AccountDialog.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	let cameFromApp = false;
	afterNavigate(({ from }) => (cameFromApp = !!from));
</script>

<svelte:head><title>Your account · Mizzou Study Spots</title></svelte:head>

<AccountDialog
	user={data.user}
	interests={data.interests}
	next="/"
	discord={data.discord}
	error={form?.error}
	onclose={() => (cameFromApp ? history.back() : goto('/'))}
/>
