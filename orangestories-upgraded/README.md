# OrangeStories — GitHub Pages starter

A responsive, static serial-fiction/blog template inspired by common story-blog patterns. It is independently written and uses original sample stories. No build step, backend, database or package installation is required.

## Included features
- Responsive home page and story cards
- Search, category filters and pagination
- Individual story reader with chapter navigation and table of contents
- Save-story bookmark (browser localStorage)
- Share link (native share where supported, clipboard fallback)
- Reader font-size controls and dark mode
- About, Contact, Privacy Policy, Terms and 404 pages
- SEO basics, canonical placeholder and ad placement placeholders

## Deploy to GitHub Pages
1. Create a new GitHub repository.
2. Extract this ZIP and upload **all files and folders** to the repository root.
3. Open **Settings → Pages**.
4. Under Build and deployment, choose **Deploy from a branch**, branch `main`, folder `/ (root)`, then Save.
5. Wait for the published URL. Replace the placeholder canonical URL in `index.html` with your real URL.

## Customize
- Edit `stories` in `assets/app.js` to add your own story objects.
- Each story has `id`, `title`, `category`, `date`, `read`, `symbol`, `color`, `excerpt` and `chapters`.
- Add more chapter objects to a story's `chapters` array. Each chapter has `title` and `text` (an array of paragraphs).
- Replace OrangeStories branding, contact email and policy text with accurate details for your site.
- Create your own favicon and social preview image if desired.

## AdSense readiness
This project only provides layout placeholders; it does **not** include an AdSense account, ad code, approval, consent-management platform or revenue guarantee.
- Apply to AdSense using a site you own and follow current Google publisher policies.
- Publish substantial, original, useful content and complete navigation/policy/contact pages. Avoid thin, repetitive or automatically generated pages.
- Do not click your own ads, encourage clicks, or place ads where they can be mistaken for navigation/download controls.
- Once approved, insert the ad code supplied by AdSense in the marked ad slots. Do not invent publisher IDs or ad-unit IDs.
- Check current consent/privacy obligations for the countries you serve. The sample privacy policy must be revised to match the actual trackers, ad partners, analytics and data practices.
- AdSense publisher accounts generally require the account holder to meet Google's age requirement; if you are under 18, a parent or legal guardian must handle the account in accordance with Google's rules.

## Important limitations
- GitHub Pages is static hosting. The newsletter form is a demo and does not collect or store emails. Connect a reputable form/email provider if you need subscriptions.
- Bookmarks and theme preference are stored only in the visitor's browser.
- The sample content is short demonstration content. Replace it with complete, original stories before applying for monetization.
- This is a starter template, not a copy of Storycore and not a guarantee of AdSense approval.


## OrangeStories unlock demo
The reader displays a blurred preview for the remaining chapter text. The Unlock button stores a demo unlock flag in the visitor's browser. This is only a front-end demonstration: it is not payment processing, access control or a secure paywall. For real paid access, connect a trusted membership/payment backend and validate entitlements server-side. Replace all sample stories, contact details and policy text before launch.
