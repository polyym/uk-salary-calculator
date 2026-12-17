// See https://svelte.dev/docs/kit/types#app.d.ts
// for information about these interfaces
declare global {
	namespace App {
		// interface Error {}
		// interface Locals {}
		// interface PageData {}
		// interface PageState {}
		// interface Platform {}
	}

	interface Window {
		/** The queue Google's advert script reads. Each entry asks it to fill one advert */
		adsbygoogle?: Record<string, never>[];
		/**
		 * Google's consent API (developers.google.com/funding-choices/fc-api-docs). Google's
		 * script adds the function; src/lib/consent.ts makes the queue where the script has
		 * not yet done so
		 */
		googlefc?: {
			callbackQueue?: { CONSENT_API_READY: () => void }[];
			showRevocationMessage?: () => void;
		};
	}
}

export {};
