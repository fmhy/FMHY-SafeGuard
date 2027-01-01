# Changelog

## Unreleased

## v1.5.0 (01/01/2027)

🎉 Happy New Year! Thanks for using SafeGuard and helping us make it better. Here’s to a safer 2027!

#### **What's new**

- See FMHY Superstars separately from ordinary stars, and open a listing's guide section from the popup ([#103](https://github.com/fmhy/FMHY-SafeGuard/issues/103), [#104](https://github.com/fmhy/FMHY-SafeGuard/issues/104)). Stars are recommendations, not safety ratings.
- See streaming features, notes, public archive passwords and invite codes when the listing supplies them. Choose which details appear under **Popup Appearance**.
- NEW badges show FMHY's addition date when available. A separate notice indicates listings that disappeared from your local catalogue within the past 30 days. Removal alone does not mean a site is unsafe.
- Explore six settings sections with live previews, accessible theme controls, recommendation counts and translations in all seven supported languages.

#### **Fixes and performance**

- Search and filter personal domains, change their classification in place and resolve conflicting bulk edits before saving. Existing conflicts default to untrusted.
- Reuse unchanged guides, reduce catalogue memory use and render large domain lists in batches. Notes appear automatically from local storage. Notes refresh with the lists without sending site-specific requests to GitHub.

## v1.4.7 (12/06/2026)

#### **🐞 Bug Fixes**

- Fixed the Greasy Fork homepage showing "No data" after greasyfork.org redirects to a localized path such as `/en`. Localized homepages now share the listed homepage's status, while unlisted scripts and other Greasy Fork pages still need their own listing ([#105](https://github.com/fmhy/FMHY-SafeGuard/issues/105)).
- Fixed every Google Play app showing the star of an app listed on FMHY. Play listings now match only the app with the same `id`, regardless of language or region parameters, and unlisted apps and other store pages no longer inherit a listing's status. Google Play links are also no longer highlighted as safe in search results just because some apps are listed ([#107](https://github.com/fmhy/FMHY-SafeGuard/issues/107)).
  - The same fix covers other listings identified by a query parameter, including Google Custom Search engines, Steam Workshop items, Visual Studio Marketplace extensions, and forum threads.

#### **✅ Validation**

- Automated tests cover Greasy Fork locale homepages, Google Play app matching, and other listings identified by a query parameter. Checked against the live FMHY lists, each of the 168 Google Play listings matches only itself, and no listed URL lost its status.

## v1.4.6 (11/23/2026)

#### **🔧 Enhancements**

- Added a NEW badge for sites recently added to FMHY, styled like the grey NEW pill on fmhy.net. It appears beside the result title in search results (once per domain) and under the status in the popup. It is not a safety rating and never uses the safe-link color. Settings → Link Highlighting has a toggle to hide it.
  - The raw wiki files carry no "new" marker (fmhy.net computes it from Git history when the site is built), so SafeGuard compares each filterlist update with the previous one and records when each listing first appeared. Badges expire 7 days after that, matching fmhy.net. The first download after installing is treated as a baseline, so nothing is marked new on a fresh install. An update that adds an unusually large number of links at once, such as a newly tracked guide page, also resets the baseline instead of marking everything new.
- The Halloween theme now turns on automatically each October (October 1–31, local time) on the popup, settings, warning, and welcome pages. For the rest of the year these pages use the standard accents and do not load the Halloween stylesheet or icons.

#### **✅ Validation**

- Automated tests cover first-seen tracking, the fresh-install baseline, expiry, bulk-change resets, search-result and popup rendering, and the settings toggle. In a live Chromium run, SafeGuard's comparison flagged the same 100 resources that fmhy.net marked NEW, with no extras.

## v1.4.5 (10/02/2026)

#### **🐞 Bug Fixes**

