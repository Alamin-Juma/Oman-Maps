/**
 * Which content packs the web app offers (findings register S1).
 *
 * Product rule: only `review.status = "approved"` packs ship to children in production. The API
 * already enforces this; the web app bundles packs at build time, so it must enforce it too.
 * Pure, so it is tested without a build.
 */
import type { ContentPack } from "@dunialab/content";

export interface PackSelectionOptions {
  /** A production build (`import.meta.env.PROD`). */
  production: boolean;
  /**
   * Explicitly allow unapproved packs in a production build (`VITE_ALLOW_DRAFT_CONTENT=true`),
   * for pilot rehearsals and tests. Mirrors the API's `ALLOW_DRAFT_CONTENT`.
   */
  allowDraft: boolean;
}

export interface PackSelection {
  /** Packs to offer, by grade then id. */
  packs: ContentPack[];
  /** Ids of valid packs held back because they are not approved. */
  withheld: string[];
  /** True when at least one offered pack is not approved, so the app must label it. */
  showingDrafts: boolean;
}

/**
 * What a child's phone needs of a pack. Words that only teachers and parents read stay out of the first download:
 * the API sends the one that is needed (data budget, docs/briefs/teach-again.md).
 */
function forPhone({ warmUps: _teachers, ...pack }: ContentPack): ContentPack {
  return { ...pack, skills: pack.skills.map(({ homeActivity: _parents, ...skill }) => skill) };
}

export function selectPacks(all: readonly ContentPack[], options: PackSelectionOptions): PackSelection {
  const draftsAllowed = !options.production || options.allowDraft;
  const packs: ContentPack[] = [];
  const withheld: string[] = [];
  for (const pack of all) {
    if (pack.review.status === "approved" || draftsAllowed) packs.push(forPhone(pack));
    else withheld.push(pack.id);
  }
  packs.sort((a, b) => a.grade - b.grade || a.id.localeCompare(b.id, "en"));
  return { packs, withheld, showingDrafts: packs.some((p) => p.review.status !== "approved") };
}

/** Why a web build marked `VITE_SERVING_CHILDREN=true` must stop, or null (decision D8, finding A4). */
export function deploymentProblem(build: { servingChildren: boolean; allowDraft: boolean; apiUrl: string | undefined }): string | null {
  if (!build.servingChildren) return null;
  if (build.allowDraft) return "VITE_ALLOW_DRAFT_CONTENT=true is refused with VITE_SERVING_CHILDREN=true: children only get teacher-approved lessons.";
  if (!build.apiUrl?.startsWith("https://")) return "VITE_SERVING_CHILDREN=true needs VITE_API_URL to be the API's https address.";
  return null;
}
