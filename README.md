# OrangeStories Reader

Static reader website hosted on GitHub Pages and connected to the OrangeStories Supabase CMS.

## Architecture
- Hosting: GitHub Pages, repository root on `main`.
- Content source: Supabase project `lwrvjzaichaowsfhdnma`.
- Content tables: `public.posts`, `public.post_chapters`, and `public.categories`.
- Ads: enabled `public.ad_slots` rows managed by the CMS.
- Reader analytics: `public.story_view_events` records post/chapter views; a database trigger updates aggregate counters.
- Browser access uses only the public Supabase publishable key. Never commit a service-role key, secret key, password, or OpenAI API key.

## Publishing workflow
1. Create or edit a parent story in the CMS.
2. Add chapters where required and publish each chapter.
3. Publish the parent story.
4. Confirm the story appears at the public reader URL.

The reader only requests published parent posts and published chapter rows. Supabase RLS is the actual security boundary.

## Ads and access control
The current GitHub reader uses CMS-managed `public.ad_slots`. The separate StoryCore Ads Edition ZIP uses static AdSense / Google Ad Manager identifiers. Do not mix the two integrations without migrating the CMS and reader together.

A browser-only rewarded-ad chapter lock is not secure paywall access control if the browser can already select published chapter content. Protected chapter delivery requires a server-side Edge Function or equivalent authorization layer. See [docs/READER_SECURITY_AND_ADS.md](docs/READER_SECURITY_AND_ADS.md).

## Limitations
- Newsletter form is a placeholder and does not collect email addresses.
- Saved stories and theme preference are stored in local browser storage.
- Scheduled publishing must be implemented by a trusted server-side scheduler; GitHub Pages cannot run background jobs.
- Update Privacy Policy and Terms for actual analytics, advertising, consent, cookies, data retention, and business practices.


Source validation is run on pull requests before merge.
