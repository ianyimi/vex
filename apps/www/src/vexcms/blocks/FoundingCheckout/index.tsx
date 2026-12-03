"use client"

import type { BlockComponentProps } from "@vexcms/react"
import type { FormEvent } from "react"

import { api } from "@convex/_generated/api"
import { openPaddleCheckout } from "@vexcms/paddle/client"
import {
  buildFoundingCheckoutData,
  isValidGithubUsername,
  LISTING_DISPLAY_NAME_MAX_LENGTH,
  normalizeGithubUsername,
} from "@vexcms/paddle/collections"
import { buttonVariants, cn } from "@vexcms/react"
import { useMutation, useQuery } from "convex/react"
import { ConvexError } from "convex/values"
import { LoaderCircle } from "lucide-react"
import { useEffect, useId, useRef, useState } from "react"

import type { FoundingCheckoutBlock } from "~/vex.types"

import { Container } from "~/components/Container"
import { FaqAccordion } from "~/components/FaqAccordion"
import { env } from "~/env.mjs"

export { foundingCheckoutBlock } from "./config"

type CheckoutPhase =
  | { collected: boolean; kind: "completed"; transactionId: string }
  | { kind: "error" }
  | { kind: "idle" }
  | { kind: "opening" }

interface DetailsState {
  consent: boolean
  displayName: string
  githubUsername: string
}

const EMPTY_DETAILS: DetailsState = { consent: false, displayName: "", githubUsername: "" }

const INPUT_CLASS =
  "h-10 w-full max-w-sm rounded-sm border border-input bg-background px-3 text-[15px] text-foreground outline-none focus-visible:border-ring focus-visible:focus-ring aria-invalid:border-destructive disabled:cursor-not-allowed disabled:opacity-50"

/**
 * The founding-member offer in the FAQ block's two-column layout: heading,
 * what a member gets, the optional details and the buy button on the left,
 * the questions on the right. The details (GitHub username, README listing)
 * are filled in before paying and travel with the checkout as Paddle
 * `customData`, so a buyer has nothing left to do afterwards. Paddle.js is
 * requested only when the buyer submits (or arrives on a Paddle payment link,
 * `?_ptxn=`), which keeps the privacy notice's promise. The sold-out and
 * unavailable notices take the form's place in the same grid cell, with the
 * form kept invisible underneath, so the column keeps its height whichever
 * state availability settles on. After `checkout.completed` the left column
 * becomes the success panel; a payment-link checkout, which carried no
 * details, offers them there.
 */
