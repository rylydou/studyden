<script lang="ts">
	import { enhance } from '$app/forms';
	import Icon from './Icon.svelte';
	import { openAccount } from '#lib/account.ts';

	type Props = { meetupId: number; attending: boolean; loggedIn: boolean; action?: string };
	let { meetupId, attending, loggedIn, action = '' }: Props = $props();
	let busy = $state(false);
</script>

{#if loggedIn}
	<form
		method="POST"
		action="{action}?/{attending ? 'cancel' : 'rsvp'}"
		use:enhance={() => {
			busy = true;
			return async ({ update }) => {
				await update({ refreshAll: true });
				busy = false;
			};
		}}
	>
		<input type="hidden" name="meetup_id" value={meetupId} />
		{#if attending}
			<button class="group btn btn-sm gap-1 btn-soft btn-success hover:text-error" disabled={busy} aria-label="Going. Cancel RSVP">
				<Icon name="check" class="size-4 group-hover:hidden" /><Icon name="close" class="hidden size-4 group-hover:block" />
				<span class="group-hover:hidden">Going</span><span class="hidden group-hover:inline">Cancel</span>
			</button>
		{:else}
			<button class="btn btn-sm btn-primary gap-1" disabled={busy}><Icon name="event-available" class="size-4" />RSVP</button>
		{/if}
	</form>
{:else}
	<a href="/login?next=/meetups/{meetupId}" onclick={openAccount} class="btn btn-sm gap-1"><Icon name="login" class="size-4" />RSVP</a>
{/if}
