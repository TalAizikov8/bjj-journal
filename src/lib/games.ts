/**
 * Ecological (constraints-led) games for groups of related techniques.
 * Games live in code, not the database: they are reference material for classes, shelves and techniques,
 * so there is nothing to migrate and nothing in the journal can be overwritten.
 * Techniques and shelves are referenced by slug; a slug that is not in the journal is simply not linked.
 */

export type GameVideo = { url: string; title: string; note: string };

export type Game = {
  slug: string;
  name: string;
  area: string;
  summary: string;
  shelves: { slug: string; name: string }[];
  techniques: string[];
  start: string;
  goals: { player: string; goal: string; wins: string }[];
  rules: string[];
  rounds: string;
  easier: string[];
  harder: string[];
  watch: string[];
  video?: GameVideo;
  classes?: string[];
};

const BODY_LOCK_GAMES_VIDEO: GameVideo = {
  url: "https://www.youtube.com/watch?v=zPKVq0K0hTc",
  title: "3 games to help you develop your front body lock passing (Ground Game Theory)",
  note: "Three short front body lock games that step from both feet inside, to one foot past, to both feet past. The same ladder as the hierarchy game.",
};

const CLOSED_GUARD_GAMES_VIDEO: GameVideo = {
  url: "https://www.youtube.com/watch?v=ojF-G9JixaI",
  title: "4 Tasked Based Games To RAPIDLY Improve your Closed Guard (The Grapple Lab)",
  note: "Closed guard games built on posture control and inside or outside elbow control, the same ideas behind the side scissor and arm drag.",
};

const ARMBAR_GAME_VIDEO: GameVideo = {
  url: "https://www.youtube.com/watch?v=KsZxvSUyMqM",
  title: "Ecological Dynamics Game - How To Armlock (jamielovesmartialarts)",
  note: "A simple armbar game: the attacker covers the head or body and extends the arm; the defender tries to free the elbow to the floor.",
};

const HALF_GUARD_GAMES_VIDEO: GameVideo = {
  url: "https://www.youtube.com/watch?v=gMeDlLkx-yg",
  title: "FREE Half Guard GAMES For RAPID Improvement (Jordan Teaches Jiujitsu)",
  note: "Half guard games where the bottom player tries to get a leg back between the hips and the top player tries to keep the pin.",
};

const FLOATING_GAME_VIDEO: GameVideo = {
  url: "https://www.youtube.com/watch?v=quH8NfF00Po",
  title: "A BJJ Game Designed to Help You Pass Butterfly Guard (Stephan Kesting / Rob Biernacki)",
  note: "The floating butterfly game: the top player floats on the hooks and looks for hip switches and leg pommels, close to the float passing start.",
};

