# OrangeStories Reader

Static reader website built from the supplied OrangeStories reader starter and connected to the existing OrangeStories Supabase CMS.

## Architecture
- Hosting: GitHub Pages, repository `Orange030901/WebOrangeStories`.
- Content source: existing Supabase project `lwrvjzaichaowsfhdnma`.
- Tables: `public.posts`, `public.post_chapters`, and `public.categories`.
- Public browser access uses the Supabase publishable key only. Never put a Supabase secret or service_role key in this repository.
- Only rows with `status = 'published'` are fetched. Chapter-based stories show only published chapter rows.
- The database RLS policies remain the source of truth; draft/trash rows are not exposed to anonymous readers.

## Deploy
1. In GitHub open Settings → Pages.
2. Select Deploy from a branch, branch `main`, folder `/(root)`, then Save.
3. Wait for the Pages deployment and open https://orange030901.github.io/WebOrangeStories/.
4. The CMS remains at its own address; publish a story in CMS and it will appear on the reader website without copying content.

## CMS publishing workflow
1. Create/save a parent story in the CMS.
2. For chapter-based stories, add chapters and set each chapter status to Published.
3. Set the parent story status to Published.
4. Check the public reader URL. The public reader does not display drafts or trash.

## Current data status
At the time of integration, the connected Supabase project contained two parent posts and both were in Trash; there were no chapter rows or categories. Therefore the public reader initially displays an empty-state message until you publish a story.

## Security and limitations
- Browser config contains only the public publishable key. RLS is enabled on content tables and public SELECT privileges/policies are required for published content.
- Reader bookmarks and theme preference are stored in local browser storage.
- The newsletter form is a placeholder and does not collect email addresses.
- This version does not implement accounts, paid subscriptions, payments, comments or analytics.
- Content HTML is sanitized with DOMPurify before being rendered.
- The public story view does not increment view counters; do not grant public UPDATE access just for view tracking. Add a narrow server-side RPC if view counts are needed.
- Update the Privacy Policy and Terms to match the actual business and legal requirements before monetization.
