<script lang="ts">
	// One shared tooltip for every element with a `data-tip` attribute. It's a popover, so
	// it renders in the top layer and is never clipped by a scrolling panel. Shown on hover
	// (after a short delay), keyboard focus, or a tap; hidden on Esc, scroll, or leaving.
	import { onMount, tick } from 'svelte';

	let el: HTMLDivElement | undefined = $state();
	let text = $state('');
	let target: HTMLElement | null = null;
	let addedDescribedBy = false;
	let timer: ReturnType<typeof setTimeout> | undefined;
	let lastHidden = 0;

	const isOpen = () => !!el?.matches(':is(:popover-open, .\\:popover-open)');

	async function show(t: HTMLElement) {
		clearTimeout(timer);
		if (target !== t) hide();
		target = t;
		text = t.dataset.tip ?? '';
		if (!text || !el) return;
		// Hint the text to screen readers unless the element already says the same thing.
		if (!t.hasAttribute('aria-describedby') && t.getAttribute('aria-label') !== text) {
			t.setAttribute('aria-describedby', el.id);
			addedDescribedBy = true;
		}
		if (!isOpen()) el.showPopover?.();
		await tick();
		place();
	}

	function place() {
		if (!el || !target) return;
		const r = target.getBoundingClientRect();
		const w = el.offsetWidth;
		const h = el.offsetHeight;
		const above = r.top - h - 8 >= 8;
		el.style.left = `${Math.min(Math.max(r.left + r.width / 2 - w / 2, 8), innerWidth - w - 8)}px`;
		el.style.top = `${above ? r.top - h - 8 : r.bottom + 8}px`;
	}

	function hide() {
		clearTimeout(timer);
		if (target && addedDescribedBy) target.removeAttribute('aria-describedby');
		addedDescribedBy = false;
		if (isOpen()) {
			el?.hidePopover?.();
			lastHidden = performance.now();
		}
		target = null;
	}

	const tipOf = (node: EventTarget | null) => (node instanceof Element ? node.closest<HTMLElement>('[data-tip]') : null);

	onMount(() => {
		const over = (e: PointerEvent) => {
			const t = tipOf(e.target);
			if (!t || t === target) return;
			if (e.pointerType === 'touch') return void show(t);
			clearTimeout(timer);
			// Moving straight from one tooltip to the next shows it at once.
			const delay = isOpen() || performance.now() - lastHidden < 300 ? 0 : 350;
			timer = setTimeout(() => show(t), delay);
		};
		const out = (e: PointerEvent) => {
			const t = tipOf(e.target);
			const to = e.relatedTarget instanceof Node ? e.relatedTarget : null;
			// Staying inside the element, or moving onto the tooltip itself (WCAG 1.4.13: hoverable).
			if (!t || (to && (t.contains(to) || el?.contains(to)))) return;
			if (e.pointerType === 'touch') return;
			if (t === target) hide();
			else clearTimeout(timer);
		};
		const leaveTip = (e: PointerEvent) => {
			if (!(e.relatedTarget instanceof Node && target?.contains(e.relatedTarget))) hide();
		};
		el?.addEventListener('pointerleave', leaveTip);
		const down = (e: PointerEvent) => {
			if (el?.contains(e.target as Node)) return;
			if (e.pointerType !== 'touch' || tipOf(e.target) !== target) hide();
		};
		const focusIn = (e: FocusEvent) => {
			const t = tipOf(e.target);
			if (t && (e.target as Element).matches(':focus-visible')) show(t);
		};
		const focusOut = (e: FocusEvent) => tipOf(e.target) === target && hide();
		const key = (e: KeyboardEvent) => e.key === 'Escape' && hide();
		const scroll = () => target && hide();

		document.addEventListener('pointerover', over);
		document.addEventListener('pointerout', out);
		document.addEventListener('pointerdown', down, true);
		document.addEventListener('focusin', focusIn);
		document.addEventListener('focusout', focusOut);
		document.addEventListener('keydown', key);
		document.addEventListener('scroll', scroll, true);
		return () => {
			hide();
			el?.removeEventListener('pointerleave', leaveTip);
			document.removeEventListener('pointerover', over);
			document.removeEventListener('pointerout', out);
			document.removeEventListener('pointerdown', down, true);
			document.removeEventListener('focusin', focusIn);
			document.removeEventListener('focusout', focusOut);
			document.removeEventListener('keydown', key);
			document.removeEventListener('scroll', scroll, true);
		};
	});
</script>

<div bind:this={el} id="app-tooltip" popover="manual" role="tooltip" class="app-tooltip">{text}</div>

<style>
	.app-tooltip {
		position: fixed;
		inset: auto;
		margin: 0;
		max-width: 16rem;
		padding: 0.3rem 0.6rem;
		border: 0;
		border-radius: var(--radius-field);
		background: var(--color-neutral);
		color: var(--color-neutral-content);
		font-size: 0.8125rem;
		line-height: 1.3;
		box-shadow: 0 4px 14px rgb(0 0 0 / 0.18);
		opacity: 0;
		transition-property: opacity, display, overlay;
		transition-duration: 120ms;
		transition-timing-function: ease-out;
		transition-behavior: allow-discrete;
	}
	.app-tooltip:is(:popover-open, :global(.\:popover-open)) {
		opacity: 1;
	}
	@starting-style {
		.app-tooltip:popover-open {
			opacity: 0;
		}
	}
</style>
