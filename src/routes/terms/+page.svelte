<script lang="ts">
	import { SEO } from '#lib/components/index.ts';
	import { REPOSITORY_URL, SITE_NAME, TERMS_UPDATED_DATE } from '#lib/constants.ts';
</script>

<SEO
	title="Terms: {SITE_NAME}"
	description="The terms for using this site: its figures are estimates and not advice, what polyym is not responsible for, and what you may do with the site's text and code."
	path="/terms"
/>

<h1>Terms</h1>

<div class="prose">
	<p>Last updated: {TERMS_UPDATED_DATE}.</p>
	<p>
		{SITE_NAME} is a set of free calculators and guides for employees paid through PAYE, made and run
		by polyym. These terms apply when you use the site.
	</p>

	<h2>Estimates, not advice</h2>
	<p>
		The figures are estimates, worked out from the published rates and the details you enter. They
		are not tax, legal or financial advice, and a real payslip can differ. Check anything that
		matters with HMRC or a qualified adviser before you rely on it.
	</p>
	<p>
		polyym takes care over the figures, and <a href={REPOSITORY_URL}>the code and its tests</a> are public,
		but it does not promise that every figure is right or up to date, or that the site is always available.
	</p>

	<h2>Relying on the figures</h2>
	<p>
		The site is free and its figures are estimates, so polyym is not responsible for a loss that
		comes from relying on a figure without checking it, or from the site being unavailable.
	</p>

	<h2>Adverts and links</h2>
	<p>
		The adverts come from Google. polyym does not choose them or recommend what they advertise. It
		does not run the other sites this one links to, such as GOV.UK.
	</p>

	<h2>Text and code</h2>
	<p>
		The site's text and its own code belong to polyym. You may use the site, link to it and quote
		short passages with a link. The code is public to read on GitHub but has no licence, so ask
		before you copy or republish the site or its code.
	</p>

	<h2>Changes and the law</h2>
	<p>
		These terms may change. The date at the top says when they last did, and a change applies only
		to later visits.
	</p>
	<p>
		The law of England and Wales applies to these terms. If you live in Scotland or Northern
		Ireland, you can use the courts there, and you keep your consumer rights under the law there.
	</p>

	<h2>Contact</h2>
	<p>The <a href="/contact">Contact page</a> says how to ask about these terms.</p>
</div>
