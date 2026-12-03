import { LISTING_DISPLAY_NAME_MAX_LENGTH } from "./constants";

/** Keys of the founding details the page sends with a checkout as Paddle `customData`. */
export const FOUNDING_CHECKOUT_DATA_KEYS = {
  githubUsername: "githubUsername",
  listingName: "listingName",
} as const;

/** GitHub's username rule: 1–39 letters, digits or single inner hyphens. */
const GITHUB_USERNAME_PATTERN = /^[A-Za-z0-9](?:[A-Za-z0-9]|-(?=[A-Za-z0-9])){0,38}$/;

/** The founding details a buyer gave before paying, each `null` when absent or invalid. */
export interface FoundingCheckoutData {
  githubUsername: string | null;
  listingName: string | null;
}

/**
 * Normalizes what a buyer typed as their GitHub username: trims it and strips
 * a leading `@` or `github.com/` URL.
 *
 * @param input - The raw field value.
 * @returns The bare username, or `""` when nothing was entered.
 */
export function normalizeGithubUsername(input: string): string {
  return input
    .trim()
    .replace(/^https?:\/\/(www\.)?github\.com\//i, "")
    .replace(/^@/, "")
    .replace(/\/+$/, "");
}

/**
 * Whether a normalized username fits GitHub's rules.
 *
 * @param username - Output of {@link normalizeGithubUsername}.
 * @returns `true` for 1–39 letters, digits or single inner hyphens.
 */
export function isValidGithubUsername(username: string): boolean {
  return GITHUB_USERNAME_PATTERN.test(username);
}

/**
 * Normalizes a listing display name: trimmed, inner whitespace collapsed.
 *
 * @param input - The raw field value.
 * @returns The name, or `null` when empty or longer than {@link LISTING_DISPLAY_NAME_MAX_LENGTH}.
 */
export function normalizeListingName(input: string): string | null {
  const name = input.trim().replace(/\s+/g, " ");
  return name.length > 0 && name.length <= LISTING_DISPLAY_NAME_MAX_LENGTH ? name : null;
}

/**
 * Builds the `customData` the page attaches to a founding checkout, omitting
 * empty values. The listing name is included only with the buyer's consent.
 *
 * @param props.githubUsername - The username field, raw.
 * @param props.listingName - The display name field, raw.
 * @param props.listingConsent - Whether the buyer ticked the listing checkbox.
 * @returns The `customData` object, with only the valid, consented values.
 */
export function buildFoundingCheckoutData(props: {
  githubUsername: string;
  listingConsent: boolean;
  listingName: string;
}): Record<string, string> {
  const data: Record<string, string> = {};
  const githubUsername = normalizeGithubUsername(props.githubUsername);
  if (isValidGithubUsername(githubUsername)) {
    data[FOUNDING_CHECKOUT_DATA_KEYS.githubUsername] = githubUsername;
  }
  const listingName = props.listingConsent ? normalizeListingName(props.listingName) : null;
  if (listingName) {
    data[FOUNDING_CHECKOUT_DATA_KEYS.listingName] = listingName;
  }
  return data;
}

/**
 * Reads the founding details back out of a completed transaction's
 * `custom_data`. The values come from the buyer's browser, so each is
 * re-validated and dropped when invalid.
 *
 * @param customData - The transaction's string-valued custom data.
 * @returns The validated details, `null` where absent or invalid.
 */
export function readFoundingCheckoutData(customData: Record<string, string>): FoundingCheckoutData {
  const rawUsername = customData[FOUNDING_CHECKOUT_DATA_KEYS.githubUsername];
  const githubUsername = rawUsername === undefined ? "" : normalizeGithubUsername(rawUsername);
  const rawName = customData[FOUNDING_CHECKOUT_DATA_KEYS.listingName];
  return {
    githubUsername: isValidGithubUsername(githubUsername) ? githubUsername : null,
    listingName: rawName === undefined ? null : normalizeListingName(rawName),
  };
}
