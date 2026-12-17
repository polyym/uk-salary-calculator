// Google's consent message, which its advert script delivers. Google supports one way to reach
// the message's API: an entry in the queue at window.googlefc.callbackQueue, under a key that
// says when to run it (developers.google.com/funding-choices/fc-api-docs)

/**
 * Calls a function once Google's consent API is ready, which is when its message can be opened
 * again, or at once if the API is ready already. It can be called before Google's script has
 * loaded. Where the script never loads, as on a page without adverts or in a browser that blocks
 * it, the function is never called.
 */
export function onConsentApiReady(callback: () => void): void {
	const consentApi = (window.googlefc ??= {});
	(consentApi.callbackQueue ??= []).push({ CONSENT_API_READY: callback });
}

/**
 * Opens Google's consent message again, so that a visitor can change their answer. Called before
 * the API is ready, it opens the message when the API becomes ready.
 */
export function reopenConsentMessage(): void {
	onConsentApiReady(() => {
		window.googlefc?.showRevocationMessage?.();
	});
}
