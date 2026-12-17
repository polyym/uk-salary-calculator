import { afterEach, describe, expect, it, vi } from 'vitest';
import { onConsentApiReady, reopenConsentMessage } from './consent.ts';

afterEach(() => {
	vi.unstubAllGlobals();
});

describe('onConsentApiReady', () => {
	it("should make Google's queue where it is missing, and queue the callback as ready", () => {
		vi.stubGlobal('window', {});
		const callback = vi.fn();
		onConsentApiReady(callback);
		expect(window.googlefc?.callbackQueue).toEqual([{ CONSENT_API_READY: callback }]);
		expect(callback).not.toHaveBeenCalled();
	});

	it('should add to a queue that is already there', () => {
		const earlier = { CONSENT_API_READY: vi.fn() };
		const callbackQueue = [earlier];
		vi.stubGlobal('window', { googlefc: { callbackQueue } });
		const callback = vi.fn();
		onConsentApiReady(callback);
		expect(window.googlefc?.callbackQueue).toBe(callbackQueue);
		expect(callbackQueue).toEqual([earlier, { CONSENT_API_READY: callback }]);
	});
});

describe('reopenConsentMessage', () => {
	it("should queue a call to Google's function, on Google's object, under the ready key", () => {
		const callbackQueue: { CONSENT_API_READY: () => void }[] = [];
		const consentApi = { callbackQueue, showRevocationMessage: vi.fn() };
		vi.stubGlobal('window', { googlefc: consentApi });
		reopenConsentMessage();
		expect(callbackQueue).toHaveLength(1);
		expect(consentApi.showRevocationMessage).not.toHaveBeenCalled();

		// Google's queue runs the entry
		for (const entry of callbackQueue) {
			entry.CONSENT_API_READY();
		}
		expect(consentApi.showRevocationMessage).toHaveBeenCalledOnce();
		expect(consentApi.showRevocationMessage.mock.contexts).toEqual([consentApi]);
	});
});
