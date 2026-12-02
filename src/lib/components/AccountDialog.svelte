<script lang="ts">
	// Everything about your account, in one native modal <dialog>:
	//   Logged out: 1. Discord (Function 4) or "Log in as guest", 2. name and courses.
	//     A first Discord sign-in comes back from Discord to /signup, which opens step 2.
	//   Logged in: edit the name and courses (Function 5), or log out.
	// Esc, the back gesture, the close button and (where `closedby` works) a click outside
	// close it; `onclose` then decides where to go.
	import { enhance } from '$app/forms';
	import { goto, refreshAll } from '$app/navigation';
	import { onMount, tick } from 'svelte';
	import AccountFields from './AccountFields.svelte';
	import Icon from './Icon.svelte';

	type Props = {
		next: string;
		discord: boolean;
		discordError?: boolean;
		/** Logged in: the account to edit. */
		user?: { ID: number; Discord_id: string | null; First_name: string; Last_name: string } | null;
		interests?: { Course_code: string; Name: string; Type: 'student' | 'tutor' }[];
		/** A first Discord sign-in: the name Discord suggests for the new account. */
		signup?: { first: string; last: string } | null;
		/** A form error from a non-JavaScript post. */
		error?: string | null;
		onclose: () => void;
	};
	let { next, discord, discordError = false, user = null, interests = [], signup = null, error = null, onclose }: Props = $props();

	let dialog: HTMLDialogElement;
	// svelte-ignore state_referenced_locally
	let step = $state<'start' | 'account'>(user || signup || error ? 'account' : 'start');
	// svelte-ignore state_referenced_locally
	let formError = $state(error);
	let sending = $state(false);
	// The account step stays in the page once shown, so going back keeps what was typed.
	// svelte-ignore state_referenced_locally
	let accountShown = $state(step === 'account');

	async function go(to: 'start' | 'account') {
		step = to;
		formError = null;
		if (to === 'account') accountShown = true;
		await tick();
		dialog.querySelector<HTMLElement>(to === 'account' ? '[name=first_name]' : '[data-step-start]')?.focus();
	}

	const title = $derived(
		user ? 'Your account' : step === 'start' ? 'Log in' : signup ? 'Create your account' : 'Log in as guest'
	);
	const action = $derived(
		user
			? '/account'
			: signup
				? `/signup?next=${encodeURIComponent(next)}`
				: `/login?/guest&next=${encodeURIComponent(next)}`
	);

	onMount(() => {
		dialog.showModal();
		// `closedby="any"` isn't supported everywhere (Safari): close on a press and release
		// that both land outside the dialog box.
		if ('closedBy' in HTMLDialogElement.prototype) return;
		const outside = (e: PointerEvent) => {
			const r = dialog.getBoundingClientRect();
			return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
		};
		let pressedOutside = false;
		const down = (e: PointerEvent) => (pressedOutside = outside(e));
		const up = (e: PointerEvent) => pressedOutside && outside(e) && dialog.close();
		dialog.addEventListener('pointerdown', down);
		dialog.addEventListener('pointerup', up);
		return () => {
			dialog.removeEventListener('pointerdown', down);
			dialog.removeEventListener('pointerup', up);
		};
	});
</script>

<dialog
	bind:this={dialog}
	closedby="any"
	aria-labelledby="account-title"
	class="account-dialog m-auto max-h-[calc(100dvh-2rem)] w-[min(26rem,calc(100%-2rem))] overflow-y-auto rounded-box bg-base-100 p-6 text-base-content shadow-2xl"
	{onclose}