export const GAMES: Game[] = [
  // Body lock passing
  {
    slug: "win-the-waist",
    name: "Win the Waist",
    area: "Body Lock Passing",
    summary:
      "A hand-fighting game for getting to the front body lock. The passer has to make the waist available and close the lock; the guard player has to keep the hands apart and the elbows home.",
    shelves: [{ slug: "getting-the-body-lock", name: "Getting the Body Lock" }],
    techniques: [
      "getting-to-a-front-body-lock-creating-waist-exposure",
      "inside-penetration",
      "outside-penetration",
      "head-position-and-pull",
      "arm-position-and-hand-grip",
    ],
    start:
      "Guard player seated or on their back in open guard, passer on the knees in front. Nobody has grips yet.",
    goals: [
      {
        player: "Passer",
        goal: "Get a hand to the mat behind them, pull an elbow wide, or get a knee inside their feet, then lock your hands around the waist.",
        wins: "Hands locked around the waist with your head on their chest or shoulder, held for 3 seconds.",
      },
      {
        player: "Guard player",
        goal: "Keep your elbows tight to your hips and your hands between you, so their hands can never meet.",
        wins: "Stand up, come up on top, or keep the lock from closing for the whole round.",
      },
    ],
    rules: [
      "The passer cannot pass, only lock. Once the lock is held for 3 seconds the round is over.",
      "The guard player cannot submit or take the back. They can frame, grip the passer's hands, scoot away or stand.",
      "No slams or jumping guard. Keep it to hand fighting and entries.",
    ],
    rounds: "90-second rounds. Reset to the start whenever someone wins, or when the guard player stands up out of range.",
    easier: [
      "Guard player starts with hands on the floor behind them, so the waist is already exposed.",
      "Passer starts with one hand already on the waist.",
    ],
    harder: [
      "Guard player may use two-on-one grips on the passer's wrists.",
      "Passer must enter with a knee inside their feet (inside penetration), not from the outside.",
    ],
    watch: [
      "Does the passer create waist exposure first, or dive in while the elbows are still tight?",
      "Forehead on the inside of a front shoulder, off line, pushing while the arms pull them in.",
      "Does the guard player let a hand get pushed to the mat without fighting it back?",
    ],
    classes: ["body-lock-passing-1-getting-and-passing"],
  },
  {
    slug: "climb-the-hierarchy",
    name: "Climb the Hierarchy",
    area: "Body Lock Passing",
    summary:
      "A ladder game from the front body lock. The passer tries to get from both of their feet inside, to one foot in, to a knee in front, to no knees in front. The guard player tries to put feet back in.",
    shelves: [{ slug: "passing-from-the-body-lock", name: "Passing From the Body Lock" }],
    techniques: [
      "the-hierarchy-of-body-lock-positions",
      "the-step-over-method",
      "the-knee-drive-method",
      "the-double-shin-method",
      "the-leg-scissor-method",
    ],
    start: "Front body lock locked, guard player on their back with both feet (butterfly hooks) inside the passer's legs.",
    goals: [
      {
        player: "Passer",
        goal: "Work up the ladder: get past one foot, then get to only a knee in front, then get both knees out from in front of you.",
        wins: "Both of your knees are past their knees, chest to chest, held for 3 seconds.",
      },
      {
        player: "Guard player",
        goal: "Keep feet inside, and put back any foot the passer gets past.",
        wins: "Get both feet back inside, sit up, unlock their hands, or come up on top.",
      },
    ],
    rules: [
      "The passer keeps the hands locked the whole round.",
      "The guard player keeps their back on the mat as much as they can, but may sit up to break the lock.",
      "Call out the rung you are on (both in, one in, knee only, none) so both players feel the ladder.",
    ],
    rounds: "2-minute rounds. Reset to both feet inside after each win.",
    easier: ["Start with the passer already past one foot.", "Guard player may not sit up."],
    harder: [
      "Start with both feet inside and let the guard player use frames on the elbows.",
      "Passer must finish with knee at the tailbone and no back step (see the landing game in Part 2).",
    ],
    watch: [
      "Is the passer lowering their knee with a staggered sprawl, or trying to muscle over a high knee?",
      "Head position: forehead driving, pulling them in, not letting them sit up.",
      "Does the guard player keep a sticky hook, or let the feet drift out?",
    ],
    video: BODY_LOCK_GAMES_VIDEO,
    classes: ["body-lock-passing-1-getting-and-passing", "body-lock-passing-2-follow-ups-and-side-body-lock"],
  },
  {
    slug: "feet-back-in",
    name: "Feet Back In",
    area: "Body Lock Passing",
    summary:
      "The guard player's side of body lock passing, played as retention. Bottom starts flattened in the lock and has to free the hands, forward shift and get the feet back in front.",
    shelves: [
      { slug: "preventing-body-lock-passing", name: "Preventing Body Lock Passing" },
      { slug: "passing-from-the-body-lock", name: "Passing From the Body Lock" },
    ],
    techniques: [
      "stopping-the-initial-lock",
      "forward-shifting",
      "freeing-trapped-hands-to-forward-shift",
      "blocking-a-knee-and-forward-shifting",
      "off-balance-vs-double-unders",
      "off-balance-vs-a-tight-waist",
    ],
    start: "Passer has a front body lock and the guard player is flat on their back, feet not yet cleared.",
    goals: [
      {
        player: "Guard player",
        goal: "Free your hands, make an angle, and get your feet or knees back between you.",
        wins: "Both feet back in front, or sit up and face them, held for 3 seconds.",
      },
      {
        player: "Passer",
        goal: "Keep them flat and keep their feet from coming back inside.",
        wins: "Pass to side control or chest-to-chest half guard and hold for 3 seconds.",
      },
    ],
    rules: [
      "No submissions for either player.",
      "Passer keeps the lock; they may switch to a tight waist.",
      "Guard player may not stand up; the game is about recovering guard on the mat.",
    ],
    rounds: "90-second rounds, reset when either player wins.",
    easier: ["Guard player starts with both hands free on the passer's triceps."],
    harder: ["Guard player starts with one or both arms trapped.", "Passer starts already past one foot."],
    watch: [
      "Does the bottom player free trapped hands before trying to shift?",
      "Forward shift timed to when the passer's hips rise to step.",
      "Thumb post inside the knee to stop the step over.",
    ],
    classes: ["body-lock-passing-1-getting-and-passing"],
  },
  {
    slug: "land-flush",
    name: "Land Flush",
    area: "Body Lock Passing",
    summary:
      "A finishing game. The passer starts nearly past and has to land chest to chest with the knee at the tailbone, never back stepping. The bottom player tries to roll them or recover a hook.",
    shelves: [{ slug: "passing-from-the-body-lock", name: "Passing From the Body Lock" }],
    techniques: [
      "avoiding-the-back-step",
      "stepping-over-to-mount-from-a-body-lock-pass",
      "the-kick-out-method",
      "the-knee-cut-method",
      "the-shoelace-method",
    ],
    start:
      "Front body lock, passer already past one of the guard player's legs (chest-to-chest half guard), lead leg over.",
    goals: [
      {
        player: "Passer",
        goal: "Finish the pass and land with your pelvis on the mat, head forward on their shoulder and knee at their tailbone.",
        wins: "Side control, knee on belly or mount held for 3 seconds, with no back step.",
      },
      {
        player: "Guard player",
        goal: "Make them post high or step back, then bridge, roll or bring a hook back in.",
        wins: "Sweep them, recover half or full guard, or make them back step and roll them.",
      },
    ],
    rules: [
      "A back step by the passer (trail leg stepping back, hips high) counts as a loss for the passer, even if they stay on top.",
      "Hands stay locked until the passer has landed.",
      "No submissions.",
    ],
    rounds: "60 to 90-second rounds. Reset to the start after each win.",
    easier: ["Bottom player does not bridge hard, only tries to recover hooks."],
    harder: [
      "Bottom player starts with a sticky butterfly hook on the trail leg.",
      "Passer must go straight to mount after landing.",
    ],
    watch: [
      "Trail leg scissoring through, not stepping back.",
      "Head coming forward to the shoulder as they land.",
      "Against a sticky hook, sitting through toward the head, never toward the legs.",
    ],
    classes: ["body-lock-passing-2-follow-ups-and-side-body-lock"],
  },
  {
    slug: "high-hip-or-low-knee",
    name: "High Hip or Low Knee",
    area: "Body Lock Passing",
    summary:
      "Two ways past a stubborn knee: lower their knee, or raise your own hip. The passer picks the one that fits, and the bottom player keeps the knee high and hooks in.",
    shelves: [{ slug: "passing-from-the-body-lock", name: "Passing From the Body Lock" }],
    techniques: [
      "the-high-hip-scissor-method",
      "high-hip-scissor-from-double-shin",
      "the-double-shin-method",
      "lumbar-lock-to-high-lock",
    ],
    start: "Front body lock with the guard player on their back, knees high, one or both butterfly hooks in.",
    goals: [
      {
        player: "Passer",
        goal: "Either trap a shin and lower their knee, or get your hip high and surf over the knee.",
        wins: "Past their knees to side control or chest-to-chest half guard, held for 3 seconds.",
      },
      {
        player: "Guard player",
        goal: "Keep your knees high to your chest and your hooks sticky so neither route opens.",
        wins: "Keep guard for the round, sit up, or come on top.",
      },
    ],
    rules: [
      "Passer keeps the lock. Switching from lumbar lock to high lock is allowed.",
      "No submissions.",
      "After each round, the passer says which route they used and why.",
    ],
    rounds: "2-minute rounds, reset to the start after each win.",
    easier: ["Guard player keeps knees high but does not hook actively."],
    harder: ["Guard player may frame on the passer's elbows and shoulders.", "Passer must use the high hip route only."],
    watch: [
      "Knee at the tailbone before trying to go high.",
      "Head moving across to float over the knee.",
      "Trail leg kept back and scissored past the hook.",
    ],
    classes: ["body-lock-passing-2-follow-ups-and-side-body-lock"],
  },
  {
    slug: "lock-or-tight-waist",
    name: "Lock or Tight Waist",
    area: "Body Lock Passing",
    summary:
      "The body lock and tight waist as one system. The passer switches between locked hands and a tight waist to get past the knee; the bottom player uses the moment the hands open.",
    shelves: [{ slug: "tight-waist-and-body-lock", name: "Tight Waist and Body Lock" }],
    techniques: ["switching-between-body-lock-and-tight-waist", "the-switching-tight-waist"],
    start: "Passer in a front body lock or tight waist, guard player on their side or back with a knee in front.",
    goals: [
      {
        player: "Passer",
        goal: "Use the lock to pull them in and the tight waist to get your elbow inside their knee and step over.",
        wins: "Pass to side control or mount, held for 3 seconds.",
      },
      {
        player: "Guard player",
        goal: "When their hands open, fight the elbow inside your knee and get your legs back in front.",
        wins: "Recover guard with feet in front, or off-balance them and come on top.",
      },
    ],
    rules: [
      "Passer must switch between lock and tight waist at least once per round.",
      "No submissions.",
    ],
    rounds: "90-second rounds, reset after each win.",
    easier: ["Guard player stays flat and only tries to keep the knee in front."],
    harder: ["Guard player may come up to their knees when the hands open."],
    watch: [
      "Elbow inside the knee before stepping over.",
      "Hands opening to post or strip, then going back to the lock.",
      "Switching the tight waist to the other side when they curl to elbow escape.",
    ],
    classes: ["body-lock-passing-2-follow-ups-and-side-body-lock"],
  },
  {
    slug: "outside-the-knee",
    name: "Outside the Knee",
    area: "Body Lock Passing",
    summary:
      "A side body lock game. The passer tries to get to the outside of the guard player's knee and ride the legs; the guard player tries to get a knee back in front or sit up.",
    shelves: [{ slug: "side-body-lock", name: "Side Body Lock" }],
    techniques: [
      "countering-a-forward-shift",
      "entering-a-side-body-lock",
      "side-body-lock-leg-riding",
      "passing-from-a-side-body-lock",
    ],
    start: "Guard player seated or on their back in butterfly or seated guard, passer on the knees in front with a body lock or underhooks.",
    goals: [
      {
        player: "Passer",
        goal: "Get your chest to the outside of their knee, so neither knee is around you, and lock the side body lock.",
        wins: "Side body lock held for 3 seconds, or a pass to side control or mount.",
      },
      {
        player: "Guard player",
        goal: "Keep at least one knee between you, and sit back up to face them if they get outside.",
        wins: "Keep a knee in front for the round, recover guard facing them, or come on top.",
      },
    ],
    rules: [
      "Passer may not take the back; the goal is the side body lock and the pass.",
      "No submissions.",
      "If the guard player forward shifts, the passer should answer by getting outside the knee, not by holding the front lock.",
    ],
    rounds: "2-minute rounds, reset after each win.",
    easier: ["Start with the passer already at the outside of one knee."],
    harder: ["Guard player starts seated with good posture and frames."],
    watch: [
      "Sweeping their knee to the centre line, elbows down, head on the shoulder.",
      "Knee behind their knee so it cannot come back inside.",
      "Riding the legs and taking time rather than racing to the back.",
    ],
    classes: ["body-lock-passing-2-follow-ups-and-side-body-lock"],
  },

  // Float passing
  {
    slug: "crash-the-centre",
    name: "Crash the Centre",
    area: "Float Passing",
    summary:
      "A game for reaching the float start position. The passer tries to separate the feet, get a foot inside and crash in; the guard player tries to keep feet together or push them away.",
    shelves: [{ slug: "float-passing-leg-pummeling", name: "Float Passing / Leg Pummeling" }],
    techniques: ["getting-to-the-start-position"],
    start: "Guard player on their back in open or butterfly guard, passer standing or on the knees in front.",
    goals: [
      {
        player: "Passer",
        goal: "Separate their feet, step the lead foot inside, stuff any pushing foot, and put both hands above their shoulders.",
        wins: "Float start position held for 3 seconds: one foot inside, one outside, hands above the shoulder line.",
      },
      {
        player: "Guard player",
        goal: "Keep your feet in front, push on their knees or hips, or get both feet inside their legs.",
        wins: "Keep them out for the round, sit up, or get both feet inside for an ashi entry.",
      },
    ],
    rules: ["The passer stops at the start position; no pommeling yet.", "No submissions."],
    rounds: "60-second rounds, reset after each win.",
    easier: ["Guard player keeps feet together and does not push."],
    harder: ["Guard player actively pushes with a foot on the knee, thigh or hip."],
    watch: [
      "Separating the feet before stepping in.",
      "Stuffing the pushing foot with a hand on the knee and a hand on the shin.",
      "Hands above the shoulder line, not on the hips.",
    ],
    video: FLOATING_GAME_VIDEO,
  },
  {
    slug: "pommel-through",
    name: "Pommel Through",
    area: "Float Passing",
    summary:
      "From the float start, the passer tries to pommel a leg through and settle on top. The guard player reacts with their legs and frames, which decides which pommel fits.",
    shelves: [{ slug: "float-passing-leg-pummeling", name: "Float Passing / Leg Pummeling" }],
    techniques: [
      "inside-pommel-pass",
      "outside-pommel-pass",
      "cross-knee-pommel",
      "front-pommel",
      "cross-foot-pommel",
      "pommel-to-knee-cut",
      "finishing-a-pommel-pass-alternate-method",
    ],
    start: "Float start position: one foot inside, one outside, hands above the shoulder line, chest floating over the hips.",
    goals: [
      {
        player: "Passer",
        goal: "Pommel through their legs with whichever pommel their reaction gives you, and settle on top.",
        wins: "Knee on belly, side control or mount held for 3 seconds.",
      },
      {
        player: "Guard player",
        goal: "Keep your knees connected to your chest, frame, and bring your legs back in.",
        wins: "Recover guard with legs in front, get to 50-50 and stay there, or come on top.",
      },
    ],
    rules: ["Passer keeps the hands high unless the guard player frames on the upper body.", "No submissions."],
    rounds: "90-second rounds, reset to the float start after each win.",
    easier: ["Guard player only uses legs, no hand frames."],
    harder: ["Guard player frames on the chest and pushes the knee.", "Passer must finish with a hand assist when legs come back in."],
    watch: [
      "Pommel leg kept light.",
      "Letting the reaction choose: inside foot if the leg stays, front pommel if it lifts, cross foot if the knees feel like cement.",
      "Closing the door on 50-50 before going forward.",
    ],
  },

  // Half guard retention
  {
    slug: "hook-back-in",
    name: "Hook Back In",
    area: "Half Guard Retention",
    summary:
      "Bottom half guard retention. The bottom player tries to get the butterfly hook back in and recover guard; the top player tries to keep the pin and pass.",
    shelves: [
      { slug: "recovering-from-half-guard", name: "Recovering From Half Guard" },
      { slug: "using-butterfly", name: "Using Butterfly" },
    ],
    techniques: [
      "inserting-a-butterfly-hook-achilles-wedge",
      "inserting-a-butterfly-hook-bridge-dilemma",
      "recovering-from-butterfly-half-vs-top-head-and-arms",
      "recovering-from-butterfly-half-vs-a-cross-face",
      "recovering-from-butterfly-half-vs-underhook-and-head-wedge",
      "recovering-from-butterfly-vs-near-side-underhook",
      "recovering-from-butterfly-half-vs-over-under",
      "recovering-from-butterfly-half-vs-double-unders",
    ],
    start: "Bottom player in half guard or butterfly half, top player chest to chest with a chosen pressure (cross face, underhook, head and arms).",
    goals: [
      {
        player: "Bottom player",
        goal: "Get the butterfly hook in, then bring a knee or elbow back inside or elevate them.",
        wins: "Full guard or butterfly guard recovered, or a sweep to top.",
      },
      {
        player: "Top player",
        goal: "Keep your pressure, stop the hook coming in, and pass.",
        wins: "Pass to side control, knee on belly or mount held for 3 seconds.",
      },
    ],
    rules: ["No submissions.", "Top player picks one pressure at the start and keeps it as long as it works."],
    rounds: "2-minute rounds, reset after each win. Change the top pressure each round.",
    easier: ["Top player holds the position but does not try to pass."],
    harder: ["Top player passes actively and may switch pressures."],
    watch: [
      "Achilles wedge when the knee is up, bridge dilemma when it stays down.",
      "Off-balancing toward the side where their base is weak.",
      "Using their push-back as momentum the other way.",
    ],
    video: HALF_GUARD_GAMES_VIDEO,
  },
  {
    slug: "last-second-save",
    name: "Last-Second Save",
    area: "Half Guard Retention",
    summary:
      "Late escapes. The top player starts already past the legs; the bottom player has to get a knee or elbow back inside before the pin settles.",
    shelves: [
      { slug: "late-escapes", name: "Late Escapes" },
      { slug: "reverse-underhook-recovery", name: "Reverse Underhook Recovery" },
      { slug: "knee-levers-and-butterfly-hooks", name: "Knee Levers and Butterfly Hooks" },
    ],
    techniques: [
      "late-escape-vs-top-head-and-arm",
      "late-escape-vs-underhook-and-head-wedge",
      "late-escape-vs-cross-face-and-back-step",
      "late-escape-vs-near-side-underhook",
      "recovering-vs-reverse-underhook-back-step-pass",
      "recovering-vs-reverse-underhook-over-the-head",
      "the-knee-lever",
    ],
    start: "Top player has passed the legs to side control or is sliding to mount, with a chosen control (head and arm, cross face, underhook, reverse underhook).",
    goals: [
      {
        player: "Bottom player",
        goal: "Win the inside elbow or knee and bring your legs back in.",
        wins: "Half guard, full guard or butterfly guard recovered.",
      },
      {
        player: "Top player",
        goal: "Settle the pin and keep their knees and elbows out.",
        wins: "Hold side control or mount for 5 seconds.",
      },
    ],
    rules: ["No submissions.", "Top player does not stall standing; they must try to settle."] ,
    rounds: "60-second rounds, reset after each win.",
    easier: ["Top player settles slowly at half resistance."],
    harder: ["Top player starts already in side control with the pin set."],
    watch: [
      "Inside elbow relative to their knee.",
      "Cross shoulder post and tucked jaw against the cross face.",
      "Not turning away and giving the back.",
    ],
  },

  // Closed guard
  {
    slug: "angle-for-the-side-scissor",
    name: "Angle for the Side Scissor",
    area: "Closed Guard",
    summary:
      "From closed guard, the bottom player tries to pull an arm across and get to an angle where the back, the armbar, the triangle or the pendulum sweep is open. The top player tries to square up and free the arm.",
    shelves: [{ slug: "side-scissor", name: "Side Scissor" }],
    techniques: [
      "side-scissor-to-back-take",
      "side-scissor-to-juji-gatame",
      "side-scissor-to-rear-triangle",
      "side-scissor-to-pendulum-sweep",
      "pendulum-sweep-into-front-triangle",
      "pendulum-sweep-into-wrong-way-triangle",
      "pendulum-denied-to-flower-sweep",
      "triangle-escape-to-outside-ashi-garami",
      "leg-entry-threat-back-to-triangle",
    ],
    start: "Closed guard, top player kneeling with inside bicep ties or hands on the chest.",
    goals: [
      {
        player: "Bottom player",
        goal: "Get one of their arms across your centre line and get to an angle on your side.",
        wins: "Back take, sweep to top, or a locked armbar or triangle.",
      },
      {
        player: "Top player",
        goal: "Keep your arms on your own side, square your hips and posture up.",
        wins: "Open the guard and get both knees free, or stand up out of range.",
      },
    ],
    rules: [
      "Top player may open the guard but may not slam or stack hard.",
      "Submissions stop at the lock; partners tap early.",
    ],
    rounds: "2-minute rounds, reset to closed guard after each win.",
    easier: ["Top player starts with one arm already controlled by a two on one."],
    harder: ["Top player may posture and use strong grips to open the guard."],
    watch: [
      "Knee pull to break posture before pulling the arm across.",
      "Pendulum up for head height before attacking.",
      "Following their reaction: arm stays, attack the back; arm pulls out, triangle or sweep.",
    ],
    video: CLOSED_GUARD_GAMES_VIDEO,
  },
  {
    slug: "drag-across",
    name: "Drag Across",
    area: "Closed Guard",
    summary:
      "An arm drag game from closed guard. Bottom tries to drag an arm across and come up; top tries to post and pull the arm back. If one side is denied, switch to the other.",
    shelves: [{ slug: "arm-drag", name: "Arm Drag" }],
    techniques: [
      "arm-drag-to-back-take",
      "arm-drag-to-lat-juji",
      "misdirection-to-opposite-side-pendulum",
      "arm-drag-to-knee-lever",
    ],
    start: "Closed guard, both players holding wrists or with hands free.",
    goals: [
      {
        player: "Bottom player",
        goal: "Drag one of their arms across your body and come up behind them or to an armbar.",
        wins: "Back take, sweep, or a locked armbar.",
      },
      {
        player: "Top player",
        goal: "Post the free hand, pull the dragged arm back, and keep your posture.",
        wins: "Open the guard or keep your arms back for the round.",
      },
    ],
    rules: ["Bottom may switch sides if the first drag is stopped.", "Submissions stop at the lock."],
    rounds: "90-second rounds, reset after each win.",
    easier: ["Top player does not post, only tries to pull the arm back."],
    harder: ["Top player may open the guard and step into half guard."],
    watch: [
      "Elbow raised on the drag, knee pull for posture.",
      "Reaching over the lat to hold the arm across.",
      "Switching to the other side when they post on the shoulder.",
    ],
  },
  {
    slug: "keep-the-arm",
    name: "Keep the Arm",
    area: "Closed Guard",
    summary:
      "A top lock armbar game. Bottom tries to isolate an arm and finish or follow up; top tries to free the elbow, stack or stand.",
    shelves: [{ slug: "top-lock-arm-bar", name: "Top Lock Arm Bar" }],
    techniques: [
      "top-lock-arm-bar",
      "arm-bar-stack-roll-through",
      "stacked-arm-bar-to-triangle-or-legs",
      "arm-bar-stand-up-roll-through",
      "figure-four-top-lock-to-arm-bar",
    ],
    start: "Closed guard, bottom player with a two on one on one elbow.",
    goals: [
      {
        player: "Bottom player",
        goal: "Bring their elbow inside, get your legs over into the top lock, and finish the armbar or follow up if they defend.",
        wins: "Armbar or triangle locked, or a roll-through to top.",
      },
      {
        player: "Top player",
        goal: "Keep your elbow out, lock your hands, stack or stand to pull the arm free.",
        wins: "Free the arm and recover posture, or open the guard and pass.",
      },
    ],
    rules: ["Partners tap early on armbars.", "Top player may stack but not slam."],
    rounds: "90-second rounds, reset to closed guard after each win.",
    easier: ["Top player defends only with grips, no stacking or standing."],
    harder: ["Top player stacks and stands freely."],
    watch: [
      "Wrist-to-wrist grip so they cannot figure four.",
      "Knee above the ear on the leg over.",
      "Following the defence: stack means roll-through or triangle, standing means the ankle grip.",
    ],
    video: ARMBAR_GAME_VIDEO,
  },
  {
    slug: "wrist-and-step-up",
    name: "Wrist and Step Up",
    area: "Closed Guard",
    summary:
      "Top player puts hands on the stomach and may step a leg up to open the guard. Bottom uses the wrists and the step up to attack the armbar or flower sweep.",
    shelves: [{ slug: "wrist-control", name: "Wrist Control" }],
    techniques: [
      "wrist-control-to-arm-bar",
      "cross-forearm-grip-to-arm-bar",
      "arm-bar-when-she-steps-a-leg-up",
      "flower-sweep-when-she-steps-a-leg-up",
      "partner-defends-flower-sweep-to-kata-gatame-counter",
    ],
    start: "Closed guard, top player with both hands on the bottom player's stomach.",
    goals: [
      {
        player: "Bottom player",
        goal: "Control a wrist, off-balance them, and attack when they step a leg up.",
        wins: "Armbar locked, sweep to top, or kata gatame control.",
      },
      {
        player: "Top player",
        goal: "Open the guard by stepping a leg up without getting off-balanced, and pull your wrists free.",
        wins: "Open the guard and get to a passing position.",
      },
    ],
    rules: ["Top player must try to open the guard; no stalling.", "Submissions stop at the lock."],
    rounds: "90-second rounds, reset after each win.",
    easier: ["Top player steps up slowly and does not pull the hands free hard."],
    harder: ["Top player may stand to open."] ,
    watch: [
      "Knee pull right after grabbing the wrist.",
      "Timing the attack as the leg comes up.",
      "When they post against the flower sweep, switching to the counter.",
    ],
  },
  {
    slug: "head-offline",
    name: "Head Offline",
    area: "Closed Guard",
    summary:
      "Pinch headlock game. When top tries to stand, bottom pulls the knees and locks the head offline, then sweeps, levers or goes to the back. Top tries to keep the head centred and posture.",
    shelves: [{ slug: "pinch-headlock", name: "Pinch Headlock" }],
    techniques: [
      "knee-pull-to-pinch-headlock",
      "pinch-headlock-to-the-back",
      "pinch-headlock-to-flower-sweep",
      "switch-to-sumi-gaeshi-when-she-defends-the-flower-sweep",
      "pinch-headlock-to-knee-lever",
    ],
    start: "Closed guard, top player with inside bicep ties, about to stand to open.",
    goals: [
      {
        player: "Bottom player",
        goal: "As they stand, knee pull, lock the pinch headlock and keep their head offline.",
        wins: "Sweep to top, back take, or knee lever.",
      },
      {
        player: "Top player",
        goal: "Stand with your head centred, free your head and open the guard.",
        wins: "Stand up and open the guard, or pass.",
      },
    ],
    rules: ["Top player must stand to open at some point in the round.", "No slamming."],
    rounds: "90-second rounds, reset after each win.",
    easier: ["Top player stands slowly and does not fight the head."],
    harder: ["Top player fights hands and postures hard."],
    watch: [
      "Knee pull timed to when their head leans over.",
      "Left elbow high, above their shoulder line, on the sweeps.",
      "Switching to sumi gaeshi when they post against the flower sweep.",
    ],
  },
  {
    slug: "clamp-the-arm",
    name: "Clamp the Arm",
    area: "Closed Guard",
    summary:
      "Clamp game. Bottom tries to trap an arm in the clamp and finish ude gatame or follow up; top tries to slip the arm free and posture.",
    shelves: [{ slug: "clamp", name: "Clamp" }],
    techniques: [
      "pinch-headlock-to-the-clamp",
      "clamp-to-ude-gatame",
      "failed-ude-gatame-to-back-take",
      "failed-ude-gatame-to-arm-bar",
    ],
    start: "Closed guard or pinch headlock, top player starting to stand.",
    goals: [
      {
        player: "Bottom player",
        goal: "Take the clamp on one arm, then finish ude gatame, or take the back or armbar if the arm slips.",
        wins: "Submission locked, back take, or coming on top.",
      },
      {
        player: "Top player",
        goal: "Keep your arms free or slip the trapped arm by, and posture or stand.",
        wins: "Free the arm and open the guard, or pass.",
      },
    ],
    rules: ["Partners tap early on shoulder locks.", "No slamming."],
    rounds: "90-second rounds, reset after each win.",
    easier: ["Start already in the clamp."],
    harder: ["Start in closed guard and earn the clamp."] ,
    watch: [
      "Knee clamping the shoulder.",
      "If the arm slips by, holding the elbow so it cannot come back across.",
      "Getting up faster than they do for the back take.",
    ],
  },
  {
    slug: "which-way-they-turn",
    name: "Which Way They Turn",
    area: "Closed Guard",
    summary:
      "Overhook clamp game. Bottom holds the overhook clamp and picks the attack based on how top turns: lat juji, kimura, omoplata, triangle or te gatame. Top tries to turn safely and escape.",
    shelves: [{ slug: "overhook-clamp", name: "Overhook Clamp" }],
    techniques: [
      "knee-pull-to-overhook-clamp",
      "overhook-clamp-to-lat-juji",
      "overhook-clamp-to-kimura",
      "overhook-clamp-to-omoplata",
      "omoplata-into-legs",
      "overhook-clamp-to-triangle",
      "overhook-clamp-to-te-gatame",
    ],
    start: "Bottom player in the overhook clamp, top player kneeling or standing in the guard.",
    goals: [
      {
        player: "Bottom player",
        goal: "Keep the arm clamped and attack according to which way they turn.",
        wins: "Any submission locked, or a leg entry from the omoplata.",
      },
      {
        player: "Top player",
        goal: "Free the clamped arm, keep your posture, and escape without giving an opening.",
        wins: "Free the arm and open or pass the guard.",
      },
    ],
    rules: ["Partners tap early on shoulder locks.", "Bottom player says out loud which way top turned after each round."],
    rounds: "90-second rounds, reset to the overhook clamp after each win.",
    easier: ["Top player turns slowly in one direction only."],
    harder: ["Start in closed guard; bottom must first get to the overhook clamp."],
    watch: [
      "Arm clamped into the armpit.",
      "They turn away: omoplata. They turn in: triangle. They face up or stand: te gatame.",
      "Hips driving forward on the finishes.",
    ],
  },
  {
    slug: "hold-the-figure-four",
    name: "Hold the Figure Four",
    area: "Closed Guard",
    summary:
      "Reverse figure four game. Bottom tries to lock and keep the reverse figure four grip and turn it into the clamp or the side scissor; top tries to peel the grip and straighten the arm.",
    shelves: [{ slug: "reverse-figure-4", name: "Reverse Figure 4" }],
    techniques: ["reverse-figure-4-grip", "reverse-figure-4-to-clamp", "reverse-figure-4-elbow-pass"],
    start: "Closed guard, bottom player holding one of top player's wrists.",
    goals: [
      {
        player: "Bottom player",
        goal: "Lock the reverse figure four with the palm-up grip, keep it, and move to the clamp or side scissor.",
        wins: "Reach the clamp or side scissor and hold it, or finish an attack from there.",
      },
      {
        player: "Top player",
        goal: "Peel the grip, straighten your arm, and keep your elbow in.",
        wins: "Break the grip and posture, or open the guard.",
      },
    ],
    rules: ["Bottom player may re-grip if the grip is peeled.", "No submissions needed to win; reaching the next position counts."],
    rounds: "60 to 90-second rounds, reset after each win.",
    easier: ["Start with the reverse figure four already locked."],
    harder: ["Top player uses the second hand to peel."] ,
    watch: [
      "Palm-up (supinated) grip.",
      "Covering the grip with their body mass.",
      "Knee pull to feed the arm by when the elbow stays in.",
    ],
  },
];

export function findGame(slug: string) {
  return GAMES.find((game) => game.slug === slug);
}

export function gamesForTechnique(techniqueSlug: string) {
  return GAMES.filter((game) => game.techniques.includes(techniqueSlug));
}

export function gamesForShelf(systemSlug: string) {
  return GAMES.filter((game) => game.shelves.some((shelf) => shelf.slug === systemSlug));
}

export function gamesForClass(classId: string) {
  return GAMES.filter((game) => game.classes?.includes(classId));
}

export function gameAreas() {
  const areas: { area: string; games: Game[] }[] = [];
  for (const game of GAMES) {
    const found = areas.find((item) => item.area === game.area);
    if (found) found.games.push(game);
    else areas.push({ area: game.area, games: [game] });
  }
  return areas;
}
