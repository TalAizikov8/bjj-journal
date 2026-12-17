import type { DatabaseSync } from "node:sqlite";
import { newId, nowIso } from "./slug";

/**
 * Lesson plans taught from the published techniques: two on Half Guard Retention, one on Float Passing,
 * and two on Body Lock Passing built around ecological games.
 * Each block's first note line is its time range and title; the rest is the explanation and coaching points,
 * written from the technique records. Techniques are matched by slug, so a journal without them is left alone.
 * A class is created once (by id); an existing class is never overwritten.
 */
export type PlannedTechnique = { slug: string; notes: string };

export type PlannedClass = {
  id: string;
  title: string;
  classDate: string;
  startTime: string;
  endTime: string;
  classType: string;
  description: string;
  objectives: string;
  warmupNotes: string;
  notes: string;
  techniques: PlannedTechnique[];
};

const WEEK_ONE_RUN_SHEET = [
  "Run sheet",
  "6:00–6:08 · Warm-up drill: inserting a butterfly hook (Achilles wedge and bridge dilemma).",
  "6:08–6:18 · Recovering vs top head and arms, and vs a cross face.",
  "6:18–6:28 · Recovering vs underhook and head wedge, and vs a near side underhook.",
  "6:28–6:36 · Recovering vs over-under, and vs double unders.",
  "6:36–6:45 · Positional sparring: start in butterfly half. Top tries to settle one of those pressures and pass; bottom wins by recovering guard.",
].join("\n");

const WEEK_TWO_RUN_SHEET = [
  "Run sheet",
  "6:00–6:05 · Review: inserting a butterfly hook.",
  "6:05–6:15 · The knee lever, its follow-ups, and how it fits with the butterfly hook.",
  "6:15–6:28 · The four late escapes. Each one is the last-second version of a week 1 recovery.",
  "6:28–6:37 · Recovering from a reverse underhook: back step recovery and over the head recovery.",
  "6:37–6:45 · Positional sparring: top starts already past the legs; bottom wins with a late escape back to guard.",
  "Extras if time allows: reverse underhook mount entry, butterfly hook and reverse tight waist, UnderOver defense.",
].join("\n");

const FLOAT_RUN_SHEET = [
  "Run sheet",
  "6:45–6:52 · Warm-up drill: getting to the float start position.",
  "6:52–7:04 · The two basic pommels: inside pommel pass and outside pommel pass.",
  "7:04–7:14 · When they react: cross knee pommel, front pommel and cross foot pommel.",
  "7:14–7:22 · When they frame or recover: pommel to knee cut, and the hand-assisted finish.",
  "7:22–7:30 · Positional sparring: start from the float start position. The passer tries to pommel through; the bottom player wins by recovering guard.",
].join("\n");

const BODY_LOCK_ONE_RUN_SHEET = [
  "Run sheet",
  "6:45–6:50 · Show: getting to a front body lock, then the hierarchy of body lock positions.",
  "6:50–6:57 · Game 1: Win the Waist (getting the body lock).",
  "6:57–7:05 · Show: inside and outside penetration, head position and pull, arm position and hand grip.",
  "7:05–7:10 · Game 1 again, now using the entries just shown.",
  "7:10–7:18 · Show: the step over, knee drive, double shin and leg scissor methods.",
  "7:18–7:25 · Game 2: Climb the Hierarchy (passing from the body lock).",
  "7:25–7:30 · Final game: Feet Back In, body lock passing against live retention.",
].join("\n");

const BODY_LOCK_TWO_RUN_SHEET = [
  "Run sheet",
  "6:45–6:50 · Review game: Climb the Hierarchy from Part 1.",
  "6:50–6:58 · Show: when the basic pass stalls, the shoelace, knee cut and kick out methods.",
  "6:58–7:05 · Game 1: Land Flush (finishing the pass without a back step, stepping over to mount).",
  "7:05–7:11 · Show: the high hip scissor, from the leg scissor and from double shin, and lumbar lock to high lock.",
  "7:11–7:16 · Game 2: High Hip or Low Knee.",
  "7:16–7:22 · Show: switching between body lock and tight waist, the switching tight waist, and the side body lock.",
  "7:22–7:30 · Final game: Outside the Knee, side body lock passing against live defence.",
].join("\n");