- Excluded shared hosts (GitHub, GitLab, Rentry, and other path-scoped platforms) and hosting providers such as Neocities from the compact safe/unsafe domain indexes used for search-result highlighting. Path-aware popup, toolbar, and warning classification is unchanged.
- Corrected the README search-highlighting description so it no longer claims SERP highlighting covers potentially dangerous sites (those lists are never loaded by the content script).

#### **🔧 Enhancements**

- Restored a seasonal Halloween theme for October: purple-to-orange accents and subtle floating ghost, pumpkin, skull, and zombie icons on the popup, settings, warning, and welcome pages. Icons are bundled under `src/res/icons/halloween/` so extension pages do not depend on remote raw.githubusercontent.com assets. Accents adapt to light, dark, and AMOLED themes.

#### **✅ Validation**

- Automated tests, lint, source checks, and both browser builds cover compact-index shared-host exclusion (including legacy content-script fallback caches) and Neocities provider boundaries.


## v1.4.4 (09/21/2026)

#### **🐞 Bug Fixes**

- Fixed unlisted Neocities sites inheriting Neocities' safe or starred rating. Individually listed sites retain their own ratings, matching paths, and FMHY guide links. [#101](https://github.com/fmhy/FMHY-SafeGuard/issues/101).

#### **✅ Validation**

- All 110 automated tests, lint, source checks, and both browser builds pass. Regression tests cover Neocities site boundaries and popup/toolbar agreement in Chromium and Firefox.
- Passed Mozilla's compatibility checks for desktop Firefox 109+ and Android Firefox 120+.
- Passed six live-site popup checks in Chrome for Testing 153 and Firefox 147, covering Neocities itself, unlisted sites, individually listed safe and starred sites, and path-specific listings. Firefox's toolbar icons matched all six results.

## v1.4.3 (09/19/2026)

#### **🐞 Bug Fixes**

