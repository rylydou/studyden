<script lang="ts">
	// Study spot picker: a combobox over the spots and buildings (searched in the browser).
	// "ellis 114" or "union open area" finds a spot; a building, or a building and a room number
	// that has no spot yet, offers a new spot there. Keys work as in CourseInput.
	import Icon from './Icon.svelte';
	import { spotName } from '#lib/format.ts';

	type Spot = { ID: number; Building: string; Room_number: string | null };
	type Building = { name: string; x: number; y: number };
	type Option = { kind: 'spot'; spot: Spot } | { kind: 'new'; building: Building; room: string | null };
	type Props = {
		spots: Spot[];
		buildings: Building[];
		onpick: (spot: Spot) => void;
		/** A new spot in `building`, with `room` if the search ended in one. */
		onplace: (building: Building, room: string | null) => void;
	};
	let { spots, buildings, onpick, onplace }: Props = $props();

	const uid = $props.id();
	const listId = `spots-${uid}`;
	let value = $state('');
	let active = $state(0);
	let focused = $state(false);

	const words = (s: string) => s.toLowerCase().split(/[\s,.]+/).filter(Boolean);
	const matches = (text: string, query: string[]) => {
		const hay = text.toLowerCase();
		return query.every((w) => hay.includes(w));
	};

	const options: Option[] = $derived.by(() => {
		const q = words(value);
		if (!q.length) return [];
		const found: Option[] = spots
			.filter((s) => matches(`${s.Building} ${s.Room_number ?? 'open area'}`, q))
			.slice(0, 8)
			.map((spot) => ({ kind: 'spot', spot }));
		// A last word with a digit that no spot matched is read as a room number.
		const last = q.at(-1)!;
		const room = /\d/.test(last) && q.length > 1 && !found.length ? last.slice(0, 10).toUpperCase() : null;
		const nameWords = room ? q.slice(0, -1) : q;
		for (const building of buildings.filter((b) => matches(b.name, nameWords)).slice(0, 4))
			found.push({ kind: 'new', building, room });
		return found;
	});
	const expanded = $derived(focused && options.length > 0);
	const noMatch = $derived(focused && value.trim() !== '' && !options.length);
	const label = (o: Option) =>
		o.kind === 'spot' ? (o.spot.Room_number ? spotName(o.spot) : `${o.spot.Building} (open area)`) : o.room ? `${o.building.name} ${o.room}` : o.building.name;

	function choose(o: Option | undefined) {
		if (!o) return;
		if (o.kind === 'spot') onpick(o.spot);
		else onplace(o.building, o.room);
		value = '';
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
			e.preventDefault();
			e.stopPropagation();
			value = '';
		}
	}
</script>

<div class="flex flex-col gap-1">
	<label class="input w-full">
		<Icon name="search" class="size-4.5 opacity-60" />
		<input
			bind:value
			type="text"
			role="combobox"
			aria-label="Search study spots"
			aria-autocomplete="list"
			aria-expanded={expanded}
			aria-controls={listId}
			aria-activedescendant={expanded ? `${listId}-${active}` : undefined}
			autocomplete="off"
			autocorrect="off"
			spellcheck="false"
			enterkeyhint="done"
			placeholder="Search by building or room"
			oninput={() => (active = 0)}
			{onkeydown}
			onfocus={() => (focused = true)}
			onblur={() => (focused = false)}
		/>
	</label>
	<ul id={listId} role="listbox" aria-label="Matching study spots" class="flex flex-col rounded-box border border-base-300 bg-base-100 p-1 shadow-sm" hidden={!expanded}>
		{#each options as o, i (o.kind === 'spot' ? `s${o.spot.ID}` : `b${o.building.name}`)}
			<!-- Keys are handled by the input (aria-activedescendant). Pressing an option keeps
			     focus in the input (pointerdown), then the click chooses it. -->
			<!-- svelte-ignore a11y_click_events_have_key_events -->
			<li
				id="{listId}-{i}"
				role="option"
				aria-selected={i === active}
				class="flex cursor-pointer items-center gap-2 rounded-field px-2 py-1.5 text-sm aria-selected:bg-primary/25"
				onpointerdown={(e) => e.preventDefault()}
				onpointermove={() => (active = i)}
				onclick={() => choose(o)}
			>
				<Icon name={o.kind === 'spot' ? 'pin-drop' : 'add-location'} class="size-4.5 shrink-0 {o.kind === 'spot' ? 'text-accent' : 'opacity-60'}" />
				<span class="truncate">{label(o)}</span>
				{#if o.kind === 'new'}<span class="ml-auto shrink-0 text-xs text-base-content/60">New spot</span>{/if}
			</li>
		{/each}
	</ul>
	{#if noMatch}<p class="px-1 text-xs text-base-content/60" role="status">No spots or buildings match "{value.trim()}".</p>{/if}
</div>
