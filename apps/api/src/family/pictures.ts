/** A child's three secret pictures: a fence between siblings, not a strong secret (docs/briefs/shared-phone.md). */
import { createHash } from "node:crypto";
import { z } from "zod";
import { hashSecret, verifySecret } from "../auth/password.js";

const PICTURES = ["lion", "elephant", "giraffe", "zebra", "mango", "banana", "drum", "ball", "sun", "moon", "fish", "boat"] as const;

export const PicturePin = z
  .array(z.enum(PICTURES))
  .length(3)
  .refine((p) => new Set(p).size === 3, "choose three different pictures");

/** Order does not matter: a child remembers the pictures, not the order they were tapped in. */
export const hashPictures = (pictures: readonly string[]) => hashSecret([...pictures].sort().join("|"));

export async function picturesRight(pictures: readonly string[], stored: string): Promise<boolean> {
  const [a, b, c] = [...pictures].sort() as [string, string, string];
  // The first is how they are saved now; the rest are hashes saved in tapping order, before 1 January 2027.
  for (const order of [[a, b, c], [a, c, b], [b, a, c], [b, c, a], [c, a, b], [c, b, a]]) if (await verifySecret(order.join("|"), stored)) return true;
  return false;
}

/** Changes whenever the pictures are set again, so other phones forget the old ones. The hash is salted, so it reveals nothing. */
export const picturesTag = (stored: string) => createHash("sha256").update(stored).digest("base64url").slice(0, 16);
