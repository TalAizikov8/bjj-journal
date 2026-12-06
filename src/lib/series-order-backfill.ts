import type { DatabaseSync } from "node:sqlite";

/**
 * Teaching (video) order for the series published before series ordering existed.
 * Keyed by system slug; each list is the technique names in the order the videos teach them.
 * Only empty positions on existing links are filled, so a hand-set order is never overwritten,
 * and a journal without these systems or techniques is left untouched.
 */
export const SERIES_ORDER_BACKFILL: Record<string, string[]> = {
  framing: [
    "Three Types of Framing",
    "Countering a Flank With Forehand Framing",
    "Countering a Flank With Forearm Framing",
    "Countering a Flank With Backhand Framing",
  ],
  "keeping-them-in-front": ["Pummeling Legs to Avoid a Flank", "Using High Legs to Counter a Flank", "Intro to a Scissor Guard"],
  "side-guard": ["Intro to a Side Guard"],
  "north-south-recovery": [
    "Recovering From North-South (2 Knees In vs V-Grips)",
    "Recovering From North-South (2 Knees In vs Pressure)",
    "Recovering From North-South (1 Knee In)",
    "Recovering From North-South (2 Knees Out)",
  ],
  "knee-on-belly-recovery": ["Recovering and Countering From Knee on Belly"],
  "leg-drag-defense": ["Countering a Leg Drag (Early Stage)", "Self Frame vs a Leg Drag", "Late-Stage Leg Drag Recovery"],
  "avoiding-being-stacked": [
    "Avoiding the Initial Stack (Front Facing)",
    "Avoiding the Initial Stack (Rear Facing)",
    "Addressing Locked Hands",
    "Clearing V Grips (Front Facing)",
  ],
  "shin-pins": ["Addressing an Outside Shin Pin", "Addressing an Inside Shin Pin"],
  "preventing-body-lock-passing": [
    "Stopping the Initial Lock",
    "Forward Shifting",
    "Freeing Trapped Hands to Forward Shift",
    "Blocking a Knee and Forward Shifting",
  ],
  "immediate-off-balances": [
    "Off-Balance vs Double Unders",
    "Off-Balance vs Over-Under",
    "Off-Balance vs Double Overs",
    "Off-Balance vs a Tight Waist",
  ],
  "forced-positions": ["Recovering From a Forced Cross", "Recovering When Opponent Forces Butterfly Half Guard"],
  "float-passing-leg-pummeling": [
    "Getting to the Start Position",
    "Inside Pommel Pass",
    "Outside Pommel Pass",
    "Cross Knee Pommel",
    "Cross Foot Pommel",
    "Front Pommel",
    "Pommel to Knee Cut",
    "Finishing a Pommel Pass Alternate Method",
  ],
  "getting-the-body-lock": [
    "Getting to a Front Body Lock (Creating Waist Exposure)",
    "Inside Penetration",
    "Outside Penetration",
    "Head Position and Pull",
    "Arm Position and Hand Grip",
  ],
  "passing-from-the-body-lock": ["The Hierarchy of Body Lock Positions", "The Step Over Method", "The Knee Drive Method"],
  "inserting-the-butterfly-hook": ["Inserting a Butterfly Hook (Achilles Wedge)", "Inserting a Butterfly Hook (Bridge Dilemma)"],
  "recovering-vs-top-pins": [
    "Recovering From Butterfly Half vs Top Head and Arms",
    "Recovering From Butterfly Half vs Underhook and Head Wedge",
    "Recovering From Butterfly Half vs Over Under",
    "Recovering From Butterfly Half vs Double Unders",
    "Recovering From Butterfly Half vs a Cross Face",
    "Recovering From Butterfly vs Near Side Underhook",
  ],
  "knee-levers-and-butterfly-hooks": [
    "The Knee Lever",
    "Knee Lever Follow-Ups (Upper vs Lower Body Base)",
    "Unification of Butterfly Hooks and Knee Levers",
  ],
  "late-escapes": [
    "Late Escape vs Top Head and Arm",
    "Late Escape vs Underhook and Head Wedge",
    "Late Escape vs Cross Face and Back Step",
    "Late Escape vs Near Side Underhook",
  ],
  "reverse-underhook-recovery": [
    "Butterfly Hook and Reverse Tight Waist vs Reverse Underhook",
    "Recovering vs Reverse Underhook (Back Step Pass)",
    "Recovering vs Reverse Underhook (Mount Entry)",
    "Recovering vs Reverse Underhook (Over the Head)",
  ],
  "recovering-from-half-guard": ["UnderOver Defense"],
};

export function backfillSeriesOrder(db: DatabaseSync) {
  const table = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'technique_systems'").get();
  if (!table) return 0;
  const findSystem = db.prepare("SELECT id FROM systems WHERE slug = ?");
  const update = db.prepare(
    `UPDATE technique_systems SET position = ?
     WHERE system_id = ? AND position IS NULL
       AND technique_id IN (SELECT id FROM techniques WHERE name = ? COLLATE NOCASE)`,
  );
  let changed = 0;
  for (const [slug, names] of Object.entries(SERIES_ORDER_BACKFILL)) {
    const system = findSystem.get(slug) as { id: string } | undefined;
    if (!system) continue;
    names.forEach((name, index) => {
      changed += Number(update.run(index + 1, system.id, name).changes || 0);
    });
  }
  return changed;
}
