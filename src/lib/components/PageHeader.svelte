<script lang="ts">
	import type { Snippet } from 'svelte';
	import Icon from './Icon.svelte';

	type Props = {
		title: string;
		subtitle?: string | null;
		back?: { href: string; label: string } | null;
		onback?: () => void;
		/** Buttons on the right of the title. */
		children?: Snippet;
	};
	let { title, subtitle = null, back = null, onback, children }: Props = $props();
</script>

<svelte:head><title>{title} · Mizzou Study Spots</title></svelte:head>

<header class="mb-4">
	{#if back}
		<a href={back.href} onclick={onback} class="btn btn-ghost btn-xs -ml-2 mb-1 gap-1 font-normal text-base-content/70">
			<Icon name="arrow-back" class="size-4" />{back.label}
		</a>
	{/if}
	<div class="flex items-start gap-2">
		<div class="min-w-0 flex-1">
			<h1 class="text-xl leading-tight font-bold">{title}</h1>
			{#if subtitle}<p class="mt-0.5 text-sm text-base-content/60">{subtitle}</p>{/if}
		</div>
		{@render children?.()}
	</div>
</header>
