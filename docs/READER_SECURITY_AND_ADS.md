# OrangeStories Reader — operational notes

## Current integration
- Hosting: GitHub Pages from the repository root.
- Content: Supabase `public.posts`, `public.post_chapters`, and `public.categories`.
- Browser configuration contains the public Supabase publishable key only. Never add a service-role or secret key.
- The reader fetches only published parent posts and published chapters. Database RLS remains the security boundary.
- The reader records post/chapter views through `public.story_view_events`; it does not directly update counters from the browser.
- Display ad placements are currently loaded from enabled `public.ad_slots` rows managed by the CMS.

## Ad integration mismatch to resolve
The supplied StoryCore Ads Edition ZIP uses static AdSense and Google Ad Manager identifiers in `assets/supabase-config.js`. The current GitHub reader instead reads ad code from Supabase `ad_slots`, matching the CMS Ads page. These approaches are not interchangeable. Keep the deployed GitHub integration consistent with the CMS until both sides are migrated together.

Do not configure rewarded ads as a paid-content security boundary. The ZIP's browser-only chapter lock is a UI gate, not authorization: if chapter content is selected by the public browser client, a visitor can inspect the network response. Real protected chapters must be delivered through an Edge Function or another server-side authorization layer that verifies access before returning content.

## Before enabling live ads
- Replace all placeholder publisher / slot identifiers only after the publisher account is approved.
- Implement consent management where required and update the Privacy Policy and Terms.
- Test ad placement on desktop and mobile using test inventory.
- Verify that ad code is trusted and isolated, and never allow a public client to modify ad slots.

## Reader checks
- Confirm published stories and chapters appear after CMS publishing.
- Confirm drafts and trash remain unavailable to anonymous visitors.
- Test category filtering, search, pagination, chapter navigation, saved stories, theme, and responsive layout.
- Confirm each story/chapter view is counted once per browser session and retries do not inflate counts.
