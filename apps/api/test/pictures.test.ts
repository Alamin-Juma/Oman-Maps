import { describe, expect, it } from "vitest";
import { hashSecret } from "../src/auth/password.js";
import { hashPictures, picturesRight, picturesTag } from "../src/family/pictures.js";

describe("secret pictures", () => {
  it("compares without order, including hashes saved in the order the child tapped", async () => {
    expect(await picturesRight(["drum", "mango", "lion"], await hashPictures(["lion", "mango", "drum"]))).toBe(true);
    const older = await hashSecret(["lion", "mango", "drum"].join("|")); // before 1 January 2027
    expect(await picturesRight(["drum", "lion", "mango"], older)).toBe(true);
    expect(await picturesRight(["drum", "lion", "sun"], older)).toBe(false);
  });

  it("the tag changes with the hash and does not contain it", async () => {
    const [a, b] = [await hashPictures(["lion", "mango", "drum"]), await hashPictures(["lion", "mango", "drum"])];
    expect(picturesTag(a)).not.toBe(picturesTag(b));
    expect(picturesTag(a)).toBe(picturesTag(a));
    expect(a).not.toContain(picturesTag(a));
  });
});
