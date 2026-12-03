import { array, defineBlock, group, richtext, text } from "@vexcms/core"

import { paragraph } from "~/lib/richTextNodes"

import { BLOCK_SLUG_FAQ } from "../constants"

export const faqBlock = defineBlock({
  slug: BLOCK_SLUG_FAQ,
  label: "FAQ",
  fields: {
    heading: text({
      label: "Heading",
      required: true,
      defaultValue: "Frequently Asked Questions",
    }),
    subheading: text({
      label: "Subheading",
      defaultValue:
        "Everything you need to know about VexCMS and building with Convex.",
    }),
    supportLink: text({
      label: "Support Link",
      defaultValue: "https://github.com/ianyimi/vex/issues",
      description: "URL to contact support page",
    }),
    items: array({
      label: "FAQ Items",
      required: true,
      items: group({
        label: "Question",
        fields: {
          question: text({ label: "Question", required: true }),
          answer: richtext({ label: "Answer", required: true }),
        },
      }),
      defaultValue: [
        {
          question: "What is VexCMS?",
          answer: [
            paragraph(
              "A headless CMS that runs inside your Convex backend. You define collections in TypeScript. VexCMS generates the Convex schema and types, exports typed read and write functions, and gives your team a real-time admin panel."
            ),
          ],
        },
        {
          question: "How is this different from other headless CMS platforms?",
          answer: [
            paragraph(
              "Most of them put a REST or GraphQL API in front of a database you configure and pay for separately. VexCMS has neither. Convex is the database and your schema is code. Every read is a live subscription, not a request."
            ),
          ],
        },
        {
          question: "Does it generate my queries?",
          answer: [
            paragraph(
              "No. vex dev generates the Convex schema, the TypeScript types, and the Zod validators. The read and write functions — find, get, create, update, remove — ship in the packages. You call them inside your own Convex functions, or through the local API from a server component. Your query layer stays yours."
            ),
          ],
        },
        {
          question: "Do I need to know Convex?",
          answer: [
            paragraph(
              "It helps, and it pays off. Everything you learn about Convex applies to your app, not to a CMS abstraction. Day to day, you write field definitions and the CLI does the rest."
            ),
          ],
        },
        {
          question: "Who builds VexCMS?",
          answer: [
            paragraph(
              "VexCMS is built and maintained by one developer, @ianyimi, in their free time. New issues are triaged within a week; how fast a fix lands depends on its severity and on sponsorship. Sponsorship pays for time on the free core: faster bug fixes first, then the free roadmap."
            ),
          ],
        },
      ],
    }),
  },
  admin: {
    icon: "CircleQuestionMark",
  },
})
