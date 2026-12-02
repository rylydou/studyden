// Function 5: Update_account. The form is the account dialog (the layout loads the courses).
import { interests, requireUser, text, userFailure } from '#lib/server/forms.ts';
import { updateAccount } from '#lib/server/queries/users.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = (event) => {
	requireUser(event);
};

export const actions: Actions = {
	default: async (event) => {
		const user = requireUser(event);
		const form = await event.request.formData();
		try {
			await updateAccount(user.ID, text(form, 'first_name'), text(form, 'last_name'), interests(form));
		} catch (err) {
			return userFailure(err);
		}
		return { saved: true };
	}
};
