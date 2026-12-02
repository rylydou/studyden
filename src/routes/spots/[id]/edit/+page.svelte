<script lang="ts">
	import PageHeader from '#lib/components/PageHeader.svelte';
	import SpotForm from '#lib/components/SpotForm.svelte';
	import { spotName } from '#lib/format.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const s = $derived(data.spot);
</script>

<PageHeader title="Edit study spot" back={{ href: `/spots/${s.ID}`, label: spotName(s) }} />

{#key s.ID}
	<SpotForm
		buildings={data.buildings}
		initial={{ x: s.X, y: s.Y, building: s.Building, room: s.Room_number, amenities: s.Amenities?.split(',') ?? [] }}
		error={form?.error}
		submitLabel="Save changes"
	/>
{/key}
