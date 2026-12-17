import { describe, expect, it } from 'vitest';
import {
	articleStructuredData,
	calculatorStructuredData,
	websiteStructuredData
} from './structured-data.ts';

const SCRIPT_PATTERN = /^<script type="application\/ld\+json">(?<json>.*)<\/script>$/s;

/** Reads the data back out of a script element, as a search engine would. */
function readData(element: string): unknown {
	const json = SCRIPT_PATTERN.exec(element)?.groups?.json;
	if (json === undefined) {
		throw new Error('The element is not one JSON-LD script');
	}
	return JSON.parse(json);
}

describe('websiteStructuredData', () => {
	it('should name the site, its address and its language', () => {
		expect(readData(websiteStructuredData())).toEqual({
			'@context': 'https://schema.org',
			'@type': 'WebSite',
			name: 'UK salary calculator',
			alternateName: 'uksalarycalculator.tax',
			url: 'https://uksalarycalculator.tax/',
			inLanguage: 'en-GB'
		});
	});
});

describe('calculatorStructuredData', () => {
	it('should describe a free finance application that is part of the site', () => {
		const element = calculatorStructuredData({
			name: 'Hourly wage calculator',
			description: 'Pay after tax from an hourly rate.',
			path: '/hourly'
		});
		expect(readData(element)).toEqual({
			'@context': 'https://schema.org',
			'@type': 'WebApplication',
			name: 'Hourly wage calculator',
			description: 'Pay after tax from an hourly rate.',
			url: 'https://uksalarycalculator.tax/hourly',
			applicationCategory: 'FinanceApplication',
			operatingSystem: 'Any',
			browserRequirements: 'Requires JavaScript',
			isAccessibleForFree: true,
			offers: { '@type': 'Offer', price: '0', priceCurrency: 'GBP' },
			inLanguage: 'en-GB',
			isPartOf: {
				'@type': 'WebSite',
				name: 'UK salary calculator',
				url: 'https://uksalarycalculator.tax/'
			}
		});
	});

	it('should escape every < so that no value can end the script element', () => {
		const element = calculatorStructuredData({
			name: '</script><script>alert(1)</script>',
			description: 'a < b',
			path: '/hourly'
		});
		expect(element.match(/</g)).toHaveLength(2);
		expect(readData(element)).toMatchObject({
			name: '</script><script>alert(1)</script>',
			description: 'a < b'
		});
	});
});

describe('articleStructuredData', () => {
	it('should describe a free article by polyym that the site publishes', () => {
		const element = articleStructuredData({
			headline: 'What your tax code means',
			description: 'What the number and the letters stand for.',
			path: '/guides/tax-codes'
		});
		expect(readData(element)).toEqual({
			'@context': 'https://schema.org',
			'@type': 'Article',
			headline: 'What your tax code means',
			description: 'What the number and the letters stand for.',
			url: 'https://uksalarycalculator.tax/guides/tax-codes',
			mainEntityOfPage: 'https://uksalarycalculator.tax/guides/tax-codes',
			isAccessibleForFree: true,
			inLanguage: 'en-GB',
			author: { '@type': 'Person', name: 'polyym', url: 'https://uksalarycalculator.tax/about' },
			publisher: {
				'@type': 'Organization',
				name: 'UK salary calculator',
				url: 'https://uksalarycalculator.tax/'
			},
			isPartOf: {
				'@type': 'WebSite',
				name: 'UK salary calculator',
				url: 'https://uksalarycalculator.tax/'
			}
		});
	});
});
