<script lang="ts">
	import { SEO } from '#lib/components/index.ts';
	import { REPOSITORY_URL, SITE_NAME, THEME_STORAGE_KEY } from '#lib/constants.ts';
</script>

<SEO
	title="Privacy: {SITE_NAME}"
	description="What this site does with your data: the figures you enter stay in your browser. No cookies and no analytics."
	path="/privacy"
/>

<h1>Privacy</h1>

<div class="prose">
	<h2>The figures you enter</h2>
	<p>
		Every figure is worked out in your browser, on your own device. The salary, tax code and other
		details you enter are sent nowhere, and the site does not store them.
	</p>
	<p>
		The file that Download as CSV saves is made in your browser as well, from the figures on the
		page. It goes to your own device and nowhere else.
	</p>

	<h2>Cookies and analytics</h2>
	<p>
		The site sets no cookies. It has no analytics, and it loads nothing from any other site: the
		pages, the font and the scripts all come from this address.
	</p>

	<h2>Adverts</h2>
	<p>
		The site has applied to show adverts from Google AdSense, to pay for its running. None is shown
		yet, and no page loads anything from Google. Each page carries the site's AdSense account number
		as a line of text, and the site serves a file at /ads.txt with the same number, so that Google
		can confirm who owns the site. Before the first advert is shown, this page will say what
		changes, and you will be asked before any advertising cookie is set.
	</p>

	<h2>Your theme choice</h2>
	<p>
		When you choose System, Light or Dark with the theme switch, your browser keeps that choice in
		its local storage for this site, under the name "{THEME_STORAGE_KEY}", so that the next visit
		looks the same. It holds only that one word, it stays on your device, and clearing this site's
		data in your browser removes it.
	</p>

	<h2>Hosting</h2>
	<p>
		Netlify hosts the site and serves its files. Like any web host, it receives each request your
		browser makes for a page. Netlify's documentation lists what its
		<a href="https://docs.netlify.com/manage/monitoring/log-drains/">traffic logs</a> record for a
		request, which includes the IP address, the browser's user agent, the address asked for and the
		time. The figures you enter are not part of any request. Netlify's
		<a href="https://www.netlify.com/privacy/">privacy statement</a> says how it handles data.
	</p>

	<h2>Questions</h2>
	<p>
		The <a href={REPOSITORY_URL}>source code</a> is public, so each statement here can be checked
		against it. To ask about privacy, <a href="{REPOSITORY_URL}/issues">open an issue on GitHub</a>.
	</p>
</div>
