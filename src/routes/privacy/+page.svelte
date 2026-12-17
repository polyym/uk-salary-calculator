<script lang="ts">
	import { SEO } from '#lib/components/index.ts';
	import {
		CONTACT_EMAIL,
		PRIVACY_UPDATED_DATE,
		REPOSITORY_URL,
		SITE_NAME,
		THEME_STORAGE_KEY
	} from '#lib/constants.ts';
</script>

<SEO
	title="Privacy: {SITE_NAME}"
	description="What this site does with your data: its own code sends the figures you enter nowhere. Adverts come from Google, which asks visitors in the UK, the EEA and Switzerland before it sets advertising cookies."
	path="/privacy"
/>

<h1>Privacy</h1>

<div class="prose">
	<p>
		Last updated: {PRIVACY_UPDATED_DATE}. This page may change, and the date says when it last did.
	</p>

	<h2>The figures you enter</h2>
	<p>
		Every figure is worked out in your browser, on your own device. The site's own code sends the
		salary, tax code and other details you enter nowhere, and does not store them.
	</p>
	<p>
		The file that Download as CSV saves is made in your browser as well, from the figures on the
		page. It goes to your own device and nowhere else.
	</p>
	<p>
		The home page and the calculators also run Google's advert script, described below. It is
		Google's code and not this site's, and it runs on the same page as the form.
	</p>

	<h2>Adverts</h2>
	<p>
		The home page and each calculator have one place for an advert from Google AdSense, which pays
		for the site. To fill it, those pages load a script from Google, so Google receives your IP
		address and details of your browser, as any web server does. The script then sends Google the
		address of the page you are on and the size of the place for the advert, and calls Google's ad
		traffic quality service, which looks for automated traffic. It may do so before you answer the
		message described next. This page loads nothing from Google.
	</p>
	<p>
		The first time you open one of those pages in the UK, the European Economic Area or Switzerland,
		a message from Google asks whether you agree to cookies for advertising. It has a Consent button
		and a Do not consent button, and Manage options for a choice by purpose.
	</p>
	<p>
		If you consent, Google and the advertising companies it works with store cookies and similar
		identifiers on your device and read them. They use them, with your IP address, to choose
		adverts, which can be based on your earlier visits to this site and to other sites, to limit how
		often you see an advert, to measure adverts and to detect fraud. The message names each company
		and links to its privacy policy, and
		<a href="https://support.google.com/adsense/answer/9012903">
			Google's list of its advertising partners
		</a>
		names them as well.
		<a href="https://policies.google.com/technologies/partner-sites">
			How Google uses information from sites that use its services
		</a> says what Google does with it.
	</p>
	<p>If you do not consent, no advert is shown and no advertising cookie is set.</p>
	<p>
		Outside those places Google shows no message, and its script may set the cookies below without
		asking.
	</p>

	<h2>Cookies and local storage</h2>
	<p>
		The site's own code sets no cookies. It keeps one entry in local storage, your theme choice,
		described below. Google's script sets these cookies for this site's address:
	</p>
	<ul>
		<li>FCCDCF: keeps your answer to the consent message. 13 months.</li>
		<li>FCNEC: Google's count of how the consent message is used. 365 days.</li>
		<li>__gads and __gpi: advertising and security. 13 months.</li>
		<li>__gpi_optout: advertising. 13 months.</li>
		<li>__eoi: security. 6 months.</li>
		<li>TESTCOOKIESENABLED: checks that your browser accepts cookies. 60 seconds.</li>
		<li>GED_PLAYLIST_ACTIVITY: advertising. Until you close your browser.</li>
	</ul>
	<p>And these for doubleclick.net, Google's advertising address:</p>
	<ul>
		<li>
			IDE, which Google's list also calls id: advertising and security. 13 months in the UK and the
			European Economic Area, 24 months elsewhere.
		</li>
		<li>test_cookie: checks that your browser accepts cookies. 15 minutes.</li>
		<li>DSID: ties adverts to a Google account you are signed in to. 2 weeks.</li>
	</ul>
	<p>
		Where the consent message is shown, every cookie here but FCCDCF and FCNEC is set only if you
		consent. The companies you agree to in the message may set cookies of their own.
		<a href="https://business.safety.google/adscookies/">
			Google's list of its advertising cookies
		</a> is the source for the lists above.
	</p>
	<p>
		Google's script also uses your browser's local storage for this site. In a check made in
		December 2026, with no consent given, it kept one entry there, google_auto_fc_cmp_setting, with
		the value [1].
	</p>

	<h2>Changing your mind</h2>
	<p>
		In the UK, the European Economic Area and Switzerland, press Cookie settings at the foot of the
		home page or of any calculator. The message opens again and you can change your answer. The
		button appears once Google's consent message is ready, and it is not on this page, because this
		page loads nothing from Google. If there is no button, your browser has blocked Google's script
		or Google has no message for where you are. You can also turn off personalised adverts from
		Google in its
		<a href="https://www.google.com/settings/ads">Ads Settings</a>, and from many other companies at
		<a href="https://www.aboutads.info/choices/">aboutads.info/choices</a>. Clearing this site's
		data in your browser removes your answer and the cookies set for this site.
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
		time. The figures you enter are not part of any of those requests. Netlify's
		<a href="https://www.netlify.com/privacy/">privacy statement</a> says how it handles data.
	</p>

	<h2>If you email</h2>
	<p>
		An email to <a href="mailto:{CONTACT_EMAIL}">{CONTACT_EMAIL}</a> gives polyym your address and what
		you write. polyym uses them only to answer you and to deal with what you raise, and keeps them no
		longer than that takes. The legal basis is polyym's legitimate interest in answering people who write
		to it. An email provider holds the mailbox. You can object to this use, or ask polyym to delete your
		messages, at any time.
	</p>
	<p>
		If you report a fault through GitHub instead, the issue is public and
		<a href="https://docs.github.com/site-policy/privacy-policies/github-general-privacy-statement">
			GitHub's privacy statement
		</a> applies.
	</p>

	<h2>Who is responsible, and your rights</h2>
	<p>
		polyym runs this site and decides how it uses personal data. Where the consent message is shown,
		the advertising cookies are used only with your consent, and you can withdraw it at any time.
		The site's own code keeps no record of its visitors, and the site has no accounts and no
		analytics of its own. Netlify, not polyym, keeps the logs described above. The legal basis for
		them is polyym's legitimate interest in running the site securely, and you can object to that
		use. Google gives polyym totals of how often adverts were shown and clicked. What the
		advertising cookies collect is held by Google and the companies named in the message, and
		<a href="https://policies.google.com/privacy">Google's privacy policy</a> says how to ask Google for
		a copy of your data, or to have it corrected or deleted. Google and Netlify are companies in the United
		States, and what they receive may be held there.
	</p>
	<p>
		You can ask polyym for a copy of any personal data it holds about you, to have it corrected or
		deleted, or to limit or object to its use, and you can complain to polyym about how your data is
		used: write to <a href="mailto:{CONTACT_EMAIL}">{CONTACT_EMAIL}</a>. If the answer does not
		satisfy you, you can complain to
		<a href="https://ico.org.uk/make-a-complaint/">the ICO</a>, the UK's data protection regulator.
	</p>

	<h2>Questions</h2>
	<p>
		The <a href={REPOSITORY_URL}>source code</a> is public, so what the site's own code does can be
		checked against it. Google's script is not part of it. To ask about privacy, see the
		<a href="/contact">Contact page</a>.
	</p>
</div>
