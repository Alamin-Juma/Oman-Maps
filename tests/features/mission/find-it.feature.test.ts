/** Feature: find it on the map: a wrong tap teaches, and what was missed comes back (docs/briefs/region-atlas.md). */
import { expect } from "vitest";
import { chooseRound, compassBetween, FindIt, FIND_IT_ROUND, recordFound, type FoundRecord } from "@dunialab/mission";
import { feature, scenario } from "../support/gherkin.js";

const centres: Record<string, [number, number]> = { north: [0, 1], south: [0, -1], east: [1, 0], west: [-1, 0] };
const play = (ids: string[]) => new FindIt(ids, centres);

feature("find it on the map", () => {
  scenario("the first tap is right", async ({ given, when, then }) => {
    const game = play(["north", "south"]);
    await given("the child is asked for one place", () => expect(game.asked).toBe("north"));
    await when("the child taps it", () => expect(game.tap("north")).toEqual({ kind: "right", tries: 1 }));
    await then("the next one is asked only when the child goes on, and more taps change nothing", () => {
      expect(game.tap("south")).toBeNull();
      expect(game.asked).toBe("north");
      game.next();
      expect(game.asked).toBe("south");
    });
  });

  scenario("a wrong tap says what it was and which way to look", async ({ given, when, then, and }) => {
    const game = play(["north", "south"]);
    await given("the child taps the wrong place", () =>
      expect(game.tap("west")).toEqual({ kind: "wrong", tapped: "west", look: "north-east", shown: false }));
    await when("a second tap is wrong too, the place is shown", () =>
      expect(game.tap("south")).toEqual({ kind: "wrong", tapped: "south", look: "north", shown: true }));
    await then("the child cannot go on without tapping it", () => {
      game.next();
      expect(game.asked).toBe("north");
      expect(game.tap("east")).toBeNull();
      expect(game.tap("north")).toEqual({ kind: "right", tries: 3 });
    });
    await and("at the end only first taps count as found", () => {
      game.next();
      game.tap("south");
      game.next();
      expect(game.asked).toBeNull();
      expect(game.results).toEqual([{ id: "north", found: false }, { id: "south", found: true }]);
    });
  });

  scenario("the same wrong place twice is two tries", async ({ then }) => {
    const game = play(["north"]);
    game.tap("south");
    await then("it is shown", () => expect(game.tap("south")).toMatchObject({ shown: true }));
  });

  scenario("what was missed comes back first, then what is new", async ({ given, then, and }) => {
    const ids = Array.from({ length: 30 }, (_, i) => `r${i}`);
    let record: FoundRecord = { found: [], missed: [] };
    await given("a round with two missed and eight found", () => {
      for (let i = 0; i < 10; i++) record = recordFound(record, `r${i}`, i > 1);
      expect(record).toEqual({ found: ["r2", "r3", "r4", "r5", "r6", "r7", "r8", "r9"], missed: ["r0", "r1"] });
    });
    const round = chooseRound(ids, record, () => 0.3);
    await then("the next round has both missed ones and eight new ones, none twice", () => {
      expect(round).toHaveLength(FIND_IT_ROUND);
      expect(new Set(round).size).toBe(FIND_IT_ROUND);
      expect(round).toEqual(expect.arrayContaining(["r0", "r1"]));
      expect(round.filter((id) => record.found.includes(id))).toEqual([]);
    });
    await and("finding a missed one moves it, and missing a found one moves it back", () => {
      const next = recordFound(recordFound(record, "r0", true), "r5", false);
      expect(next.missed).toEqual(["r1", "r5"]);
      expect(next.found.at(-1)).toBe("r0");
      expect(next.found).not.toContain("r5");
    });
  });

  scenario("everything is found already", async ({ then }) => {
    const ids = Array.from({ length: 12 }, (_, i) => `r${i}`);
    await then("the round has the ones found longest ago", () =>
      expect([...chooseRound(ids, { found: ids, missed: [] }, Math.random)].sort()).toEqual(ids.slice(0, 10).sort()));
    await then("a map with fewer places than a round asks each once", () =>
      expect([...chooseRound(["a", "b"], { found: [], missed: [] }, Math.random)].sort()).toEqual(["a", "b"]));
    await then("places the map no longer has are never asked", () =>
      expect(chooseRound(["a"], { found: ["gone"], missed: ["old"] }, Math.random)).toEqual(["a"]));
  });

  scenario("the compass has eight directions", async ({ then }) => {
    const from: [number, number] = [37, 0];
    const to = (dx: number, dy: number) => compassBetween(from, [37 + dx, dy]);
    await then("each is the one on the map", () =>
      expect([to(0, 2), to(2, 2), to(2, 0), to(2, -2), to(0, -2), to(-2, -2), to(-2, 0), to(-2, 2), to(0.3, 2)]).toEqual(
        ["north", "north-east", "east", "south-east", "south", "south-west", "west", "north-west", "north"]));
  });
});
