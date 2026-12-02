import { optionalText, text } from './forms';
import type { SpotInput } from './queries/spots';

export function readSpotForm(form: FormData): SpotInput {
	return {
		building: text(form, 'building'),
		room: optionalText(form, 'room'),
		x: Number(text(form, 'x') || NaN),
		y: Number(text(form, 'y') || NaN),
		amenities: form.getAll('amenity').map(String)
	};
}
