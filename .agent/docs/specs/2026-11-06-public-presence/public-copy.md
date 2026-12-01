# Public copy — VexCMS 0.1.0

> The single wording source for every public surface: docs, www (`apps/www/convex/seed.ts`),
> README, GitHub (community files, Sponsors, Discussions), npm, and U's launch kit.
> Quote these strings verbatim. Change them here first, then everywhere they appear.
> Never name a paid tier, a paid feature, a price, or a customer on a public surface.

## Paid-work line

Paid add-ons may come later, as separate packages. The core stays Apache-2.0, and nothing free becomes paid.

## Licence line

VexCMS is Apache-2.0 licensed.

## Roadmap — after 0.1.0

Intro: Everything below is free and lands in the Apache-2.0 core. It ships in this order.

1. **`vex init`** — One command adds VexCMS to an existing Next.js + Convex app. It never changes your existing Convex tables.
2. **Plugin launch** — The extension points 0.1.0 ships become a supported plugin API for collections, fields, hooks, access rules and admin views. It launches with a plugin marketplace and a free agent plugin.
3. **Form builder, SEO fields and localization** — Forms for site visitors with generated validation and stored submissions; meta title, description, Open Graph image, canonical URL and redirects; per-field locale values with locale-aware drafts.
4. **Brownfield adoption** — Add VexCMS to an existing Convex app table by table, without migrating the data it already holds. Until then, [adopt a table by hand](https://docs.vexcms.dev/guides/adopt-existing-tables/).
5. **Voted features** — Ordered by votes in the [roadmap vote](https://github.com/ianyimi/vex/discussions/97) on GitHub Discussions.
   - **Scheduled publishing** — Publish and unpublish at a set time, on Convex's scheduler.
   - **TanStack Start adapter** — The admin panel and the caching helpers on a second framework.
   - **Outbound webhooks** — Notify other services when content changes.
   - **API keys and team management** — Invite people, assign roles, and issue scoped keys for reading content from outside.

Not planned: `imageUrl` field — use `upload` with the media library, or a `url` field.

## Who builds this

VexCMS is built and maintained by one developer, [@ianyimi](https://github.com/ianyimi), in their free time. New issues are triaged within a week; how fast a fix lands depends on its severity and on sponsorship.

## Pull request response window

I give every pull request a first review within a week.

## Funding

Sponsorship pays for time on the free core: faster bug fixes first, then the free roadmap. Sponsor on [GitHub Sponsors](https://github.com/sponsors/ianyimi) (monthly or one-time), or [buy me a coffee](https://buymeacoffee.com/zaye). If your company relies on VexCMS, please sponsor.

## Founding members

Empty state (README `### Founding members`, until the first founding member): No founding members yet.

## Support channels

Questions and ideas go to [GitHub Discussions](https://github.com/ianyimi/vex/discussions). Bugs go to [issues](https://github.com/ianyimi/vex/issues/new/choose). Security reports go to [private vulnerability reporting](https://github.com/ianyimi/vex/security/advisories/new) or security@vexcms.dev — never a public issue.

## Contact

- hello@vexcms.dev — sponsorship, partnership and business enquiries, and Code of Conduct reports.
- security@vexcms.dev — security reports, when private vulnerability reporting isn't an option.
- support@vexcms.dev — terms, refunds and purchase support.
- business@vexcms.dev — founding members, including the public listing and opting out of it.
- agency@vexcms.dev — services inquiries.

## Follow

Release emails: one email per release, nothing else — [subscribe](https://buttondown.com/vexcms).

## Security response window

Reports are acknowledged within a week. Supported versions: the latest 0.1.x release.

## GitHub Sponsors

Bio: I build VexCMS, a type-safe headless CMS built on Convex, in my free time. Sponsorship funds the free core: faster bug fixes first, then the free roadmap. Paid add-ons may come later, as separate packages. The core stays Apache-2.0, and nothing free becomes paid.

| Tier | Monthly | Description (published text — immutable once published) |
|---|---|---|
| Supporter | $3 | Funds a little free-tier maintenance time every month. Thank you. |
| Backer | $10 | Helps keep bug-fix turnaround inside a week. |
| Sponsor | $50 | Your name in the Sponsors section of the VexCMS README. |
| Company sponsor | $250 | Your name and logo in the Sponsors section of the VexCMS README. |

Goal (monthly amount, set at step 8): When this goal is met, VexCMS gets <N> funded days a month of free-tier work: bug fixes first, then the next roadmap item.

## Footer

The canonical order of the www footer (`footers` doc `Main Footer`, block `main-footer`). Every seed edit inserts its entry at this position. Labels and hrefs are verbatim.

`links`:

| # | label | href | Inserted by |
|---|---|---|---|
| 1 | Features | `/features` | existing |
| 2 | Roadmap | `/roadmap` | existing |
| 3 | Docs | `https://docs.vexcms.dev` | existing |
| 4 | Quickstart | `https://docs.vexcms.dev/guides/quickstart/` | existing |
| 5 | Admin | `/admin` | existing (relabelled by the developer, 2026-11-29) |
| 6 | Discussions | `https://github.com/ianyimi/vex/discussions` | public-presence step 10 |
| 7 | Newsletter | `https://buttondown.com/vexcms` | public-presence step 10 (relabelled by the developer, 2026-11-29) |
| 8 | Sponsor | `https://github.com/sponsors/ianyimi` | public-presence step 10 |
| 9 | Buy Me a Coffee | `https://buymeacoffee.com/zaye` | public-presence step 10 |
| 10 | Brand | `/brand` | public-presence step 13 |
| 11 | npm | `https://www.npmjs.com/package/@vexcms/core` | existing |
| 12 | Licence | `https://github.com/ianyimi/vex/blob/master/LICENSE` | existing |
| 13 | Terms | `/terms` | legal-pages step 5 |
| 14 | Refunds | `/refunds` | legal-pages step 5 |
| 15 | Privacy | `/privacy` | launch-infrastructure step 13 |
| 16 | Accessibility | `/accessibility` | quality-pass step 11 |
| 17 | Founding | `/founding` | legal-pages step 5 |
| 18 | Services | `/services` | legal-pages step 5 |
| 19 | Convex | `https://convex.dev` | existing |

`socialLinks`:

| # | platform | href | icon | Inserted by |
|---|---|---|---|---|
| 1 | GitHub | `https://github.com/ianyimi/vex` | `Github` | existing |
| 2 | GitHub Sponsors | `https://github.com/sponsors/ianyimi` | `Heart` | public-presence step 10 |

## Privacy contact

Questions about privacy or this notice: hello@vexcms.dev.

## Accessibility contact

Questions about accessibility or this page: hello@vexcms.dev.

## Release emails privacy entry

If you subscribe, your email address is stored by Buttondown, which runs the list and sends one email per release. Legal basis: your consent, which you withdraw by unsubscribing. Buttondown's privacy policy: https://buttondown.com/legal/privacy

## Canonical URLs

- Announcement: https://vexcms.dev/posts/vexcms-0-1-0 (title: "VexCMS 0.1.0"; a draft until D1)
- Brand kit: https://vexcms.dev/brand
- Roadmap: https://docs.vexcms.dev/roadmap/
- Comparison: https://docs.vexcms.dev/compare/