>
	<div class="mb-5 flex items-center gap-2">
		{#if step === 'account' && !user && !signup}
			<button type="button" class="btn btn-ghost btn-sm btn-square -ml-2" aria-label="Back" onclick={() => go('start')}>
				<Icon name="arrow-back" />
			</button>
		{/if}
		<h1 id="account-title" class="flex-1 text-xl font-bold">
			{title}
			{#if user}
				<span class="badge badge-sm ml-1 align-middle {user.Discord_id ? 'badge-ghost' : 'badge-warning badge-soft'}">
					{user.Discord_id ? 'Discord' : 'Guest'}
				</span>
			{/if}
		</h1>
		<form method="dialog">
			<button class="btn btn-ghost btn-sm btn-square -mr-2" aria-label="Close"><Icon name="close" /></button>
		</form>
	</div>

	{#if !user}
		<div class="flex flex-col gap-3" hidden={step !== 'start'}>
			{#if discord}
				<!-- svelte-ignore a11y_autofocus -->
				<a
					href="/auth/discord?next={encodeURIComponent(next)}"
					class="btn border-[#5865F2] bg-[#5865F2] text-white hover:bg-[#4752c4]"
					data-sveltekit-reload
					autofocus
				>
					<svg aria-hidden="true" viewBox="0 0 24 24" class="size-5 fill-current">
						<path d="M20.3 4.4A19.8 19.8 0 0 0 15.4 3l-.6 1.3a18.4 18.4 0 0 0-5.5 0L8.6 3a19.7 19.7 0 0 0-4.9 1.5C.6 9.1-.3 13.6.1 18.1a19.9 19.9 0 0 0 6 3l1.3-2a12.9 12.9 0 0 1-2-1l.5-.4a14.2 14.2 0 0 0 12.2 0l.5.4c-.6.4-1.3.7-2 1l1.3 2a19.8 19.8 0 0 0 6-3c.5-5.2-.9-9.7-3.6-13.7ZM8 15.3c-1.2 0-2.2-1.1-2.2-2.4S6.8 10.5 8 10.5s2.2 1.1 2.2 2.4-1 2.4-2.2 2.4Zm8 0c-1.2 0-2.2-1.1-2.2-2.4s1-2.4 2.2-2.4 2.2 1.1 2.2 2.4-1 2.4-2.2 2.4Z" />
					</svg>
					Continue with Discord
				</a>
				{#if discordError}
					<div role="alert" class="alert alert-error alert-soft py-2 text-sm">Discord login didn't work. Try again, or log in as a guest.</div>
				{/if}
			{/if}
			<!-- svelte-ignore a11y_autofocus -->
			<button type="button" class="btn gap-2" data-step-start onclick={() => go('account')} autofocus={!discord}>
				<Icon name="person" class="size-5" />Log in as guest
			</button>
		</div>
	{/if}

	{#if accountShown}
		<form
			hidden={step !== 'account'}
			method="POST"
			{action}
			aria-labelledby="account-title"
			class="flex flex-col gap-4"
			use:enhance={() => {
				sending = true;
				formError = null;
				return async ({ result }) => {
					sending = false;
					if (result.type === 'failure') formError = String(result.data?.error ?? 'Something went wrong.');
					else if (result.type === 'redirect') await goto(result.location, { replace: true, refreshAll: true });
					else if (result.type === 'success') {
						await refreshAll();
						dialog.close();
					} else if (result.type === 'error') formError = 'Something went wrong. Try again.';
				};
			}}
		>
			<AccountFields
				first={user?.First_name ?? signup?.first}
				last={user?.Last_name ?? signup?.last}
				initial={interests.map((i) => ({ code: i.Course_code, name: i.Name, type: i.Type }))}
				namesRequired={!!(user || signup)}
				autofocus={!!signup || !!error}
			/>
			{#if formError}<div role="alert" class="alert alert-error alert-soft py-2 text-sm">{formError}</div>{/if}
			<button class="btn btn-primary" disabled={sending}>
				{#if sending}<span class="loading loading-spinner loading-sm"></span>{/if}
				{user ? 'Save changes' : signup ? 'Create account' : 'Create guest account'}
			</button>
		</form>
	{/if}

	{#if user}
		<form
			method="POST"
			action="/logout"
			class="mt-2"
			use:enhance={() =>
				async ({ result }) => {
					if (result.type === 'redirect') await goto(result.location, { replace: true, refreshAll: true });
				}}
		>
			<button class="btn btn-ghost w-full gap-2 {user.Discord_id ? '' : 'text-error'}">
				<Icon name="logout" class="size-5" />{user.Discord_id ? 'Log out' : "Log out (guests can't log back in)"}
			</button>
		</form>
	{/if}
</dialog>

<style>
	.account-dialog {
		opacity: 0;
		transition-property: opacity, scale, display, overlay;
		transition-duration: 180ms;
		transition-timing-function: ease-out;
		transition-behavior: allow-discrete;
	}
	.account-dialog:modal {
		overscroll-behavior: contain;
	}
	.account-dialog[open] {
		opacity: 1;
		scale: 1;
	}
	@starting-style {
		.account-dialog[open] {
			opacity: 0;
		}
	}
	@media (prefers-reduced-motion: no-preference) {
		.account-dialog {
			scale: 0.96;
		}
		@starting-style {
			.account-dialog[open] {
				scale: 0.96;
			}
		}
	}
	.account-dialog::backdrop {
		overflow: hidden;
		overscroll-behavior: contain;
		background-color: rgb(31 27 20 / 0);
		backdrop-filter: blur(0);
		transition-property: background-color, backdrop-filter, display, overlay;
		transition-duration: 180ms;
		transition-behavior: allow-discrete;
	}
	.account-dialog[open]::backdrop {
		background-color: rgb(31 27 20 / 0.45);
		backdrop-filter: blur(2px);
	}
	@starting-style {
		.account-dialog[open]::backdrop {
			background-color: rgb(31 27 20 / 0);
			backdrop-filter: blur(0);
		}
	}
</style>
