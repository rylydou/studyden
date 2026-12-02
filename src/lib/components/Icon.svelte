<script lang="ts" module>
	// Material Symbols (rounded), compiled to inline SVG at build time by unplugin-icons.
	import AddLocation from '~icons/material-symbols/add-location-alt-rounded';
	import Add from '~icons/material-symbols/add-rounded';
	import BatteryCharging from '~icons/material-symbols/battery-charging-full-rounded';
	import ArrowBack from '~icons/material-symbols/arrow-back-rounded';
	import CalendarAdd from '~icons/material-symbols/calendar-add-on-rounded';
	import Check from '~icons/material-symbols/check-rounded';
	import ChevronLeft from '~icons/material-symbols/chevron-left-rounded';
	import ChevronRight from '~icons/material-symbols/chevron-right-rounded';
	import Close from '~icons/material-symbols/close-rounded';
	import Domain from '~icons/material-symbols/domain-rounded';
	import Draw from '~icons/material-symbols/draw-rounded';
	import Edit from '~icons/material-symbols/edit-rounded';
	import Event from '~icons/material-symbols/event-rounded';
	import EventAvailable from '~icons/material-symbols/event-available-rounded';
	import EventSeat from '~icons/material-symbols/event-seat-rounded';
	import FitScreen from '~icons/material-symbols/fit-screen-rounded';
	import Groups from '~icons/material-symbols/groups-rounded';
	import History from '~icons/material-symbols/history-rounded';
	import Image from '~icons/material-symbols/image-rounded';
	import LightMode from '~icons/material-symbols/light-mode-rounded';
	import Login from '~icons/material-symbols/login-rounded';
	import Logout from '~icons/material-symbols/logout-rounded';
	import Map from '~icons/material-symbols/map-rounded';
	import Person from '~icons/material-symbols/person-rounded';
	import PinDrop from '~icons/material-symbols/pin-drop-rounded';
	import RateReview from '~icons/material-symbols/rate-review-rounded';
	import Remove from '~icons/material-symbols/remove-rounded';
	import School from '~icons/material-symbols/school-rounded';
	import Schedule from '~icons/material-symbols/schedule-rounded';
	import Science from '~icons/material-symbols/science-rounded';
	import Search from '~icons/material-symbols/search-rounded';
	import Tune from '~icons/material-symbols/tune-rounded';
	import Tv from '~icons/material-symbols/tv-rounded';
	import VolumeDown from '~icons/material-symbols/volume-down-rounded';
	import VolumeMute from '~icons/material-symbols/volume-mute-rounded';
	import VolumeUp from '~icons/material-symbols/volume-up-rounded';

	const ICONS = {
		'add-location': AddLocation,
		add: Add,
		'arrow-back': ArrowBack,
		'battery-charging': BatteryCharging,
		'calendar-add': CalendarAdd,
		check: Check,
		'chevron-left': ChevronLeft,
		'chevron-right': ChevronRight,
		close: Close,
		domain: Domain,
		draw: Draw,
		edit: Edit,
		event: Event,
		'event-available': EventAvailable,
		seat: EventSeat,
		'fit-screen': FitScreen,
		groups: Groups,
		history: History,
		image: Image,
		'light-mode': LightMode,
		login: Login,
		logout: Logout,
		map: Map,
		person: Person,
		'pin-drop': PinDrop,
		'rate-review': RateReview,
		remove: Remove,
		school: School,
		schedule: Schedule,
		science: Science,
		search: Search,
		tune: Tune,
		tv: Tv,
		'volume-down': VolumeDown,
		'volume-mute': VolumeMute,
		'volume-up': VolumeUp
	};
	export type IconName = keyof typeof ICONS;
</script>

<script lang="ts">
	type Props = { name: IconName; class?: string; label?: string };
	let { name, class: className = 'size-5', label }: Props = $props();
	const Component = $derived(ICONS[name]);
</script>

<Component class="shrink-0 {className}" aria-hidden={label ? undefined : 'true'} aria-label={label} role={label ? 'img' : undefined} />