export const PLANNED_CLASSES: PlannedClass[] = [
  {
    id: "half-guard-retention-1-recovering-from-butterfly-half",
    title: "Half Guard Retention 1: Recovering From Butterfly Half",
    classDate: "2026-12-14",
    startTime: "18:00",
    endTime: "18:45",
    classType: "nogi",
    description: `Week 1 of 2 on guard retention from bottom half guard, taken from Gordon Ryan's "They Shall Not Pass!". Get the butterfly hook back in, then recover against the main top pressures: head and arms, cross face, underhook with head wedge, near side underhook, over-under and double unders. Each technique below has its highlight video; watch it, then drill it.\n\n${WEEK_ONE_RUN_SHEET}`,
    objectives:
      "Insert the butterfly hook with the Achilles wedge when the knee is up, and with the bridge dilemma when the knee is down.\nRead which pressure you are under, and start the off-balance toward the side where their base is weak.\nAttack in both directions: use their push-back as momentum for the other side.\nFinish each exchange by bringing a knee or an elbow back inside, or by elevating into ashi garami.",
    warmupNotes:
      "6:00–6:08. Partner drill on the two ways to get the butterfly hook back in. The top partner shows the knee up or the knee down; the bottom partner picks the matching entry: the Achilles wedge when the knee comes off the floor, the bridge dilemma when it stays down. Swap roles halfway.",
    notes:
      "Not in this class: the knee lever, the late escapes and the reverse underhook recoveries. They are in week 2 (Half Guard Retention 2). If time runs short, drop the double unders and keep the extra time for sparring.",
    techniques: [
      {
        slug: "inserting-a-butterfly-hook-achilles-wedge",
        notes: `6:00–6:08 · Warm-up drill (1 of 2): Achilles wedge
Use this when their knee comes off the floor. Do not pommel the hook in blind: they knee slide or hip-switch past you. Wedge first, then pass the leg off to the hook.
Coaching points:
• Sole of your inside foot on top of their Achilles. If you cannot reach it, feed your outside foot inside their calf and extend their leg.
• You cannot see their leg. Follow it by feel through the wedge.
• Pass the leg off from the wedge foot to the butterfly hook.
• It only works when their knee is off the floor. If the knee stays down, use the bridge dilemma.`,
      },
      {
        slug: "inserting-a-butterfly-hook-bridge-dilemma",
        notes: `6:00–6:08 · Warm-up drill (2 of 2): bridge dilemma
Use this when their knee is on the floor and you cannot get a hook in. Bridge in toward them and give them a choice.
Coaching points:
• They do not follow: knee-elbow escape and bring your knee back inside.
• They follow and flatten you: their knee has to come toward you. Bridge, small shrimp, heel to your butt with the ball of the foot on the floor, and the hook is there as they walk in.
• Do not chase their leg from the butterfly hook. Wait for it to come to you.
• They have to give you the right knee or the left foot.`,
      },
      {
        slug: "recovering-from-butterfly-half-vs-top-head-and-arms",
        notes: `6:08–6:18 · Block 2 of 5 · Top head and arms (1 of 2)
The general pathway: bring your knee back inside to a full butterfly guard, or elevate them over the far shoulder into ashi garami. You off-balance one way, they push back, and you use that push to go the other way.
Coaching points:
• Never go in only one direction. Right, left, right, left, or they drop a knee behind your hamstring.
• V-grip inside the armpit on one side; inside elbow and a hand post on the hips on the other.
• Hide your jaw from the cross face and straighten your arm to clear your upper body before you fire the legs to ashi garami.
• Do not let their shoulder sit on your chin as you lift.`,
      },
      {
        slug: "recovering-from-butterfly-half-vs-a-cross-face",
        notes: `6:08–6:18 · Block 2 of 5 · Cross face (2 of 2)
They keep your head and shoulders pinned with a cross face and have a free hand. Do not fight that hand.
Coaching points:
• The moment they give up the underhook, steal the inside with your arm: cross shoulder post with a forearm frame.
• Do not monitor their free hand. With your head buried you lose the pommelling battle.
• Start the off-balance over the near inside shoulder. The other direction is blocked by the wedge behind your hips.
• Read the reaction: they fall (sweep); they open the knee (bring yours in); they open it and move toward you (elevate the other side); they post a hand (bicep tie inside).`,
      },
      {
        slug: "recovering-from-butterfly-half-vs-underhook-and-head-wedge",
        notes: `6:18–6:28 · Block 3 of 5 · Underhook and head wedge (1 of 2)
They switch their head to the far side with a free hand and an underhook, aiming for an over-under or double underhooks.
Coaching points:
• The moment you see the head switch, put your hand across their far hip: cross hip post with a forearm frame. It stops the underhook punch and the overhook pull.
• Go side to side. First off-balance and bring a knee inside, using the wedge under their hips.
• If they push back and you cannot get the knee in, lift the other way: hide your jaw, limp arm, straighten it, and keep lifting until their hand has to come out to base. Then enter ashi garami.
• Do not lift with their shoulder on your chin.`,
      },
      {
        slug: "recovering-from-butterfly-vs-near-side-underhook",
        notes: `6:18–6:28 · Block 3 of 5 · Near side underhook (2 of 2)
Almost the same as the cross face: a near side underhook flattens you and dictates which side you must off-balance toward first.
Coaching points:
• Do not elevate over the far shoulder. They have a wedge under your hamstring and one under your shoulder.
• Cross shoulder post and lift the near inside side first.
• If they open the knee, bring yours in. If they push back first, pop your hand inside, lift and slip the elbow in: hand first, elbow second.
• If they step over your leg and post, switch direction immediately.`,
      },
      {
        slug: "recovering-from-butterfly-half-vs-over-under",
        notes: `6:28–6:36 · Block 4 of 5 · Over-under (1 of 2)
They take the head to the far side and pull your arm up with an overhook or underhook. Your hand is trapped, but their base over your far shoulder is weak.
Coaching points:
• Elevate over the shoulder on the trapped-arm side. You either sweep or force a hand post that gives you the inside elbow.
• They base and the knee comes wide: inside elbow, knee back inside to full butterfly.
• They base but the knee stays close: cross waist and keep lifting until the knee opens.
• They crush you: go to the other side, feet back in, ashi garami.
• Do not try inside-elbow escapes or a hand to the hip while your arm is controlled.`,
      },
      {
        slug: "recovering-from-butterfly-half-vs-double-unders",
        notes: `6:28–6:36 · Block 4 of 5 · Double unders (2 of 2)
They punch the second underhook and try to raise your elbows so they can lock their hands under your neck.
Coaching points:
• Close your elbows to your hips and pinch your knees together on their hips.
• Pump: extend the hips to shake their head away. Each time the head moves away, pull the elbows down. Do not fight with arm strength alone.
• Elbows below your shoulder line first, then lift over the shoulder. If their elbows are above the line, you lift into their base.
• They will usually rip a hand out before going over. That gives you the inside elbow: recover the knee or the upper body.`,
      },
    ],
  },
  {
    id: "half-guard-retention-2-knee-levers-late-escapes-reverse-underhook",
    title: "Half Guard Retention 2: Knee Levers, Late Escapes and the Reverse Underhook",
    classDate: "2026-12-21",
    startTime: "18:00",
    endTime: "18:45",
    classType: "nogi",
    description: `Week 2 of 2 on guard retention from bottom half guard, taken from Gordon Ryan's "They Shall Not Pass!". Week 1 covered getting the butterfly hook in and recovering early. This week covers what to do when the hook is not there (the knee lever), the last-second recoveries after they have passed your legs (the late escapes, each paired with a week 1 recovery), and the reverse underhook. Each technique below has its highlight video; watch it, then drill it.\n\n${WEEK_TWO_RUN_SHEET}`,
    objectives:
      "Choose between the butterfly hook and the knee lever by reading their knee: knee down, knee lever; knee up, butterfly hook.\nAnswer their reaction to the knee lever: hands base, win the upper body; legs move, win the lower body.\nRecover at the last second when a pass happens, using the late escape that pairs with the week 1 grip.\nStay calm after a reverse underhook back step pass: they have no head control yet, so bring everything back inside before they get it.",
    warmupNotes:
      "6:00–6:05. Quick review of last week's hook insertion: a few reps each of the Achilles wedge (knee up) and the bridge dilemma (knee down), then straight into the knee lever.",
    notes:
      "Week 1 pairing for the late escapes: top head and arm ↔ Recovering From Butterfly Half vs Top Head and Arms; underhook and head wedge ↔ vs Underhook and Head Wedge; cross face and back step ↔ vs a Cross Face; near side underhook ↔ vs Near Side Underhook. There is no late escape against over-under or double unders: do not teach one. Extras are not on the clock; use them if the group moves quickly.",
    techniques: [
      {
        slug: "inserting-a-butterfly-hook-achilles-wedge",
        notes: `6:00–6:05 · Review (1 of 2): Achilles wedge, from week 1
Quick reps, not new teaching.
Coaching points:
• Their knee must be off the floor.
• Sole of your inside foot on top of their Achilles before you pass the leg off to the butterfly hook.
• Follow their leg by feel; do not pommel the hook in blind.`,
      },
      {
        slug: "inserting-a-butterfly-hook-bridge-dilemma",
        notes: `6:00–6:05 · Review (2 of 2): bridge dilemma, from week 1
Quick reps, not new teaching. This is the knee-down entry, and it leads into the knee lever.
Coaching points:
• Bridge in toward them: no follow, knee-elbow escape; follow, heel to your butt so the hook is there as they walk in.
• Wait for their leg to come to you. Do not chase it.
• They have to give you the right knee or the left foot.`,
      },
      {
        slug: "the-knee-lever",
        notes: `6:05–6:15 · Block 2 of 5 · Knee lever (1 of 3)
Use this when you are in bottom half guard and cannot get a butterfly hook in. It does not look effective when it is shown, but when it is done to you correctly you cannot move.
Coaching points:
• It is a lever of the knees, not a bridge. Bridging pulls their knee out of position.
• Put your inside foot directly outside their knee. If you cannot reach, shoot their knee down with your other leg, feed it to your inside foot, and step foot over foot.
• Knees point at least to the ceiling, ideally toward the sweep. If they point at your partner, lift your hips and reverse shrimp under them.
• Block their elbow, post in their armpit, then lever your knees over and continue the roll to top.`,
      },
      {
        slug: "knee-lever-follow-ups-upper-vs-lower-body-base",
        notes: `6:05–6:15 · Block 2 of 5 · Knee lever follow-ups (2 of 3)
They will not just fall over. The knee lever is the kuzushi that forces them to move; their reaction decides your follow-up.
Coaching points:
• They base with their hands: win the upper body. Bring your hand back to the inside position, clear, and bring your legs back in.
• They keep their hands and back step: you have stolen the lower-body inside position. As they recoil, take them over with the hook or bring your second leg inside for a full butterfly guard.
• Upper-body base is answered with your upper body; lower-body base with your lower body.
• Fight each limb back to the inside position, one at a time.`,
      },
      {
        slug: "unification-of-butterfly-hooks-and-knee-levers",
        notes: `6:05–6:15 · Block 2 of 5 · Unifying the hook and the lever (3 of 3)
The two entries cover each other, so one is always available.
Coaching points:
• Knee on the floor: a butterfly hook is impossible, so knee lever.
• Knee up: a knee lever is impossible, so butterfly hook.
• Their cleanest defence to the lever is to raise the knee slightly. That gives you the foot inside, which is all you need.
• Do not force the hook with the knee down, or the lever with the knee up. Always look for the one that is there.`,
      },
      {
        slug: "late-escape-vs-top-head-and-arm",
        notes: `6:15–6:28 · Block 3 of 5 · Late escape (1 of 4): top head and arm
Pairs with week 1: Recovering From Butterfly Half vs Top Head and Arms. This is the last-second version, once they have passed your legs. Not every grip has a late escape: there is none against double unders or over-under.
Coaching points:
• Side control: elbow inside as a forearm post across their hips, then knee to their hip. Invert the knee so it is lower than your foot or it gets caught. Shrimp to connect knee and elbow.
• Never let your elbow get elevated over their hip.
• Mount: cross hip post as their knee slides through, and off-balance them a little. Use the momentum of their knee driving down.
• Jaw under their chest, not trapped in the cross face.`,
      },
      {
        slug: "late-escape-vs-underhook-and-head-wedge",
        notes: `6:15–6:28 · Block 3 of 5 · Late escape (2 of 4): underhook and head wedge
Pairs with week 1: Recovering From Butterfly Half vs Underhook and Head Wedge.
Coaching points:
• Bring your hand across their hips and keep it hidden there, so they cannot get a double underhook and lift your arm.
• Side control: elbow to the floor first, then shoot the hand through. Do not drag the hand to the hip, or their knee tracks your arm.
• Mount: straighten your arm under their chest, and use their forward momentum as the knee drives down to off-balance them.
• Hands and elbows back inside. It needs their momentum; it does not work from a static position.`,
      },
      {
        slug: "late-escape-vs-cross-face-and-back-step",
        notes: `6:15–6:28 · Block 3 of 5 · Late escape (3 of 4): cross face and back step
Pairs with week 1: Recovering From Butterfly Half vs a Cross Face.
Coaching points:
• They back step out of your legs: cross shoulder post, bump them a little further than they expect, and tuck your head under the cross face. Then bring knee and elbow together for a side guard.
• They drive toward mount: change from a thumb post to a cross hip post and follow them.
• Do not resist the knee crossing. If you fight it you get squared up and the underhook goes in.
• Take the inside elbow relative to their knee, then elbow escape and bring your knees back inside.`,
      },
      {
        slug: "late-escape-vs-near-side-underhook",
        notes: `6:15–6:28 · Block 3 of 5 · Late escape (4 of 4): near side underhook
Pairs with week 1: Recovering From Butterfly vs Near Side Underhook.
Coaching points:
• They hip switch to back step: off-balance them slightly further than they wanted to go, palm their hand back to the inside so the cross face is gone, line your elbow up with your shoulder, and slip the elbow in. Stay tight.
• They slide across toward mount and you cannot get that hand back inside: do not fight and do not stay square.
• As their knee drifts across your hip, fall to the hip on your free side and take that elbow inside their knee.
• Follow them and put them back in half guard.`,
      },
      {
        slug: "recovering-vs-reverse-underhook-back-step-pass",
        notes: `6:28–6:37 · Block 4 of 5 · Reverse underhook: back step recovery (1 of 2)
They v-grip your ankle (or your hook is not sticky), back step and pass your legs. It is hard for them to finish the pass because they have no control of your head. That is your window.
Coaching points:
• Elbows inside, and wait for them to bring their knees in. When they reach for your head, bring everything back inside.
• If they are too heavy to fight back inside: move to the opposite hip and post their tricep, make space, then move back and away. You have no back exposure because you control the arm.
• When their arm swings around for the cross face, use that rise to sit up and build to a hand.
• Do not face them and try to recover while they are still free to take your head.`,
      },
      {
        slug: "recovering-vs-reverse-underhook-over-the-head",
        notes: `6:28–6:37 · Block 4 of 5 · Reverse underhook: over the head recovery (2 of 2)
They step over your head with the reverse underhook and can switch to top head and arm. Make sure they cannot do that at any point.
Coaching points:
• Cross shoulder post. As they back step past your legs, give a small push so they go further than they wanted.
• Tuck your jaw inside your own shoulder so their head control slides off. Do not extend your head away.
• Tuck the shoulder, and your head and hand come inside.
• They slide toward mount: bring your arm down so they cannot elevate it over your hips, take the inside elbow versus their knee with a cross hip post, then knee-elbow escape.`,
      },
      {
        slug: "recovering-vs-reverse-underhook-mount-entry",
        notes: `Extras if time allows (1 of 3) · Reverse underhook: mount entry
When they pass to mount from the reverse underhook, they must bring their knees up and make space between their chest and yours to get a cross face. Use that time.
Coaching points:
• Steal the inside elbow relative to their knee as it slides up.
• If the top elbow will not go in, take the bottom elbow to your hip first; their knee slides outside it.
• As they reach for your head, bring your hand inside and block the cross face.
• Do not turn and push on their hips: they pommel their hands in, cross face and underhook you.`,
      },
      {
        slug: "butterfly-hook-and-reverse-tight-waist-vs-reverse-underhook",
        notes: `Extras if time allows (2 of 3) · Butterfly hook and reverse tight waist vs reverse underhook
They sit through to a reverse underhook and switch their hips. They do not control your head, so their pass is slow.
Coaching points:
• Get your elbows inside early. Extend the elbows, pull your knees to your chest and bring knees and elbows back together.
• If they are already past that: pommel the butterfly hooks in, take a reverse tight waist and elevate to the upper-right quadrant, over your right shoulder.
• They fall over, or post the bottom leg out for base. Scoop your hand inside and steal the inside position relative to that leg.
• Do not elevate with no butterfly hook in place.`,
      },
      {
        slug: "underover-defense",
        notes: `Extras if time allows (3 of 3) · UnderOver defense
They go over one leg and under the other. You want to stop them stepping over your knee, and to move their chin from one hip to the other.
Coaching points:
• Frame inside their knee and quad, and self frame on the outside of your own knee. Do not drive your knee far out and away.
• Forearm catches their forehead; pull your knee to your chest and across to your far shoulder to swipe their head across.
• If they pass your legs, do not bridge with your hands out. Hand to their shoulder, forearm inside their jaw, elbow inside their elbow.
• They do not control your head and shoulders yet. Recover before they do.`,
      },
    ],
  },
  {
    id: "float-passing-leg-pummeling",
    title: "Float Passing: Leg Pummeling",
    classDate: "2026-12-14",
    startTime: "18:45",
    endTime: "19:30",
    classType: "nogi",
    description: `Float passing (pommel passing) from Danaher's "New Wave Jiu Jitsu: No Gi Guard Passing". Get to the float start position, then pass with the pommel that matches their reaction: inside or outside pommel, the cross knee, cross foot and front pommels, the switch to a knee cut when they frame, and the hand-assisted finish when they bring their legs back in. Each technique below has its highlight video; watch it, then drill it.\n\n${FLOAT_RUN_SHEET}`,
    objectives:
      "Get to the float start position safely: separate their feet, get the lead foot inside, stuff the pushing foot, and crash the centre with the hands above the shoulder line.\nKeep the pommel leg light, and take the inside with the foot first, then the knee.\nLet their reaction choose the pommel: inside foot when the leg stays put, front pommel when they lift or extend it, cross foot when they are strong and their knees feel like cement.\nFinish every pommel the same way: knee on belly, close the door on 50-50 when they lift you, then go forward to mount or side control.",
    warmupNotes:
      "6:45–6:52. Partner drill on getting to the float start position. The bottom partner starts with the feet together, then adds a pushing foot on the passer's knee, thigh or hip. The passer separates the feet, steps the lead foot inside, stuffs the pushing foot (hand on the knee, hand on the shin) and steps through to crash the centre. Swap roles halfway.",
    notes:
      "Positional sparring, 7:22–7:30: start from standing over the guard or from the float start position. The passer wins by passing to side control, knee on belly or mount; the bottom player wins by recovering guard, standing up or entering a leg entanglement. If time runs short, move the cross foot pommel to the extras and keep the sparring time.",
    techniques: [
      {
        slug: "getting-to-the-start-position",
        notes: `6:45–6:52 · Warm-up drill: getting to the start position
Pommel passing begins from a fixed start position: one foot inside their legs, one outside, both hands crashed in above the shoulder line, chest floating over their hips. You use it when you cannot get an angle and decide to go up the centre.
Coaching points:
• Lead foot inside is the first job. If both of their feet are already inside your legs, do not float: that is a gift for ashi garami.
• Separate their feet before you step in. Never crash the centre while their feet are together.
• Stuff a pushing foot with one hand on the knee and one on the shin or ankle, then step forward past it. Do not just push it down and stay where you are, or it springs back.
• Keep your hands above the shoulder line, or they lock shoulder crunches on you.`,
      },
      {
        slug: "inside-pommel-pass",
        notes: `6:52–7:04 · Block 2 of 5 · Inside pommel pass
The basic pommel. Your inside leg is the heavy base leg that lets you float; your outside leg is the pommel leg, which carries no weight and is light and agile, so it is easy to pull up and take the inside position.
Coaching points:
• Keep the pommel leg unweighted, or it is slow to pull up.
• Pommel the outside foot inside so the shoelaces go inside their foot, even if their knee already has the inside.
• Foot first, then knee: straighten the leg and rise by extending the inside leg, so your knee also takes the inside.
• Press their knee to the mat with your inside knee, pommel your foot across their stomach and drop into knee on belly.
• When they push or lift you over their shoulders toward 50-50, close the door, then step forward to mount or either side control.`,
      },
      {
        slug: "outside-pommel-pass",
        notes: `6:52–7:04 · Block 2 of 5 · Outside pommel pass
Use this when you cannot get the inside position with the knee. Once you are outside both of their knees and pushing, they lose the knee-to-body connection almost every guard needs.
Coaching points:
• Pommel your foot to the inside but keep your knee outside.
• Rise with a strong body, bring your knee across to the outside of their knee, and push their knees across to expose the outside of the knee.
• Sit your hips and hamstring on top of their knee so they cannot use their legs. Push across first, do not just sit.
• Keep your foot inside so they cannot hit a mangled ashi garami.
• Drop, bring your foot forward into knee on belly, close the door on 50-50 if they lift you, and go forward.`,
      },
      {
        slug: "cross-knee-pommel",
        notes: `7:04–7:14 · Block 3 of 5 · Cross knee pommel
The instructor's favourite way to pass from a foot-pommeling position. It is the outside exposure again, but your foot does the pushing instead of your buttocks.
Coaching points:
• Start position, foot stuffed, centre crashed, foot to the inside.
• Rise and use your knee to expose the outside of their knee before the foot goes on.
• Pommel your foot across and put the shoelaces on the outside of their knee.
• As they try to put you back in guard, push across their knee and settle down.
• They lift you: never come up. Take the foot, close the door on 50-50, then knee to the armpit, second knee to the armpit, and finish on top.`,
      },
      {
        slug: "front-pommel",
        notes: `7:04–7:14 · Block 3 of 5 · Front pommel
A simple dilemma: once they work out the inside-foot pommel, they lift or extend their leg to deny it, and that reaction opens the front pommel.
Coaching points:
• Their leg stays put: take the inside foot (Inside Pommel Pass). They extend or lift it: pommel the other way.
• As their knee leaves their chest, space opens. Pommel your foot around the front of their hip.
• Lean forward, not back, once the foot is in front.
• They eject you toward 50-50: close the door and settle into top position.
• Do not force the inside foot after they have extended the leg.`,
      },
      {
        slug: "cross-foot-pommel",
        notes: `7:04–7:14 · Block 3 of 5 · Cross foot pommel
For a strong opponent who puts hands on your upper body and whose knees feel like cement. The goal is to open the gap between their knee and their chest.
Coaching points:
• Same start position: crash the centre, one foot inside, one outside.
• If you cannot extend their leg with your usual foot, take the opposite foot across and extend their leg back.
• Pommel your foot in front of them with the foot on their hip line, and push on the hips high from the movement.
• Bring your body weight forward and slip out to the side.
• They go 50-50: close the door and settle into knee on belly, side control or mount.`,
      },
      {
        slug: "pommel-to-knee-cut",
        notes: `7:14–7:22 · Block 4 of 5 · Pommel to knee cut (1 of 2)
The pommel series so far ignored their arms because your hands were above their shoulders. Strong opponents will bench press your torso or push on your knee to put you back in guard. Then change.
Coaching points:
• When their hands go on your upper body, palm one hand in over their shoulder to under the armpit.
• Instead of taking the inside foot, reach wide for the floor with the other foot, pull yourself along the mat, and whip your knee across from hip to hip.
• Anchor with your head over their chest and the opposite shoulder. If your head floats back, you go for a ride.
• When they push you back, switch your hips and pass. The anchor alone is not enough.
• Against a push on the knee: keep your knee on the mat, not high, turn it in as they push, and place your other foot as the anchor.`,
      },
      {
        slug: "finishing-a-pommel-pass-alternate-method",
        notes: `7:14–7:22 · Block 4 of 5 · Finishing when they bring the legs back (2 of 2)
In live rounds the finish is often not clean: as you go across, they bump and bring their legs back in to recover guard. Use a hand.
Coaching points:
• Post a hand on the knee and ankle (the shin) on either side so they cannot connect knee and elbow.
• Put your head below their knee so the outside leg cannot hook over. If your head is higher than the knee, they can always hook.
• If they have a strong frame and you cannot get your head down, punch through.
• Pull them in and finish the pass. It does not have to look pretty.`,
      },
    ],
  },
  {
    id: "body-lock-passing-1-getting-and-passing",
    title: "Body Lock Passing 1: Getting the Body Lock and Passing",
    classDate: "2026-12-21",
    startTime: "18:45",
    endTime: "19:30",
    classType: "nogi",
    description: `Part 1 of 2 on body lock passing, from Danaher's "New Wave Jiu Jitsu: No Gi Guard Passing". Make the waist available and lock the front body lock, then work up the hierarchy of body lock positions and pass with the step over, knee drive, double shin and leg scissor. The class is built around ecological games: each group of techniques is shown briefly with its highlight video, then played live as a game with goals for both players. It ends with a game instead of plain positional sparring. The games are on the Ecological Games page: /games.

${BODY_LOCK_ONE_RUN_SHEET}`,
    objectives:
      `Create waist exposure before trying to lock: force a hand to the mat, pull an elbow wide or get a pull-back reaction.
Enter with a knee inside their feet when you can, so you only have to fight one leg, and use the outside entry when you cannot.
Lock with the forehead on the inside of a shoulder, off line, pushing with the head while the arms pull them in.
Climb the hierarchy: from both feet inside, to one foot in, to only a knee in front, to no knees in front.`,
    warmupNotes:
      `6:45–6:50. No separate warm-up: start with the two ideas the games are built on. Show getting to a front body lock (creating waist exposure) and the hierarchy of body lock positions, with their highlight videos, then go straight into the first game.`,
    notes:
      `Games, in order: Win the Waist (/games/win-the-waist), Climb the Hierarchy (/games/climb-the-hierarchy), and the final game Feet Back In (/games/feet-back-in). Not in this class: the follow-ups when the basic pass stalls, the high hip scissor, the tight waist and the side body lock. They are in Part 2 on Mon Dec 28. If time runs short, cut the second round of Win the Waist and keep the final game.`,
    techniques: [
      {
        slug: "getting-to-a-front-body-lock-creating-waist-exposure",
        notes: `6:45–6:50 · Show (1 of 2): getting to a front body lock
You cannot body lock someone whose elbows are tight to their hips, so first make the waist available, then go straight in to your grips. Played in the Win the Waist game.
Coaching points:
• Force one or both of their hands to the mat, pull an elbow out wide, or make them react by pulling back.
• A collar tie can force a hand down. Giving them an arm to work with can open the waist too.
• A forearm on the calf, or shoving both hands to the mat behind them, also exposes the waist.
• Once the waist is exposed, go straight in. Do not pause and let the elbows come back.`,
      },
      {
        slug: "the-hierarchy-of-body-lock-positions",
        notes: `6:45–6:50 · Show (2 of 2): the hierarchy of body lock positions
Body lock positions are ranked by how much of their legs you still have to fight. The games use this ladder as the score. Played in the Climb the Hierarchy game.
Coaching points:
• Least desirable: both of their feet inside your legs.
• Better: one foot in, then a foot across your hip so only a knee is in front.
• Most desirable: the side body lock, where no knees are in front of you.
• Always try to work up the hierarchy, never settle for a lower rung.`,
      },
      {
        slug: "inside-penetration",
        notes: `6:57–7:05 · Show: entries and the lock (1 of 4) · Inside penetration
Getting your knee between their feet means you only have to fight one leg. Played in the Win the Waist game.
Coaching points:
• Separate their feet first, with a front snap or by posting and straightening, then drive in.
• From the knees, put your weight on one knee, bring the other over the top onto their ankles and drive.
• As they recover, turn the knee over and put it inside.
• Inside is the first choice; go outside only when you cannot get the knee in.`,
      },
      {
        slug: "outside-penetration",
        notes: `6:57–7:05 · Show: entries and the lock (2 of 4) · Outside penetration
When you cannot get your knee inside, enter from the outside and go straight to a grip around the waist. Played in the Win the Waist game.
Coaching points:
• Change levels with hand position and pressure to get a hand on the mat.
• Go straight in to a good grip around the waist.
• Double shoulder check: foot up, shove both shoulders so their hands go to the mat behind them, second leg up, and pull them into place.
• Keep moving forward; do not stop on the outside with no grip.`,
      },
      {
        slug: "head-position-and-pull",
        notes: `6:57–7:05 · Show: entries and the lock (3 of 4) · Head position and pull
The head does the pushing and the arms do the pulling, so their shoulders go down toward the mat. Played in both games.
Coaching points:
• Forehead, not the crown, on the inside of one of their front shoulders, off line.
• Push with the head while pulling them to you with your arms.
• When you have to chase, put your knee to their tailbone to kill the sumi gaeshi.
• Keep the head there through the pass; if it comes off, they sit up.`,
      },
      {
        slug: "arm-position-and-hand-grip",
        notes: `6:57–7:05 · Show: entries and the lock (4 of 4) · Arm position and hand grip
Pick the lock and grip that fit your arms and the position. Played in the Win the Waist game.
Coaching points:
• Centre lock, or long arm / short arm lock: elbow deep, tighter hip control, head locked inside their shoulder.
• Grips from wide to tight: ten-finger, palm to palm, wrist to wrist.
• With wrist problems, lock with the long arm palm up and the other hand out to the side, or use an underhand lock.
• Lock tight around the waist, not up on the ribs, so their hips cannot slide out.`,
      },
      {
        slug: "the-step-over-method",
        notes: `7:10–7:18 · Show: passing from the body lock (1 of 4) · Step over method
From a body lock against both butterfly hooks, clear the far hook and step over the knee. Played in the Climb the Hierarchy game.
Coaching points:
• Pull them in with head position.
• Negate the far butterfly hook with a staggered sprawl: one knee down, one up.
• Slip your elbow inside their knee, bring the knee forward and step over their knee.
• Switch your head to face the other way and move your elbow up to the armpit.`,
      },
      {
        slug: "the-knee-drive-method",
        notes: `7:10–7:18 · Show: passing from the body lock (2 of 4) · Knee drive method
When you have an inside knee, or they take a leg over your back or threaten closed guard, cut through instead of stepping over. Played in the Climb the Hierarchy game.
Coaching points:
• Do not step over: put your knee up on the inside so it is higher than their hip.
• Switch your head across and cut through.
• Fake a step over on one side to get the reaction, then knee drive on the other.
• Keep the lock tight so they cannot square back up.`,
      },
      {
        slug: "the-double-shin-method",
        notes: `7:10–7:18 · Show: passing from the body lock (3 of 4) · Double shin method
Trap one of their shins between both of your thighs so they have no hook on you. Played in the Climb the Hierarchy game.
Coaching points:
• Take their butterfly hook off your shin and bring your knee in to pin their foot.
• Kick the trail leg back so both of your thighs trap one of their shins.
• Stay connected through the lock, and put your elbow on their thigh.
• Step over the leg, switch your head, scissor your legs, knee to the tailbone, then cut their frames and pass.`,
      },
      {
        slug: "the-leg-scissor-method",
        notes: `7:10–7:18 · Show: passing from the body lock (4 of 4) · Leg scissor method
The most used front body lock pass, from a body lock with both of their feet inside. Played in the Climb the Hierarchy game and the final game.
Coaching points:
• Sprawl with one knee high and one low, lower their knee and step over, then switch your head.
• If they hook your leg, do not pommel it out: turn your knees toward theirs and walk their knee down with your knee.
• Hook the trail leg back, scissor your legs, knee out.
• Second knee to their tailbone and pass.`,
      },
    ],
  },
  {
    id: "body-lock-passing-2-follow-ups-and-side-body-lock",
    title: "Body Lock Passing 2: Follow-Ups, Tight Waist and Side Body Lock",
    classDate: "2026-12-28",
    startTime: "18:45",
    endTime: "19:30",
    classType: "nogi",
    description: `Part 2 of 2 on body lock passing, from Danaher's "New Wave Jiu Jitsu: No Gi Guard Passing". What to do when the basic pass stalls: the shoelace, knee cut and kick out methods, finishing without a back step and stepping over to mount, the high hip scissor, then the tight waist and the side body lock. As in Part 1, each group of techniques is shown briefly with its highlight video and then played as an ecological game. It ends with a side body lock game instead of plain positional sparring. The games are on the Ecological Games page: /games.

${BODY_LOCK_TWO_RUN_SHEET}`,
    objectives:
      `Read why the pass stalled: full half guard, a knee that stays in front, or a sticky butterfly hook, and pick the shoelace, knee cut or kick out.
Finish every pass the same way: trail leg scissoring through, head forward, pelvis flush, knee at the tailbone, never a back step.
Use the high hip scissor when you cannot lower their knee: make your own hip higher and surf over.
Treat the body lock and tight waist as one system, and climb to the side body lock, where no knees are in front of you.`,
    warmupNotes:
      `6:45–6:50. Review game: Climb the Hierarchy (/games/climb-the-hierarchy), from Part 1. Start in a front body lock with both of their feet inside; the passer works up the ladder, the guard player puts feet back in. 2-minute rounds, swap roles halfway.`,
    notes:
      `Games, in order: Climb the Hierarchy as the review (/games/climb-the-hierarchy), Land Flush (/games/land-flush), High Hip or Low Knee (/games/high-hip-or-low-knee), and the final game Outside the Knee (/games/outside-the-knee). Lock or Tight Waist (/games/lock-or-tight-waist) is the extra if time allows. If time runs short, shorten the review game and keep the final game.`,
    techniques: [
      {
        slug: "the-shoelace-method",
        notes: `6:50–6:58 · Show: when the basic pass stalls (1 of 3) · Shoelace method
When they switch from half butterfly to a full half guard and the leg scissor will not work. Shown before the Land Flush game.
Coaching points:
• Sprawl down their body and switch your head to the inside.
• Slide your foot inside their thigh, shoelaces over their leg, and hold them with that foot.
• Drop your knee to the mat and kick the leg out with a foot on their knee, toes pointed.
• Feet to your buttocks, knee to the tailbone and pass.`,
      },
      {
        slug: "the-knee-cut-method",
        notes: `6:50–6:58 · Show: when the basic pass stalls (2 of 3) · Knee cut method
When you cannot step over their knee because it stays in front, often with their other leg on your back. Shown before the Land Flush game.
Coaching points:
• Keep your knee in front, bring your head forward and tripod with your knee at their buttocks.
• Pass the higher knee through the gap across the front of their knee, and sit to a hip.
• Switch your head to the other side and square up, your knee chasing their tailbone.
• Cut their frames and pin.`,
      },
      {
        slug: "the-kick-out-method",
        notes: `6:50–6:58 · Show: when the basic pass stalls (3 of 3) · Kick out method
When they keep the butterfly hook, cover your elbows and try to sweep you after your step over. Played in the Land Flush game.
Coaching points:
• Trust the body lock and keep your hips square to the mat.
• They have to put a foot on the floor to push: look in the direction of the sweep, throw your body across, hop and come down.
• Switch your head, feet to buttocks, knee to the tailbone by their hip.
• Then finish the pass.`,
      },
      {
        slug: "avoiding-the-back-step",
        notes: `6:58–7:05 · Game: Land Flush (1 of 2) · Avoiding the back step
The most common body lock passing error. In Land Flush, a back step counts as a loss for the passer, even if they stay on top.
Coaching points:
• The error: after the lead leg steps over, the trail leg steps back with the hips up, and any bridge rolls you over because your hands are locked.
• Instead scissor the trail leg through.
• Bring your head forward to their shoulder and land with your pelvis flush to the mat, knee at their tailbone.
• Against a sticky butterfly hook, sit through toward their head, never toward their legs.`,
      },
      {
        slug: "stepping-over-to-mount-from-a-body-lock-pass",
        notes: `6:58–7:05 · Game: Land Flush (2 of 2) · Stepping over to mount
As you complete a high hip body lock pass, step straight over into mount. A harder option in the Land Flush game.
Coaching points:
• It adds four points to the three for the pass.
• As they shrimp and frame, their knees turn toward you and drop: step over their body and switch your head across.
• Head over their shoulder, not in front of their bicep.
• Unlock your hands as you step, tuck your feet under their body and post wide so they cannot bridge you.`,
      },
      {
        slug: "the-high-hip-scissor-method",
        notes: `7:05–7:11 · Show: going over the knee (1 of 3) · High hip scissor method
The second philosophy of body lock passing: instead of lowering their knee, make your own hip higher. Played in High Hip or Low Knee.
Coaching points:
• Keep your body high, knee to their tailbone, and hook their thigh.
• Move your head across and push off their leg to surf over the knee.
• Land across with your knee at their tailbone.
• The lead leg steps over; keep the trail leg back to the buttocks and scissor it past their hook.`,
      },
      {
        slug: "high-hip-scissor-from-double-shin",
        notes: `7:05–7:11 · Show: going over the knee (2 of 3) · High hip scissor from double shin
The high hip scissor starting from the double shin trap. Played in High Hip or Low Knee.
Coaching points:
• From double shin: knee in, scissor the other leg back so both legs are across one of their shins.
• Go high hip with your hamstring over their knee.
• Float by bringing your head forward, push their knee out of the way with the lead leg, pass the trail leg and put your knee at the tailbone.
• For the float, move your chin from one shoulder line to the other.`,
      },
      {
        slug: "lumbar-lock-to-high-lock",
        notes: `7:05–7:11 · Show: going over the knee (3 of 3) · Lumbar lock to high lock
Use two body locks in turn as you pass. Allowed in the High Hip or Low Knee game.
Coaching points:
• Start with the lumbar lock, which controls their hips, and pass over their knee with it.
• Wait for an opening, punch an arm through and switch to a high lock under their armpits, around the upper back and neck.
• The high lock controls the shoulder line and elbows and cannot be broken by their hips going back.
• From the high lock you can pass on either side.`,
      },
      {
        slug: "switching-between-body-lock-and-tight-waist",
        notes: `7:16–7:22 · Show: tight waist and side body lock (1 of 6) · Switching between body lock and tight waist
The body lock and tight waist are one system. Each is better for a different job.
Coaching points:
• The body lock is best for pulling them in, putting them down and stopping them standing.
• The tight waist gives extra base and makes passing their knee easier.
• If you cannot get over their knee, unlock and put your elbow inside their knee, then step over.
• Open your hands to post or strip a hand, and go back to the lock when it helps.`,
      },
      {
        slug: "the-switching-tight-waist",
        notes: `7:16–7:22 · Show: tight waist and side body lock (2 of 6) · The switching tight waist
Use the tight waist to threaten both sides.
Coaching points:
• After the step over and head switch, they curl for an elbow escape and their shoulders come off the mat.
• Pass your second hand through and switch your long arm to the other side.
• Flatten them, hand inside strong, and step over.
• With head and hand controlling their hips you can pass left, middle or right.`,
      },
      {
        slug: "countering-a-forward-shift",
        notes: `7:16–7:22 · Show: tight waist and side body lock (3 of 6) · Countering a forward shift
When they forward shift to get back to a seated position, turn it into a side body lock. Played in the final game, Outside the Knee.
Coaching points:
• Do not hold on to the front body lock.
• Unlock and use your forearm to sweep their knees by, so your chest sits on the outside of their knee.
• Sweep your knee behind theirs so they cannot bring it back.
• Put the other leg up, get your tight waist and lock a side body lock, which is better than the front body lock.`,
      },
      {
        slug: "entering-a-side-body-lock",
        notes: `7:16–7:22 · Show: tight waist and side body lock (4 of 6) · Entering a side body lock
A side body lock means neither of their knees is around you and the outside of their knee is exposed while you lock their hips. Played in Outside the Knee.
Coaching points:
• From butterfly, post inside their knees, push one knee down, pop up and knee slide under it, then lock.
• Or sweep your outside knee to rush their knee to the centre line, elbows down, head on their shoulder, and lock.
• Or shuck the knee by with a forearm.
• Or throw by from standing.`,
      },
      {
        slug: "side-body-lock-leg-riding",
        notes: `7:16–7:22 · Show: tight waist and side body lock (5 of 6) · Side body lock leg riding
From a side body lock, stay over their legs and ride them so their guard is useless. Played in Outside the Knee.
Coaching points:
• Do not run to the back: stay over their legs.
• Knee sweep your outside knee into the crook of their knee so they cannot bring it back inside.
• Step over their legs, then relax.
• Pull your back leg over their legs and windshield wiper them, keeping the lock. Take your time.`,
      },
      {
        slug: "passing-from-a-side-body-lock",
        notes: `7:16–7:22 · Show: tight waist and side body lock (6 of 6) · Passing from a side body lock
Finishing the pass from the side body lock when they perch on an elbow. Played in Outside the Knee.
Coaching points:
• Do not drive at the hand: push to the side and force them to an elbow.
• If you cannot reach their forearm, unlock, feed it from the other hand and drive their shoulder to the mat, then elevate.
• With their arm pinned, step your knee, step over and lift the arm to mount.
• If they have no hook, walk your foot above their knee.`,
      },
    ],
  },
];

