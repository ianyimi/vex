import type { RichTextDocument } from "@vexcms/core"

import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@vexcms/react"

import { RichTextContent } from "~/components/RichTextContent"

/** One question and its richtext answer, as both FAQ-style blocks store them. */
export interface FaqAccordionItem {
  answer: RichTextDocument
  question: string
}

/**
 * The FAQ list: questions as rules (no radius, background or shadow, so it
 * reads the same in both themes), the first one open, answers held to a 68ch
 * measure.
 *
 * @param props.items - The questions, in display order.
 */
export function FaqAccordion(props: { items: FaqAccordionItem[] }) {
  return (
    <Accordion className="border-t border-border" defaultValue={["faq-0"]}>
      {props.items.map((faq, index) => (
        <AccordionItem className="border-b border-border" key={`${faq.question}-${index}`} value={`faq-${index}`}>
          <AccordionTrigger className="flex min-h-[52px] w-full items-start justify-between gap-6 py-[18px] text-left text-base font-medium text-foreground">
            {faq.question}
          </AccordionTrigger>
          <AccordionContent className="max-w-[68ch] pt-3 pb-[18px]">
            <RichTextContent className="text-[15px] leading-[1.65] text-muted-foreground" content={faq.answer} />
          </AccordionContent>
        </AccordionItem>
      ))}
    </Accordion>
  )
}
