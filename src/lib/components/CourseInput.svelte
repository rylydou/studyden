<script lang="ts">
	// Course picker: a combobox over the server's fuzzy course search (/api/courses).
	// Typing lists the best matches with the top one active; the arrow keys move, and
	// Enter or a click adds the course.
	import Icon from './Icon.svelte';

	type Course = { Code: string; Name: string };
	type Props = {
		onadd: (course: Course) => void;
		/** Codes already chosen, left out of the results. */
		exclude?: string[];
		placeholder?: string;
	};
	let { onadd, exclude = [], placeholder = 'Add a course, e.g. CMP_SC 3380' }: Props = $props();

	const uid = $props.id();
	const listId = `courses-${uid}`;
	let input: HTMLInputElement;
	let value = $state('');
	let results = $state<Course[]>([]);
	let searched = $state(''); // the query `results` belong to
	let active = $state(0);
	let focused = $state(false);

	const options = $derived(results.filter((c) => !exclude.includes(c.Code)));
	const typing = $derived(focused && value.trim() !== '');
	const expanded = $derived(typing && options.length > 0);
	const noMatch = $derived(typing && searched === value.trim() && !options.length);

	let timer: ReturnType<typeof setTimeout> | undefined;
	let controller: AbortController | null = null;
	function search() {
		clearTimeout(timer);
		controller?.abort();
		const q = value.trim();
		if (!q) return void ((results = []), (searched = ''));
		timer = setTimeout(async () => {
			controller = new AbortController();
			try {
				const res = await fetch(`/api/courses?q=${encodeURIComponent(q)}`, { signal: controller.signal });
				if (!res.ok) return;
				results = await res.json();
				searched = q;
				active = 0;
			} catch {
				// Aborted by a newer search.
			}
		}, 120);
	}

	function choose(course: Course | undefined) {
		if (!course) return;
		onadd(course);
		value = '';
		results = [];
		searched = '';
		input.focus();
	}

	function onkeydown(e: KeyboardEvent) {
		const n = options.length;
		if (e.key === 'ArrowDown' && n) {
			e.preventDefault();
			active = (active + 1) % n;
		} else if (e.key === 'ArrowUp' && n) {
			e.preventDefault();
			active = (active - 1 + n) % n;
		} else if (e.key === 'Enter') {
			// Never submit the surrounding form from here; wait out IME composition.
			e.preventDefault();
			if (e.isComposing || e.keyCode === 229) return;
			choose(options[active]);
		} else if (e.key === 'Escape' && value) {
			// Clear the search instead of closing the dialog around it.
			e.preventDefault();
			e.stopPropagation();
			value = '';
			search();
		}
	}
</script>

<div class="flex flex-col gap-1">
	<label class="input w-full">
		<Icon name="search" class="size-4.5 opacity-60" />
		<input
			bind:this={input}
			bind:value
			type="text"
			role="combobox"
			aria-label="Add a course"
			aria-autocomplete="list"
			aria-expanded={expanded}
			aria-controls={listId}
			aria-activedescendant={expanded ? `${listId}-${active}` : undefined}
			autocomplete="off"
			autocapitalize="characters"
			spellcheck="false"
			enterkeyhint="done"
			{placeholder}
			oninput={search}
			{onkeydown}
			onfocus={() => (focused = true)}
			onblur={() => (focused = false)}
		/>
	</label>
	<ul id={listId} role="listbox" aria-label="Matching courses" class="flex flex-col rounded-box border border-base-300 bg-base-100 p-1 shadow-sm" hidden={!expanded}>
		{#each options as c, i (c.Code)}
			<!-- Keys are handled by the input (aria-activedescendant). Pressing an option keeps
			     focus in the input (pointerdown), then the click adds the course. -->
			<!-- svelte-ignore a11y_click_events_have_key_events -->
			<li
				id="{listId}-{i}"
				role="option"
				aria-selected={i === active}
				class="flex cursor-pointer items-baseline gap-2 rounded-field px-2 py-1.5 text-sm aria-selected:bg-primary/25"
				onpointerdown={(e) => e.preventDefault()}
				onpointermove={() => (active = i)}
				onclick={() => choose(c)}
			>
				<span class="shrink-0 font-mono">{c.Code}</span>
				<span class="truncate text-base-content/70">{c.Name}</span>
			</li>
		{/each}
	</ul>
	{#if noMatch}<p class="px-1 text-xs text-base-content/60" role="status">No courses match "{value.trim()}".</p>{/if}
</div>