/**
 * Creates the planned classes inside the migration transaction. Writes the same rows the class service writes
 * (class, instructor, ordered techniques, search entry). Returns how many classes were created.
 */
export function seedPlannedClasses(db: DatabaseSync, classes: PlannedClass[] = PLANNED_CLASSES) {
  const hasTables = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'class_techniques'").get();
  if (!hasTables) return 0;
  const classExists = db.prepare("SELECT id FROM classes WHERE id = ?");
  const findTechnique = db.prepare("SELECT id, name FROM techniques WHERE slug = ?");
  const insertClass = db.prepare(
    `INSERT INTO classes (
      id, title, class_date, start_time, end_time, class_type, status, description, objectives, notes,
      warmup_notes, reflections, archived, is_example, created_by, updated_by, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, 'planned', ?, ?, ?, ?, '', 0, 0, NULL, NULL, ?, ?)`,
  );
  const insertInstructor = db.prepare("INSERT INTO class_instructors (id, class_id, user_id, label) VALUES (?, ?, NULL, ?)");
  const insertTechnique = db.prepare(
    `INSERT INTO class_techniques (id, class_id, technique_id, sort_order, class_specific_notes, is_concept, created_at)
     VALUES (?, ?, ?, ?, ?, 0, ?)`,
  );
  const insertSearch = db.prepare("INSERT INTO class_search (class_id, title, body) VALUES (?, ?, ?)");
  let created = 0;
  for (const plan of classes) {
    if (classExists.get(plan.id)) continue;
    const found: { id: string; name: string; notes: string }[] = [];
    for (const item of plan.techniques) {
      const row = findTechnique.get(item.slug) as { id: string; name: string } | undefined;
      if (row && !found.some((entry) => entry.id === row.id)) found.push({ ...row, notes: item.notes });
    }
    if (!found.length) continue;
    const stamp = nowIso();
    insertClass.run(
      plan.id,
      plan.title,
      plan.classDate,
      plan.startTime,
      plan.endTime,
      plan.classType,
      plan.description,
      plan.objectives,
      plan.notes,
      plan.warmupNotes,
      stamp,
      stamp,
    );
    insertInstructor.run(newId("ins"), plan.id, "Tal");
    found.forEach((item, index) => insertTechnique.run(newId("ct"), plan.id, item.id, index, item.notes, stamp));
    const body = [plan.description, plan.objectives, plan.notes, plan.warmupNotes, found.map((item) => item.name).join("\n"), "Tal"].join("\n");
    insertSearch.run(plan.id, plan.title, body);
    created += 1;
  }
  return created;
}
