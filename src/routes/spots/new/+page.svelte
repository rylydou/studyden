<script lang="ts">
	import PageHeader from '#lib/components/PageHeader.svelte';
	import SpotForm from '#lib/components/SpotForm.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<PageHeader title="Add a study spot" back={{ href: data.initial.building ? `/?building=${encodeURIComponent(data.initial.building)}` : '/', label: 'Back' }} />

<SpotForm buildings={data.buildings} initial={data.initial} error={form?.error} submitLabel="Add spot" />
