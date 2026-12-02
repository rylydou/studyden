<script lang="ts">
	// The name and course fields of an account (Functions 4 and 5), in the account dialog
	// both when creating an account and when editing it. The courses post as parallel
	// `course` and `type` fields.
	import CourseInput from './CourseInput.svelte';
	import Icon from './Icon.svelte';

	type Row = { code: string; name: string; type: 'student' | 'tutor' };
	type Props = {
		first?: string;
		last?: string;
		initial?: Row[];
		/** Guests may leave their name blank. */
		namesRequired?: boolean;
		/** Focus the first name when the fields appear. */
		autofocus?: boolean;
	};
	let { first = '', last = '', initial = [], namesRequired = true, autofocus = false }: Props = $props();

	// svelte-ignore state_referenced_locally
	let rows: Row[] = $state(initial.map((r) => ({ ...r })));
</script>

<div class="grid grid-cols-2 gap-3">
	<label class="floating-label">
		<span>First name</span>
		<!-- svelte-ignore a11y_autofocus -->
		<input
			name="first_name"
			class="input w-full"
			required={namesRequired}
			maxlength="50"
			value={first}
			placeholder="First name"
			autocomplete="given-name"
			enterkeyhint="next"
			{autofocus}
		/>
	</label>
	<label class="floating-label">
		<span>Last name</span>
		<input
			name="last_name"
			class="input w-full"
			required={namesRequired}
			maxlength="50"
			value={last}
			placeholder="Last name"
			autocomplete="family-name"
			enterkeyhint="next"
		/>
	</label>
</div>

<!-- min-w-0: a fieldset is at least as wide as its content, so long course names would widen it. -->
<fieldset class="flex min-w-0 flex-col gap-2">
	<legend class="mb-2 font-medium">Courses you study or tutor</legend>
	{#each rows as row, i (row.code)}
		<div class="flex items-center gap-2 rounded-box border border-base-300 p-2">
			<input type="hidden" name="course" value={row.code} />
			<div class="min-w-0 flex-1">
				<div class="font-mono text-sm">{row.code}</div>
				<div class="truncate text-xs text-base-content/60">{row.name}</div>
			</div>
			<select name="type" class="select select-sm w-28" bind:value={row.type} aria-label="{row.code}: student or tutor">
				<option value="student">Student</option>
				<option value="tutor">Tutor</option>
			</select>
			<button type="button" class="btn btn-ghost btn-sm btn-square" aria-label="Remove {row.code}" onclick={() => rows.splice(i, 1)}>
				<Icon name="close" class="size-4.5" />
			</button>
		</div>
	{/each}
	<CourseInput exclude={rows.map((r) => r.code)} onadd={(c) => rows.push({ code: c.Code, name: c.Name, type: 'student' })} />
</fieldset>