- Fixed repeated warnings after clicking "Proceed Anyway" on an unsafe website. Other pages on the same website now stay approved in that tab, including changes to query strings and fragments. [#100](https://github.com/fmhy/FMHY-SafeGuard/issues/100).
- Approvals survive background restarts and expire when the tab closes.
- Shared hosts keep separate approvals for each repository, script, or exact resource URL. Approving one GitHub repository does not suppress warnings for another.
- The Back button no longer reopens the warning page after proceeding.
- Restored Firefox for Android declarations in the manifest and AMO uploads. Updated Firefox's settings registration to support desktop Firefox 109+ and Android Firefox 120+. [#99](https://github.com/fmhy/FMHY-SafeGuard/issues/99).

#### **🔧 Enhancements**

- Added Mozilla compatibility checks to CI and Firefox uploads. Uploads stop if the checks report errors, incompatibilities, or missing Android declarations.

#### **✅ Validation**

- All 104 automated tests, lint, source checks, and both browser builds pass.
- Passed Mozilla's compatibility lint for desktop Firefox 109+ and Android Firefox 120+. Tests cover missing Android declarations, compatibility warnings, and startup when the context-menu API is unavailable. Android device testing has not been performed.
- Passed 10 browser checks in Chrome for Testing 153 and 9 in Firefox 147 using isolated profiles. Covered navigation, Back, separate tabs, multiple approved websites, tab closure, and GitHub repository boundaries. The Chrome checks include a service-worker restart.

## v1.4.2 (09/09/2026)

#### **🐞 Bug Fixes**
- Fixed toolbar icons failing to change in Chromium browsers after v1.4.1. Icon URLs now resolve from the extension root instead of the background worker's `js/` directory ([#98](https://github.com/fmhy/FMHY-SafeGuard/issues/98)).
- Added regression tests that resolve every toolbar icon against the actual background entry point and check that its image exists.

#### **✅ Validation**

- All 72 automated tests, lint, source checks, and both extension builds pass.
- Tested all seven toolbar statuses and navigation between starred and unlisted sites in Microsoft Edge 152 and Firefox 147. Confirmed Firefox's pinned toolbar displays the corresponding star and neutral icons.

#### **🔧 Enhancements**
- Updated GitHub Actions to `actions/checkout@v7`, `actions/setup-node@v7`, `actions/upload-artifact@v7`, `actions/download-artifact@v8`, `google-github-actions/auth@v3`, and `google-github-actions/setup-gcloud@v3`.
- Explicitly disabled automatic package-manager caching in the check and release workflows to preserve existing behavior after the setup-node upgrade.

## v1.4.1 (09/06/2026)

#### **🔧 Enhancements**
- Extracted 10 JavaScript modules for configuration, settings, resource matching, guide parsing, site metadata, fallback resources, catalogue updates, toolbar icons, link rendering, and shared page rendering.
- Unified popup and toolbar classification through the catalogue module.
- Moved 1,354 lines of page styles into four CSS files and removed the unused 340-line `notes-mapping.js` duplicate.
- Centralized Chromium and Firefox builds and added lint, syntax, asset-reference, and behavior checks to the development workflow.
- Reduced `src/js/background.js` from 1,945 to 258 lines (87%).
- Reduced `src/js/content.js` from 669 to 375 lines (44%).
- Reduced `src/pub/index.js` from 569 to 291 lines (49%).
- Reduced `src/pub/settings-page.js` from 470 to 201 lines (57%).
- Reduced `src/pub/warning-page.js` from 113 to 61 lines (46%).
- Compared source line counts against commit `158116b`, including comments and blank lines but excluding trailing blank lines and generated builds. Reductions include code moved into shared modules, not just deleted code.
- Verified all 70 behavior tests pass, covering both background entry points, catalogue updates, page rendering, settings, and dynamic content scripts.

#### **⚡ Performance**
- Concurrent refresh requests share one download operation; simultaneous requests for the same note share one fetch.
- Duplicate navigation events skip repeated checks for the same tab and resource URL.
- No controlled before-and-after runtime benchmark has been recorded; source line reductions do not measure package-size or speed improvements.

#### **🐞 Bug Fixes**
- Fixed Brave Search warning banners disappearing when result metadata classes change or metadata is absent; warnings fall back to placement beside the unsafe link ([#97](https://github.com/fmhy/FMHY-SafeGuard/issues/97)).
- Kept Brave warning banners independent of safe and unsafe link highlighting, including when both highlight options are disabled.
- Enabled Kagi search highlighting and unsafe-link warnings in both Chromium and Firefox manifests, including Kagi subdomains.
- Refreshes replace lists, indexes, counts, and timestamps together. Failed downloads or storage writes preserve the previous snapshot.

## v1.4.0 (07/17/2026)

#### **⚡ Performance**
- Indexed shared-host resources by hostname and first path segment, avoiding full candidate-list scans on sites such as GitHub and Rentry.
- Replaced Brave Search's 50 ms full-page polling loop with mutation-driven link processing and a single reusable observer.
- Reprocesses reused search-result links only when their destination changes.
- Fetches each FMHY guide once per refresh and derives safe, starred, and guide-location data from the same response.
- Stores compact safe and unsafe domain indexes so search pages no longer need to deserialize the full resource URL lists.
- Writes only missing default settings during startup and reads the update schedule in one storage operation.
- Removed a stale FMHY guide request that returned a permanent 404.

#### **🔒 Security**
- Replaced dynamic HTML assignments in popup notes, status messages, and translations with a shared allowlist sanitizer.
- Restricted note links and images to HTTP(S), added safe external-link attributes, and disabled image referrer leakage.

## v1.3.9 (07/17/2026)

#### **🐞 Bug Fixes**
- Prevented page loads from repeatedly scanning the full FMHY resource list, eliminating the v1.3.8 CPU spike.

## v1.3.8 (07/12/2026)

#### **🔧 Enhancements**
- Checked every changed tab URL immediately so status and toolbar icons update before page completion, with earlier warning redirects for unsafe sites.
- Preserved resource paths in popup status labels for Codeberg, Rentry, and other shared hosts.
- Removed trailing slashes from root-only popup labels.
- Matched Greasy Fork script redirects by their stable numeric script ID.
- Added missing FMHY passwords for SteamRIP, Watchott Live, Gnarly Repacks, and AlvRo.
- Corrected the RIPS invite code to `1hack` while keeping EE3 on `mpgh`.
- Replaced the branded popup icon with a neutral status icon when a site is not listed in FMHY.

#### **🐞 Bug Fixes**
- Required real URL and hostname boundaries when matching filter-list entries.
- Rendered unsafe reasons as text and safe links instead of injecting remote HTML.
- Parsed Markdown autolinks such as `<https://rentry.co/...>` as FMHY resources and mapped them to their guide sections.
- Kept toolbar icons aligned with path-specific unsafe classifications shown in the popup.
- Distinguished starred Ente Auth redirects as canonical `ente.com/auth` resources instead of the safe Ente homepage.
- Scoped Linktree classifications to individual profiles so unsafe resources cannot inherit the starred root status.
- Prevented toolbar icons from falling back to root-domain status on shared hosts.
- Restored starred GitHub Gists and GitLab Snippets alternatives.
- Scoped additional multi-tenant platforms by path, query, and fragment identifiers.
- Added path-aware unsafe reasons for repository and link-aggregator resources.
- Made starred and safe matching resource-aware so shared hosts and sibling repositories cannot inherit each other's status.

## v1.3.7 (07/10/2026)

#### **🚀 New Features**
- **`View Resources on FMHY`**
    - Added a localized **View on FMHY** link for recognized safe and starred resources.
    - Links open the exact FMHY guide section containing the matched resource.
    - The matching guide line is centered and highlighted using FMHY's native search-result styling.
    - Added automatic handling for FMHY's asynchronously rendered guide content.

#### **🔧 Enhancements**
- **`Improved Starred Resource Discovery`**
    - Starred guide lines now collect every bold resource instead of only the first URL.
    - FMHY guide locations are cached alongside site lists and rebuilt automatically when stale.
- **`Browser Test Builds`**
    - Added ready-to-load unpacked test folders for Chrome/Chromium and Firefox.

#### **🐞 Bug Fixes**
- **`Fixed Settings Refresh Crash`**
    - Fixed content-script processing stopping after settings changes due to reassignment of a constant link tracker.
- **`Fixed 4get Image Viewer Conflict`**
    - Replaced the generic processed-link class with an extension-owned data attribute to avoid site CSS and JavaScript collisions.
- **`Fixed Disabled Warning Page Setting`**
    - Warning redirects now read the same local `showWarning` setting saved by the options page.
- **`Fixed FMHY Section Anchors`**
    - Removed invalid leading hyphens from generated anchors such as `#-subreddit-discovery`.
    - Existing cached mappings with legacy anchors are detected and refreshed automatically.
- **`Fixed Delayed FMHY Result Highlighting`**
    - The FMHY helper now waits for the matching guide line to render, so highlighting appears without another extension interaction.

---

## v1.3.6 (03/26/2026)

#### **🚀 New Features**
- **`FMHY Backup Mirrors Support`**  
    - Added support for FMHY backup mirrors, including `fmhy.vercel.app` and `fmhy.pages.dev`.
- **`Kagi Search Link Highlighting`**  
    - Added support for highlighting FMHY-related links in Kagi search results.
- **`Extension Context Menu Shortcut to FMHY.net`**  
    - Added a right-click browser action shortcut (`Open FMHY.net`) for quick access to the FMHY homepage.

#### **🐞 Bug Fixes**
- **`Fixed Warning Page Redirect URL Handling`**  
    - Resolved warning page redirect issues caused by URL parameter mismatches.
- **`Fixed FMHY Note Link Formatting in Popup`**  
    - Corrected FMHY note link formatting in the popup for cleaner rendering.
- **`Fixed Website Link Visibility in Dark Mode`**  
    - Updated docs site content-link styling so links no longer blend into dark theme backgrounds.  
    - Added clearer underline/focus treatment for better readability and accessibility.

---

## v1.3.5 (02/03/2026)

#### **🚀 New Features**
- **`Domain Management`**  
    - Users can now add custom trusted/untrusted domains via Settings.  
    - User-defined domains take highest priority over FMHY filterlists.  
    - Domains in "Safe Domains" show green toolbar icon and skip warnings.  
    - Domains in "Unsafe Domains" show red toolbar icon and trigger warning page.  
    - Changes apply instantly without needing to reload the extension.  

---

## v1.3.4 (01/26/2026)

#### **🚀 New Features**
- **`Base64 Links Support`**  
    - Added support for 113 decoded Base64 links from rentry.co/FMHYB64.  
    - Scraped 48 additional URLs from pastebin links (actual site URLs behind the Base64 encoding).  
    - Starred sites (GenP, MAS, Myrient, MakeMKV, Firehawk52, Vadapav) now correctly show "starred" status.  
    - Other wiki-listed sites show "safe" status (Dyren Repacks, Jetbrains guide, etc.).  
    - Links stored as Base64 encoded in source code and decoded at runtime for obfuscation.  

#### **🐞 Bug Fixes**
- **`Fixed FMHY Sites Only Match Exact URLs`**  
    - FMHY-related sites now only match exact URLs from the filterlist, not entire domains.  
    - Fixes `rentry.co`, `reddit.com`, `bsky.app` incorrectly showing as "FMHY related".  
    - Only specific URLs like `rentry.co/FMHY` or `reddit.com/r/FREEMEDIAHECKYEAH` will match.  

---

## v1.3.3 (01/25/2026)

#### **🔧 Enhancements**
- **`Site Password Display`**  
    - Popup now shows passwords for sites that require them (CS.RIN, Online-Fix, Ova Games, G4U, ElEnemigos, TriahGames, Soft98).  
    - Password is displayed in a dedicated section with easy copy functionality.  
- **`Site Invite Code Display`**  
    - Popup now shows invite codes for sites that require them (EE3, RIPS).  
    - Invite code is displayed in a dedicated section with easy copy functionality.  

#### **🐞 Bug Fixes**
- **`Fixed Domain-Level Site Detection`**  
    - Sites in filterlists now correctly detected using domain-level matching.  
    - Added hostname extraction for unsafe, potentially unsafe, and FMHY sites.  
    - Fixes sites showing incorrect status when URL path didn't match exactly.  
- **`Fixed FMHY Note Image Rendering`**  
    - Images in FMHY Notes now render properly instead of showing raw URLs.  
    - Both markdown and HTML image formats are supported.  
- **`Fixed Subdomain Note Detection`**  
    - FMHY Notes now correctly display on site subdomains (forum.mobilism.org, chat.pollinations.ai, m.twitch.tv, etc.).  
    - Updated pattern matching for: 1337x, yts, audiobookbay, sanet, softarchive, mobilism, rgshows, twitch.tv, huggingface.co, pollinations.ai, 4pda.  
    - Added support for archive.is mirrors (archive.today, archive.ph, archive.fo, etc.).  

---

## v1.3.2 (01/25/2026)

#### **🔧 Enhancements**
- **`Clickable Links in FMHY Notes`**  
    - Raw URLs in FMHY Notes are now automatically converted to clickable links.  

---

## v1.3.1 (01/25/2026)

#### **🐞 Bug Fixes**
- **`Fixed Browser Page Display`**  
    - Fixed popup showing broken `$DOMAIN$` placeholder on browser internal pages (newtab, settings, etc.).  
    - Added proper handling for `chrome://`, `about:`, `edge://`, `brave://`, `opera://`, and `vivaldi://` URLs.  
- **`Fixed No Data Status Message`**  
    - Fixed "Unable to check site status" error message for unknown sites.  
    - Now correctly displays "No data available for [domain]" with the actual domain name.  

---

## v1.3.0 (01/25/2026)

#### **🚀 New Features**
- **`FMHY Notes Display`**  
    - The extension popup now shows relevant notes from the FMHY wiki when visiting mapped websites.  
- **`Live Note Fetching`**  
    - Notes are fetched from the official FMHY GitHub repository and cached for performance.  
- **`Comprehensive Domain Mapping`**  
    - 80+ domain mappings included (1337x, mobilism, yts, spicetify, movie-web, audiobookbay, etc.).  
- **`Pattern-Based Matching`**  
    - Support for sites with multiple TLDs (e.g., `yts.mx`, `yts.rs`, `yts.lt` all show the same note).  
- **`Markdown Rendering`**  
    - Notes are rendered with support for links, lists, bold, italic, and code formatting.  
- **`AMOLED Theme`**  
    - Added pure black AMOLED theme option for OLED displays, matching fmhy.net's theme options.  
- **`Unsafe Site Reasons`**  
    - Warning page and popup now display the reason why a site is flagged as unsafe.  
    - Reasons are fetched from the FMHY Filterlist repository and include clickable evidence links.  
- **`Multi-Language Support (i18n)`**  
    - Added internationalization support for 7 languages: English, Spanish, Russian, German, Portuguese, French, and Japanese.  
    - All UI elements in popup, warning page, and settings page are now translatable.  
    - Extension automatically uses the browser's language preference.  
    - Manual language selector added to settings page for user override.  
- **`Welcome Page`**  
    - New welcome page opens automatically on first install.  
    - Guides users through pinning the extension, how it works, and customizing settings.  
    - Fully translated in all 7 supported languages.  
- **`Manual Filterlist Update`**  
    - Added "Update Now" button in settings to manually trigger filterlist updates.  

#### **🔧 Enhancements**
- **`Improved Message Handling`**  
    - Converted async message listener to Promise-based pattern for better cross-browser compatibility.  
- **`Better Popup Display`**  
    - Notes appear in a styled collapsible section below the site status.  
- **`Reason Display Styling`**  
    - Popup shows reasons in a dedicated container with alert-triangle icon matching the notes feature.  
    - Warning page displays reasons in a styled box with clickable links.  
- **`Updated Documentation Website`**  
    - Added Dark Reader support to prevent forced dark mode on docs site.  
    - Replaced emoji icons with Lucide SVG icons for consistent, professional look.  
    - Added new feature cards for Unsafe Site Reasons and FMHY Notes.  
    - Improved mobile responsiveness with hamburger menu navigation.  
    - Fixed blurry rendering on mobile devices.  

#### **🐞 Bug Fixes**
- **`Fixed Async Response Handling`**  
    - Resolved issue where async message listeners returned `Promise<false>` instead of keeping the channel open.  
- **`Fixed Markdown Formatting`**  
    - Popup markdown parser now properly removes duplicate headers and handles paragraphs correctly.  
- **`Fixed Update Frequency Setting`**  
    - Resolved issue where changing update frequency (Daily/Weekly/Monthly) wasn't being applied correctly.  
    - Background script now reads from the correct storage location.  
- **`Fixed Reason Not Displaying`**  
    - Resolved issue where unsafe site reasons were not being passed to the warning page.  
    - Added fallback to fetch reasons from URL if storage is empty.  

#### **🔍 Technical Details**
- **`New Files`**  
    - `notes-mapping.js` – Standalone reference file for domain-to-note mappings.  
- **`Modified Files`**  
    - `background.js` – Added notes mapping, fetch/cache logic, `getNoteForSite` message handler, and async `getReasonForDomain` function.  
    - `index.html` – Added note and reason display sections with CSS styling.  
    - `index.js` – Added markdown parser, note fetching logic, and reason display with clickable links.  
    - `warning-page.html` – Added CSS for clickable links in reason text.  
    - `warning-page.js` – Added URL-to-link conversion for reason display.
