<script lang="ts">
	import { SEO } from '#lib/components/index.ts';
	import { CONTACT_EMAIL, REPOSITORY_URL, SITE_AUTHOR, SITE_NAME } from '#lib/constants.ts';
</script>

<SEO
	title="Contact: {SITE_NAME}"
	description="How to ask a question about this site or about privacy, and how to report a figure that looks wrong or a page that does not work."
	path="/contact"
/>

<h1>Contact</h1>

<div class="prose">
	<p>{SITE_AUTHOR} makes and runs {SITE_NAME}.</p>

	<h2>Questions about the site or about privacy</h2>
	<p>Email <a href="mailto:{CONTACT_EMAIL}">{CONTACT_EMAIL}</a>.</p>

	<h2>A figure that looks wrong, or a page that does not work</h2>
	<p>
		Please <a href="{REPOSITORY_URL}/issues">open an issue on GitHub</a>. Say what you entered, what
		the page showed and what you expected. That makes the fault easier to find.
	</p>
	<p>
		An issue is public, and GitHub asks for an account to open one. If you have no account, email
		the address above.
	</p>

	<h2>Questions about your own tax</h2>
	<p>
		The site cannot look at your tax or advise on it. For that,
		<a href="https://www.gov.uk/contact-hmrc">contact HMRC</a>.
	</p>
</div>
