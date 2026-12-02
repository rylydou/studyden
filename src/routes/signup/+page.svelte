<script lang="ts">
	// After the first Discord sign-in: the login dialog's account step, over the map.
	import { goto } from '$app/navigation';
	import AccountDialog from '#lib/components/AccountDialog.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<svelte:head><title>Create your account · Mizzou Study Spots</title></svelte:head>

<AccountDialog
	next={data.next}
	discord={data.discord}
	signup={data.signup}
	error={form?.error}
	onclose={() => goto('/', { replace: true })}
/>
