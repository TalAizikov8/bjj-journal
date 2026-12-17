import { describe, expect, test } from "vitest";
import { GAMES, findGame, gameAreas, gamesForClass, gamesForShelf, gamesForTechnique } from "../src/lib/games";
import { PLANNED_CLASSES } from "../src/lib/planned-classes";

describe("ecological games", () => {
  test("between 10 and 20 games, each with a unique slug and every field filled in", () => {
    expect(GAMES.length).toBeGreaterThanOrEqual(10);
    expect(GAMES.length).toBeLessThanOrEqual(20);
    expect(new Set(GAMES.map((game) => game.slug)).size).toBe(GAMES.length);
    for (const game of GAMES) {
      expect(game.slug).toMatch(/^[a-z0-9-]+$/);
      expect(game.name).not.toBe("");
      expect(game.summary).not.toBe("");
      expect(game.start).not.toBe("");
      expect(game.rounds).not.toBe("");
      expect(game.shelves.length).toBeGreaterThan(0);
      expect(game.techniques.length).toBeGreaterThanOrEqual(1);
      expect(new Set(game.techniques).size).toBe(game.techniques.length);
      expect(game.goals.length).toBe(2);
      for (const goal of game.goals) {
        expect(goal.player).not.toBe("");
        expect(goal.goal).not.toBe("");
        expect(goal.wins).not.toBe("");
      }
      for (const list of [game.rules, game.easier, game.harder, game.watch]) expect(list.length).toBeGreaterThan(0);
      if (game.video) expect(game.video.url).toMatch(/^https:\/\/www\.youtube\.com\/watch\?v=[\w-]{11}$/);
    }
  });

  test("covers body lock passing, float passing, half guard retention and every closed guard shelf", () => {
    const shelves = new Set(GAMES.flatMap((game) => game.shelves.map((shelf) => shelf.slug)));
    for (const slug of [
      "getting-the-body-lock",
      "passing-from-the-body-lock",
      "tight-waist-and-body-lock",
      "side-body-lock",
      "float-passing-leg-pummeling",
      "recovering-from-half-guard",
      "side-scissor",
      "arm-drag",
      "top-lock-arm-bar",
      "wrist-control",
      "pinch-headlock",
      "clamp",
      "overhook-clamp",
      "reverse-figure-4",
    ]) {
      expect(shelves.has(slug), slug).toBe(true);
    }
  });

  test("games named in the body lock classes exist and point back at those classes", () => {
    for (const plan of PLANNED_CLASSES.filter((item) => item.id.startsWith("body-lock-passing"))) {
      const text = [plan.notes, plan.warmupNotes, ...plan.techniques.map((item) => item.notes)].join("\n");
      for (const match of text.matchAll(/\/games\/([a-z0-9-]+)/g)) expect(findGame(match[1]), match[1]).toBeDefined();
      for (const game of gamesForClass(plan.id)) expect(game.classes).toContain(plan.id);
    }
  });

  test("lookups by technique, shelf and class", () => {
    expect(findGame("win-the-waist")?.name).toBe("Win the Waist");
    expect(findGame("missing")).toBeUndefined();
    expect(gamesForTechnique("the-leg-scissor-method").map((game) => game.slug)).toContain("climb-the-hierarchy");
    expect(gamesForShelf("clamp").map((game) => game.slug)).toEqual(["clamp-the-arm"]);
    expect(gamesForClass("body-lock-passing-1-getting-and-passing").length).toBe(3);
    expect(gamesForClass("body-lock-passing-2-follow-ups-and-side-body-lock").length).toBe(5);
    expect(gamesForClass("float-passing-leg-pummeling")).toEqual([]);
    expect(gameAreas().reduce((total, area) => total + area.games.length, 0)).toBe(GAMES.length);
  });
});
