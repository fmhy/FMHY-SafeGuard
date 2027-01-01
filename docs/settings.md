# SafeGuard 1.5.0 settings

Open Settings from the extension popup. On small screens, use the section selector instead of the sidebar. Changes preview immediately. Select **Save Settings** to keep them.

## Overview

Check the last successful refresh and the next scheduled check. **Update Now** requests a refresh. The safety cards count catalogue entries, not sites you visited. Superstars are included in the starred total. The seven-day count can include additions observed locally.

![Overview](../assets/settings-150/overview.png)

## General

Choose a language, update frequency and theme. The header icon and General control the same preference. Press Escape to close the theme menu. System follows your device. Light, Dark and AMOLED override it.

## Protection

The warning page can interrupt navigation to an unsafe site. Turning it off does not remove toolbar or popup warnings. A potentially unsafe rating does not trigger the same interruption.

## Link Highlighting

Choose separate colors for trusted and untrusted results. Reset either color independently. Warning banners have a separate switch. The preview uses example links, not your search history.

## Popup Appearance

Switch between examples to preview optional details. You can hide NEW badges, guide sections, feature tags, notes, public passwords, invite codes or recent removals. Safety warnings and recommendations stay visible. The preview uses sample values. Notes appear automatically, even offline. Automatic and manual list updates also check for a single file containing all notes. Opening a popup never requests a note from GitHub. If an update fails, SafeGuard keeps the last valid copy or uses the bundled notes. Turn off notes to hide them and skip future checks until re-enabled.

![Popup controls and example listing](../assets/settings-150/popupAppearance.png)

## Domain Management

Enter a hostname such as `library.example` and pick its classification. A personal override can change a safety verdict, so only trust a domain you recognize. Change the rating in its row or remove the override to use the catalogue again.

Search covers the entire list, even before you select **Show more domains**. Bulk edit takes one domain per line. If the same domain appears in both lists, remove it from one before saving. Existing conflicts are treated as untrusted until resolved.

![Domain search and classification controls](../assets/settings-150/myDomains.png)
