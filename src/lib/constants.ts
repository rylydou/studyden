// Domains shared by the forms and the server (Phase 2, section 2.3), and how the UI shows them.
import type { IconName } from './components/Icon.svelte';

export const AMENITIES = ['Charging', 'TV', 'Whiteboard', 'Natural Light', 'Lab Equipment'] as const;
export type Amenity = (typeof AMENITIES)[number];

export const AMENITY_ICONS: Record<Amenity, IconName> = {
	Charging: 'battery-charging',
	TV: 'tv',
	Whiteboard: 'draw',
	'Natural Light': 'light-mode',
	'Lab Equipment': 'science'
};

export const NOISE_LABELS: Record<number, string> = { 1: 'Quiet', 2: 'Average', 3: 'Loud' };
export const NOISE_ICONS: Record<number, IconName> = { 1: 'volume-mute', 2: 'volume-down', 3: 'volume-up' };

export const MAP_WIDTH = 3750;
export const MAP_HEIGHT = 3500;

export type Tone = 'success' | 'warning' | 'error' | 'neutral';

/** Color for a spot or building, from the percent of recent reports marked busy. */
export function busyTone(busy: number | null): Tone {
	if (busy === null || busy === undefined) return 'neutral';
	if (busy < 40) return 'success';
	if (busy < 70) return 'warning';
	return 'error';
}

export const TONE_LABELS: Record<Tone, string> = {
	success: 'Usually not busy',
	warning: 'Sometimes busy',
	error: 'Usually busy',
	neutral: 'No recent reports'
};