export default function FoundingCheckoutBlockRenderer({ block }: BlockComponentProps) {
  const fields = block as FoundingCheckoutBlock
  const availability = useQuery(api.founding.checkout.availability)
  const [phase, setPhase] = useState<CheckoutPhase>({ kind: "idle" })
  const form = useFoundingDetails()
  const collectedRef = useRef(false)
  const token = env.NEXT_PUBLIC_PADDLE_CLIENT_TOKEN
  const environment = env.NEXT_PUBLIC_PADDLE_ENV

  const handlers = {
    onClosed: () => setPhase((current) => (current.kind === "completed" ? current : { kind: "idle" })),
    onCompleted: (transactionId: string) => {
      const url = new URL(window.location.href)
      url.searchParams.delete("_ptxn")
      window.history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`)
      setPhase({ collected: collectedRef.current, kind: "completed", transactionId })
    },
    onError: () => setPhase({ kind: "error" }),
  }
  const theme = () => (document.documentElement.classList.contains("dark") ? "dark" : "light")

  useEffect(() => {
    const transactionId = new URLSearchParams(window.location.search).get("_ptxn")
    if (transactionId && token && environment) {
      collectedRef.current = false
      void openPaddleCheckout({ environment, handlers, theme: theme(), token, transactionId })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const configured = Boolean(token && environment)
  const unavailable = !configured || availability?.status === "unavailable"
  const soldOut = availability?.status === "soldOut"
  const closed = unavailable || soldOut
  const { details } = form

  function startCheckout(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!form.validate() || !token || !environment || availability?.status !== "open" || !availability.priceId) {
      return
    }
    const customData = buildFoundingCheckoutData({
      githubUsername: details.githubUsername,
      listingConsent: details.consent,
      listingName: details.displayName,
    })
    collectedRef.current = Object.keys(customData).length > 0
    setPhase({ kind: "opening" })
    void openPaddleCheckout({
      customData,
      environment,
      handlers,
      priceId: availability.priceId,
      theme: theme(),
      token,
    })
  }

  return (
    <section className="py-14 md:py-20 xl:py-28">
      <Container>
        <div className="grid gap-8 xl:grid-cols-[4fr_7fr] xl:items-start xl:gap-14">
          {phase.kind === "completed" ? (
            <FoundingSuccess collected={phase.collected} fields={fields} transactionId={phase.transactionId} />
          ) : (
            <div>
              <h2 className="text-[26px] leading-[1.18] font-bold tracking-[-0.025em] text-balance text-foreground md:text-3xl xl:text-4xl">
                {fields.heading}
              </h2>
              {fields.subheading ? (
                <p className="mt-4 text-[17px] leading-[1.6] text-pretty text-muted-foreground">{fields.subheading}</p>
              ) : null}
              <div className="mt-6 grid">
                <form
                  className={cn("col-start-1 row-start-1 flex flex-col items-start gap-5", closed && "invisible")}
                  inert={closed}
                  noValidate
                  onSubmit={startCheckout}
                >
                  <FoundingDetailsFields
                    details={details}
                    fields={fields}
                    onChange={form.update}
                    showGithubError={form.showGithubError}
                  />
                  <div className="flex flex-col items-start gap-3">
                    <button
                      aria-busy={phase.kind === "opening" || availability === undefined}
                      className={cn(buttonVariants({ size: "lg" }), "active:translate-y-px gap-2")}
                      disabled={
                        availability === undefined || phase.kind === "opening" || (details.consent && details.displayName.trim().length === 0)
                      }
                      type="submit"
                    >
                      {phase.kind === "opening" ? (
                        <LoaderCircle aria-hidden="true" className="size-4 shrink-0 animate-spin motion-reduce:animate-none" />
                      ) : null}
                      {fields.buttonLabel}
                    </button>
                    {fields.note ? <p className="text-sm text-pretty text-muted-foreground">{fields.note}</p> : null}
                  </div>
                </form>
                {closed ? (
                  <p className="col-start-1 row-start-1 text-[17px] leading-[1.6] font-medium text-foreground">
                    {soldOut ? fields.soldOutLabel : fields.unavailableLabel}
                  </p>
                ) : null}
              </div>
              <p className="mt-3 min-h-5 text-sm text-destructive" role="alert">
                {phase.kind === "error" ? fields.errorLabel : null}
              </p>
            </div>
          )}

          <FaqAccordion items={fields.items} />
        </div>
      </Container>
    </section>
  )
}

/**
 * The optional founding details: a GitHub username, and a README listing
 * under a display name. The name field is always shown, so ticking the
 * consent box enables it in place instead of moving the button.
 */
function FoundingDetailsFields(props: {
  details: DetailsState
  fields: FoundingCheckoutBlock
  onChange: (details: DetailsState) => void
  showGithubError: boolean
}) {
  const githubId = useId()
  const githubHintId = useId()
  const githubErrorId = useId()
  const consentId = useId()
  const nameId = useId()
  const { details, fields } = props

  return (
    <div className="flex w-full flex-col gap-4">
      <div className="flex flex-col gap-2">
        <label className="text-sm font-medium text-foreground" htmlFor={githubId}>
          {fields.githubUsernameLabel}
        </label>
        <input
          aria-describedby={props.showGithubError ? `${githubHintId} ${githubErrorId}` : githubHintId}
          aria-invalid={props.showGithubError || undefined}
          autoCapitalize="none"
          autoComplete="username"
          className={INPUT_CLASS}
          id={githubId}
          maxLength={60}
          onChange={(event) => props.onChange({ ...details, githubUsername: event.target.value })}
          spellCheck={false}
          value={details.githubUsername}
        />
        {fields.githubUsernameHint ? (
          <p className="text-sm text-pretty text-muted-foreground" id={githubHintId}>
            {fields.githubUsernameHint}
          </p>
        ) : null}
        {props.showGithubError ? (
          <p className="text-sm text-destructive" id={githubErrorId}>
            {fields.githubUsernameError}
          </p>
        ) : null}
      </div>
      <div className="flex items-start gap-2">
        <input
          checked={details.consent}
          className="mt-1 size-4 accent-primary"
          id={consentId}
          onChange={(event) => props.onChange({ ...details, consent: event.target.checked })}
          type="checkbox"
        />
        <label className="text-[15px] leading-[1.5] text-foreground" htmlFor={consentId}>
          {fields.consentLabel}
        </label>
      </div>
      <div className="flex flex-col gap-2">
        <label className={cn("text-sm font-medium text-foreground", !details.consent && "opacity-50")} htmlFor={nameId}>
          {fields.displayNameLabel}
        </label>
        <input
          autoComplete="nickname"
          className={INPUT_CLASS}
          disabled={!details.consent}
          id={nameId}
          maxLength={LISTING_DISPLAY_NAME_MAX_LENGTH}
          onChange={(event) => props.onChange({ ...details, displayName: event.target.value })}
          required={details.consent}
          value={details.displayName}
        />
      </div>
    </div>
  )
}

/**
 * The post-checkout panel: thanks, the receipt note, where the membership
 * stands and the GitHub username saved for it. When the checkout carried the
 * details (`collected`) it only reports; otherwise (a payment-link checkout)
 * it offers the same details form.
 */
function FoundingSuccess(props: { collected: boolean; fields: FoundingCheckoutBlock; transactionId: string }) {
  const membership = useQuery(api.founding.listing.status, { transactionId: props.transactionId })
  const saveDetails = useMutation(api.founding.listing.saveDetails)
  const form = useFoundingDetails()
  const [saved, setSaved] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<null | string>(null)
  const headingRef = useRef<HTMLHeadingElement>(null)

  useEffect(() => {
    headingRef.current?.focus()
  }, [])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!form.validate()) {
      return
    }
    setSubmitting(true)
    setError(null)
    try {
      await saveDetails({
        displayName: form.details.consent ? form.details.displayName : undefined,
        githubUsername: form.details.githubUsername,
        transactionId: props.transactionId,
      })
      setSaved(true)
    } catch (caught) {
      setError(caught instanceof ConvexError && typeof caught.data === "string" ? caught.data : props.fields.errorLabel)
    } finally {
      setSubmitting(false)
    }
  }

  const state = membership?.state
  const pending = state === undefined || state === "pending"
  const { details } = form
  const hasDetails = details.githubUsername.trim().length > 0 || (details.consent && details.displayName.trim().length > 0)
  const statusText =
    state === "overCap"
      ? props.fields.overCapBody
      : state === "listed"
        ? props.fields.listedBody
        : pending
          ? props.fields.pendingLabel
          : saved
            ? props.fields.savedBody
            : null

  return (
    <div className="flex flex-col gap-4 rounded-md border border-border bg-card p-6 md:p-8">
      <h2 className="text-2xl font-bold tracking-[-0.02em] text-foreground outline-none" ref={headingRef} tabIndex={-1}>
        {props.fields.successHeading}
      </h2>
      <p className="text-[17px] leading-[1.6] text-muted-foreground">{props.fields.successBody}</p>
      <div role="status">
        <p
          className={cn(
            "flex min-h-8 items-center gap-2 py-2 text-[15px] leading-[1.6]",
            pending ? "justify-center text-muted-foreground" : "text-foreground",
          )}
        >
          {pending ? <LoaderCircle aria-hidden="true" className="size-4 shrink-0 animate-spin motion-reduce:animate-none" /> : null}
          {statusText}
        </p>
        {membership?.githubUsername ? (
          <p className="mt-2 text-[15px] leading-[1.6] text-foreground">
            {props.fields.githubSavedLabel.replace("{username}", membership.githubUsername)}
          </p>
        ) : null}
      </div>

      {props.collected || saved || state === "overCap" || state === "ineligible" || state === "listed" ? null : (
        <form className="flex flex-col gap-4 border-t border-border pt-5" noValidate onSubmit={(event) => void submit(event)}>
          <h3 className="text-lg font-semibold text-foreground">{props.fields.optInHeading}</h3>
          <p className="text-[15px] leading-[1.6] text-muted-foreground">{props.fields.optInBody}</p>
          <FoundingDetailsFields details={details} fields={props.fields} onChange={form.update} showGithubError={form.showGithubError} />
          {error ? (
            <p className="text-sm text-destructive" role="alert">
              {error}
            </p>
          ) : null}
          <div>
            <button
              className={cn(buttonVariants({ variant: "outline" }))}
              disabled={state !== "eligible" || !hasDetails || submitting}
              type="submit"
            >
              {props.fields.optInButtonLabel}
            </button>
          </div>
        </form>
      )}
    </div>
  )
}

/** Whether the GitHub field is empty or holds a username GitHub would accept. */
function githubUsernameIsUsable(value: string): boolean {
  const username = normalizeGithubUsername(value)
  return username.length === 0 || isValidGithubUsername(username)
}

/**
 * State for the founding details form (GitHub username, README consent and
 * display name), shared by the pre-checkout form and the payment-link
 * fallback. `validate` flags an invalid username; editing it to a usable one
 * clears the flag.
 */
function useFoundingDetails() {
  const [details, setDetails] = useState<DetailsState>(EMPTY_DETAILS)
  const [showGithubError, setShowGithubError] = useState(false)
  return {
    details,
    showGithubError,
    update(next: DetailsState) {
      setDetails(next)
      if (githubUsernameIsUsable(next.githubUsername)) {
        setShowGithubError(false)
      }
    },
    validate(): boolean {
      const usable = githubUsernameIsUsable(details.githubUsername)
      setShowGithubError(!usable)
      return usable
    },
  }
}
