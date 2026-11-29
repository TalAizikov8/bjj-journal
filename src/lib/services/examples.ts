import { audit } from "../audit";
import { all, countOf, get, run, tx } from "../db";
import { PermissionError } from "../errors";
import { reindexClass, reindexTechnique } from "../search-index";
import { hasSeedRun, markSeedRun } from "../settings";
import { newId, nowIso, slugify, uniqueSlug } from "../slug";
import type { Actor } from "../types";

type DemoTechnique = {
  id: string;
  name: string;
  summary: string;
  explanation: string;
  steps: string[];
  details: string[];
  mistakes: string[];
  types: string[];
  gi: "gi" | "nogi" | "both";
  difficulty: string;
  systems: string[];
  primarySystem: string;
  categories: string[];
  primaryCategory: string;
  tags: string[];
  alternate?: string[];
};

const TECHNIQUES: DemoTechnique[] = [
  {
    id: "ex_posture",
    name: "Closed Guard Posture Break",
    summary: "Break the opponent's upright posture so the hips can move.",
    explanation: "Everything from closed guard starts with the angle of their spine. If they are tall and their hips are back, sweeps and submissions have nothing to push against.\n\nUse the sleeve or wrist and a collar or neck tie to bring the head forward, then keep the hips glued while you choose the next attack.",
    steps: ["Get a same-side sleeve and a cross collar, or a wrist and a neck tie.", "Put a foot on the hip and extend just enough to make them post.", "Bring the head below your chin line and re-close the guard."],
    details: ["The break is a direction, not a yank.", "Stay on your side so you are not flat."],
    mistakes: ["Breaking posture and then letting them rebuild it.", "Opening the guard before the head is forward."],
    types: ["control"],
    gi: "gi",
    difficulty: "beginner",
    systems: ["sys_guard-system"],
    primarySystem: "sys_guard-system",
    categories: ["cat_guard-system_closed-guard"],
    primaryCategory: "cat_guard-system_closed-guard",
    tags: ["connection", "lapel"],
    alternate: ["Posture break"],
  },
  {
    id: "ex_hipbump",
    name: "Hip Bump Sweep",
    summary: "Sit up to the side and sweep when they posture too tall.",
    explanation: "When the posture break fails and they stand their hips back, sitting up removes the space they were using. The sweep is the follow-up, not a separate idea.",
    steps: ["Open the guard and post the outside hand.", "Sit up toward the trapped arm.", "Chop the posting arm and drive the chest over their shoulder."],
    details: ["Look over the shoulder you are sweeping toward.", "If they post the far hand, switch to the kimura or guillotine."],
    mistakes: ["Sitting straight up into their chest.", "Leaving the posting hand on the mat."],
    types: ["sweep"],
    gi: "both",
    difficulty: "beginner",
    systems: ["sys_guard-system"],
    primarySystem: "sys_guard-system",
    categories: ["cat_guard-system_closed-guard"],
    primaryCategory: "cat_guard-system_closed-guard",
    tags: ["movement"],
    alternate: ["Hip bump"],
  },
  {
    id: "ex_scissor",
    name: "Scissor Sweep",
    summary: "A classic closed-guard sweep that uses the shin as a lever.",
    explanation: "Load them onto the shin across the belly and cut the knee across. The collar grip keeps them from posturing out of the angle.",
    steps: ["Break posture and angle to one hip.", "Plant the shin across the belt line.", "Chop the arm and extend the bottom leg."],
    details: ["The top knee points to the armpit, not the hip.", "Pull the collar toward the hip you are turning onto."],
    mistakes: ["Both legs scissorsing at once with no angle.", "Letting the knee slide down to the thigh."],
    types: ["sweep"],
    gi: "gi",
    difficulty: "beginner",
    systems: ["sys_guard-system"],
    primarySystem: "sys_guard-system",
    categories: ["cat_guard-system_closed-guard"],
    primaryCategory: "cat_guard-system_closed-guard",
    tags: ["lapel"],
  },
  {
    id: "ex_kimura",
    name: "Kimura from Closed Guard",
    summary: "Figure-four the arm when they post or reach inside.",
    explanation: "The kimura here is a posture break that becomes a submission. Control the wrist to the mat before you reach for the figure-four.",
    steps: ["Choose the arm that is reaching or posting.", "Shoot the top hand over the tricep and connect the figure-four.", "Turn to your side and walk the wrist toward the hip."],
    details: ["Keep their posture broken the whole time.", "The finish is toward the feet, not straight out to the side."],
    mistakes: ["Reaching over the arm before the wrist is controlled.", "Staying flat and letting them stack."],
    types: ["submission"],
    gi: "both",
    difficulty: "intermediate",
    systems: ["sys_guard-system"],
    primarySystem: "sys_guard-system",
    categories: ["cat_guard-system_closed-guard"],
    primaryCategory: "cat_guard-system_closed-guard",
    tags: ["finishing"],
    alternate: ["Double wristlock"],
  },
  {
    id: "ex_armbar",
    name: "Armbar from Closed Guard",
    summary: "Turn the angle, lock the hips, and finish the straight arm.",
    explanation: "The armbar from closed guard is a change of angle. The hips have to face the arm, and the leg across the face has to be heavy before you extend.",
    steps: ["Control the wrist and the posture.", "Plant the foot and turn the hips toward the arm.", "Swing the leg over the head and pinch the knees.", "Extend the hips while the thumb points up."],
    details: ["Pinch the knees before you pull the arm.", "If they stack, underhook the leg and come back to the hip bump."],
    mistakes: ["Extending the arm while still square.", "Crossing the ankles instead of pinching the knees."],
    types: ["submission"],
    gi: "both",
    difficulty: "intermediate",
    systems: ["sys_guard-system", "sys_mount"],
    primarySystem: "sys_guard-system",
    categories: ["cat_guard-system_closed-guard", "cat_mount_submissions"],
    primaryCategory: "cat_guard-system_closed-guard",
    tags: ["finishing"],
    alternate: ["Juji gatame", "Straight armbar"],
  },
  {
    id: "ex_kneeshield",
    name: "Knee Shield",
    summary: "A frame across the chest that keeps the top player from settling.",
    explanation: "The knee shield is a position, not a pause. The bottom knee crosses the chest, the top leg controls the hip, and the inside arm is ready to underhook or frame.",
    steps: ["Get to your side and bring the bottom knee to the near shoulder.", "Hook or frame the far hip with the top leg.", "Keep the head off the mat and the elbow tight."],
    details: ["The knee points at the far shoulder, not straight up.", "Do not let the top player crossface the jaw past the shoulder."],
    mistakes: ["Lying flat with the knee on the belly.", "Reaching for a sleeve and giving up the frame."],
    types: ["control"],
    gi: "both",
    difficulty: "beginner",
    systems: ["sys_half-guard"],
    primarySystem: "sys_half-guard",
    categories: ["cat_half-guard_knee-shield"],
    primaryCategory: "cat_half-guard_knee-shield",
    tags: ["connection"],
    alternate: ["Knee shield half guard"],
  },
  {
    id: "ex_oldschool",
    name: "Old School Sweep",
    summary: "Come up on the underhook and take the outside angle.",
    explanation: "Once the underhook is deep, come to a knee and step the outside foot. The sweep is the angle of your chest against their shoulder, not a lift.",
    steps: ["Secure the underhook and the far knee or hip.", "Post the outside hand and come to a knee.", "Step the outside foot past their hip and drive across."],
    details: ["Head on the outside of their arm.", "If they whizzer hard, return to the knee shield instead of forcing it."],
    mistakes: ["Coming up square into a crossface.", "Leaving the trailing leg trapped."],
    types: ["sweep"],
    gi: "gi",
    difficulty: "intermediate",
    systems: ["sys_half-guard"],
    primarySystem: "sys_half-guard",
    categories: ["cat_half-guard_sweeps", "cat_half-guard_underhook"],
    primaryCategory: "cat_half-guard_sweeps",
    tags: ["movement"],
  },
  {
    id: "ex_kneecut",
    name: "Knee Cut Pass",
    summary: "Slice the knee through the middle and settle into side control.",
    explanation: "The knee cut works when the near hip is pinned and the head is on the side you are passing toward. The knee does not hop over the leg. It replaces the space the knee shield was using.",
    steps: ["Control the near hip and the collar or head.", "Turn your toes in and point the knee to the far hip.", "Slide the knee through as you lower the hip.", "Clear the leg and connect chest to chest."],
    details: ["Head goes to the mat on the side you pass.", "If the knee shield is strong, win the inside biceps first."],
    mistakes: ["Passing with the hips high.", "Looking away from the direction of the pass."],
    types: ["pass"],
    gi: "both",
    difficulty: "intermediate",
    systems: ["sys_half-guard", "sys_transitions"],
    primarySystem: "sys_half-guard",
    categories: ["cat_half-guard_passing", "cat_transitions_guard-passing-transitions"],
    primaryCategory: "cat_half-guard_passing",
    tags: ["connection"],
    alternate: ["Knee slice"],
  },
  {
    id: "ex_seatbelt",
    name: "Seatbelt Control",
    summary: "Chest to back, over-under grip, and the hips below theirs.",
    explanation: "The seatbelt is the handle that makes the rest of the back system honest. The top arm goes over the shoulder, the bottom arm under the armpit, and the hands meet at the chest. Your chest stays on their upper back.",
    steps: ["Get chest to back before you hunt the hands.", "Thread the bottom arm under the armpit.", "Lock the seatbelt and hide your forehead on the shoulder.", "Put your hooks in only after the upper body is connected."],
    details: ["The choking arm is the bottom arm for the rear naked choke.", "If they turn into you, follow to the hip and rebuild the seatbelt."],
    mistakes: ["Hands locked at the neck with the chest off the back.", "Inserting hooks before the seatbelt exists."],
    types: ["control"],
    gi: "both",
    difficulty: "beginner",
    systems: ["sys_back-system"],
    primarySystem: "sys_back-system",
    categories: ["cat_back-system_back-control"],
    primaryCategory: "cat_back-system_back-control",
    tags: ["connection"],
    alternate: ["Seatbelt grip"],
  },
  {
    id: "ex_turtletake",
    name: "Back Take from Turtle",
    summary: "Spiral to the back from a near-side seatbelt entry.",
    explanation: "From beside the turtle, the near arm chops the far hip and the chest spirals to the back. The goal is the seatbelt, not a scramble.",
    steps: ["Control the near hip and the far shoulder.", "Shoot the near arm across the hip as you step behind.", "Sit to the back and lock the seatbelt.", "Add the bottom hook, then the top hook."],
    details: ["Stay heavy on the near shoulder so they cannot square up.", "If they sit to the near side, switch to the front headlock."],
    mistakes: ["Reaching for the neck and losing the hip.", "Jumping both hooks in at once."],
    types: ["transition"],
    gi: "both",
    difficulty: "intermediate",
    systems: ["sys_turtle", "sys_back-system"],
    primarySystem: "sys_turtle",
    categories: ["cat_turtle_back-takes", "cat_back-system_back-takes"],
    primaryCategory: "cat_turtle_back-takes",
    tags: ["movement"],
  },
  {
    id: "ex_rnc",
    name: "Rear Naked Choke",
    summary: "The short choke from the seatbelt, finished with the chest.",
    explanation: "Slide the bottom arm under the chin until the elbow is under the throat. The second hand then covers the back of the head, not the neck. The finish is a squeeze of the shoulders and a slight expansion of the chest.",
    steps: ["Start from a locked seatbelt with chest to back.", "Clear the chin with a small shrug, not a punch.", "Deepen the arm until the elbow crosses the center line.", "Cover the back of the head and bring the elbows together."],
    details: ["The blade of the wrist is on the throat, not the forearm bone.", "Hide the choking hand so they cannot peel the fingers."],
    mistakes: ["Crossing the hands behind the neck.", "Leaning back and giving away the chest connection."],
    types: ["submission"],
    gi: "both",
    difficulty: "beginner",
    systems: ["sys_back-system"],
    primarySystem: "sys_back-system",
    categories: ["cat_back-system_submissions", "cat_back-system_attacks"],
    primaryCategory: "cat_back-system_submissions",
    tags: ["finishing", "connection"],
    alternate: ["RNC", "Mata Leao"],
  },
  {
    id: "ex_armtrap",
    name: "Arm-Trap Rear Naked Choke",
    summary: "Trap one arm with the legs so the choke only has one side to defend.",
    explanation: "When they defend the choke with both hands, trap the top arm between your legs and return to the one-arm side. It is the same choke with less for them to grip.",
    steps: ["Attack the rear naked choke and note which arm is high.", "Open the top hook and thread that arm down.", "Re-lock the legs over the trapped arm.", "Finish the choke on the free side."],
    details: ["Do not lose chest connection while the legs move.", "The trapped arm should be straight enough that the elbow cannot return."],
    mistakes: ["Chasing the arm and letting them turn in.", "Crossing the ankles on the trapped arm."],
    types: ["submission"],
    gi: "both",
    difficulty: "intermediate",
    systems: ["sys_back-system"],
    primarySystem: "sys_back-system",
    categories: ["cat_back-system_submissions"],
    primaryCategory: "cat_back-system_submissions",
    tags: ["finishing"],
    alternate: ["Arm trap RNC"],
  },
  {
    id: "ex_dlr",
    name: "De La Riva Hook",
    summary: "The outside hook that creates the angle for the back or the sweep.",
    explanation: "The De La Riva hook is an angle tool. The hooking leg goes outside their lead leg, the other foot stays on the hip, and the same-side hand holds the ankle.",
    steps: ["Get the lead ankle with the near hand.", "Thread the outside hook behind the lead knee.", "Keep the far foot on the hip so they cannot step over.", "Off-balance toward the hooked leg before you choose the next technique."],
    details: ["The hook is behind the knee, not on the calf.", "Your head stays on the outside so a knee cut has no line."],
    mistakes: ["Lying flat and letting them step the hooked leg back.", "Holding the pants and forgetting the hip foot."],
    types: ["entry"],
    gi: "gi",
    difficulty: "intermediate",
    systems: ["sys_guard-system"],
    primarySystem: "sys_guard-system",
    categories: ["cat_guard-system_de-la-riva"],
    primaryCategory: "cat_guard-system_de-la-riva",
    tags: ["lapel", "connection"],
    alternate: ["DLR hook"],
  },
  {
    id: "ex_bolo",
    name: "Berimbolo to the Back",
    summary: "Invert off the De La Riva hook and come up on the back.",
    explanation: "The berimbolo is a way to turn the De La Riva angle into the seatbelt. Invert only after the ankle is controlled and the hook has lifted their base.",
    steps: ["Lift with the De La Riva hook and keep the ankle.", "Invert toward the hooked leg and kick the far leg through.", "Come to your knees behind them.", "Lock the seatbelt before you look for hooks."],
    details: ["The first goal is the back position, not a scramble.", "If they step over, come back to the hook instead of forcing the invert."],
    mistakes: ["Inverting while they are still square and heavy.", "Letting go of the ankle halfway through."],
    types: ["transition"],
    gi: "gi",
    difficulty: "advanced",
    systems: ["sys_guard-system", "sys_back-system"],
    primarySystem: "sys_guard-system",
    categories: ["cat_guard-system_de-la-riva", "cat_back-system_back-takes"],
    primaryCategory: "cat_guard-system_de-la-riva",
    tags: ["movement"],
    alternate: ["Berimbolo"],
  },
  {
    id: "ex_crossface",
    name: "Mount Crossface",
    summary: "A heavy mount that kills the elbow escape before it starts.",
    explanation: "In mount, the crossface decides whether they can turn. The shoulder drives the jaw, the hips stay low, and the other hand monitors the hip.",
    steps: ["Slide the forearm under the neck and walk the hand deep.", "Put the shoulder in the jaw and look away from the crossface.", "Widen the knees and drop the hips.", "Keep the free hand posted on the far hip."],
    details: ["Your head stays on the mat on the crossface side.", "If they bridge, follow the hips instead of posting up."],
    mistakes: ["Sitting tall to 'hold' the mount.", "Crossing the feet under their body."],
    types: ["control"],
    gi: "both",
    difficulty: "beginner",
    systems: ["sys_mount"],
    primarySystem: "sys_mount",
    categories: ["cat_mount_mount-control"],
    primaryCategory: "cat_mount_mount-control",
    tags: ["connection"],
  },
  {
    id: "ex_elbow",
    name: "Elbow Escape",
    summary: "The basic escape from mount: frame, shrimp, and rebuild the guard.",
    explanation: "The elbow escape gives you a knee back inside. Frame the hip and the neck, shrimp until there is space, then replace that space with the knee.",
    steps: ["Frame the hip with one forearm and the neck or armpit with the other.", "Turn to your side and shrimp the hips away.", "Slide the bottom knee in as soon as the hip lifts.", "Re-guard or come to the knee shield."],
    details: ["The first shrimp is small. The knee does the real work.", "If the crossface is deep, address that arm before you bridge."],
    mistakes: ["Bench pressing the chest.", "Shrimping without turning to a side."],
    types: ["escape"],
    gi: "both",
    difficulty: "beginner",
    systems: ["sys_mount"],
    primarySystem: "sys_mount",
    categories: ["cat_mount_escapes"],
    primaryCategory: "cat_mount_escapes",
    tags: ["movement"],
    alternate: ["Upa frame escape", "Knee elbow escape"],
  },
  {
    id: "ex_snap",
    name: "Snap Down",
    summary: "A collar tie and a level change that puts them on their hands.",
    explanation: "The snap down is a way into front headlock or a shot. Change your level first, then snap the head over your shoulder and follow it to the mat.",
    steps: ["Get a collar tie and an arm or wrist.", "Bend your knees so your chest drops.", "Snap the head down and toward your hip.", "Circle to the front headlock or shoot as they post."],
    details: ["The snap is a chop of the hips, not an arm curl.", "Keep your forehead off their crown so you are not stuck in a clinch."],
    mistakes: ["Snapping while standing tall.", "Letting the elbow flare and giving up the tie."],
    types: ["takedown"],
    gi: "nogi",
    difficulty: "intermediate",
    systems: ["sys_standing-wrestling", "sys_front-headlock"],
    primarySystem: "sys_standing-wrestling",
    categories: ["cat_standing-wrestling_snap-downs", "cat_front-headlock_control"],
    primaryCategory: "cat_standing-wrestling_snap-downs",
    tags: ["wrestling", "movement"],
  },
  {
    id: "ex_guillotine",
    name: "Guillotine from Front Headlock",
    summary: "A high-elbow choke when the head is already below the arm.",
    explanation: "From the front headlock, the guillotine is a decision, not a grab. Connect the hands under the neck, bring the elbow high, and use the hip to finish as you sit or sprawl.",
    steps: ["Keep the head below your arm and the shoulder in the jaw.", "Connect palm to palm or a thumb-index grip under the chin.", "Point the choking elbow at the ceiling.", "Sit to the hip or sprawl and extend them away."],
    details: ["Their posture has to be broken before the hands connect.", "The non-choking arm pulls them into the choke."],
    mistakes: ["Falling straight back and letting them stack.", "Leaving the elbow low across the shoulder."],
    types: ["submission"],
    gi: "nogi",
    difficulty: "intermediate",
    systems: ["sys_front-headlock"],
    primarySystem: "sys_front-headlock",
    categories: ["cat_front-headlock_guillotines"],
    primaryCategory: "cat_front-headlock_guillotines",
    tags: ["finishing", "wrestling"],
    alternate: ["Arm-in guillotine"],
  },
  {
    id: "ex_ashi",
    name: "Ashi Garami Entry",
    summary: "The first leg entanglement: hips close, knees pinched, foot controlled.",
    explanation: "Ashi is the position the ankle lock comes from. Get your hips to their hip, pinch the knees around one leg, and control the posture so they cannot stand up out of it.",
    steps: ["Enter from the bottom by pummeling the feet inside, or from the top by stepping the near leg through.", "Pinch the knees and connect your hips to their thigh.", "Control the far hip or the collar so they cannot posture.", "Square your chest to their foot before you look at a finish."],
    details: ["The knee line points at their hip, not at the ceiling.", "If the knee turns out, reset the angle before attacking."],
    mistakes: ["Chasing the foot while the hips are far away.", "Crossing the ankles loosely and calling it ashi."],
    types: ["entry"],
    gi: "nogi",
    difficulty: "advanced",
    systems: ["sys_leg-lock-system"],
    primarySystem: "sys_leg-lock-system",
    categories: ["cat_leg-lock-system_entries", "cat_leg-lock-system_ashi-garami"],
    primaryCategory: "cat_leg-lock-system_ashi-garami",
    tags: ["connection"],
    alternate: ["Single leg X entry", "Ashi entry"],
  },
  {
    id: "ex_ankle",
    name: "Straight Ankle Lock",
    summary: "A legal, straight finish on the foot from a settled ashi.",
    explanation: "Break the foot position only after ashi is settled. The blade of the wrist goes across the achilles, the other hand reinforces, and the hips extend away from the knee.",
    steps: ["Settle ashi and square the chest to the foot.", "Scoop the heel and place the wrist across the low achilles.", "Connect the second hand and hide the grip.", "Extend the hips and arch back while the knees stay pinched."],
    details: ["Keep their toes above your shoulder line.", "If the knee points sideways, abandon the finish and fix ashi."],
    mistakes: ["Grabbing the toes.", "Extending before the hips are connected."],
    types: ["submission"],
    gi: "both",
    difficulty: "intermediate",
    systems: ["sys_leg-lock-system"],
    primarySystem: "sys_leg-lock-system",
    categories: ["cat_leg-lock-system_straight-ankle-locks"],
    primaryCategory: "cat_leg-lock-system_straight-ankle-locks",
    tags: ["finishing"],
    alternate: ["Achilles lock"],
  },
];

const RELATIONS: { source: string; target: string; type: string; notes?: string }[] = [
  { source: "ex_hipbump", target: "ex_posture", type: "follow_up_to", notes: "Use it when the posture break makes them stand tall." },
  { source: "ex_posture", target: "ex_armbar", type: "setup_for" },
  { source: "ex_hipbump", target: "ex_armbar", type: "setup_for" },
  { source: "ex_scissor", target: "ex_hipbump", type: "related" },
  { source: "ex_kimura", target: "ex_armbar", type: "related" },
  { source: "ex_oldschool", target: "ex_kneecut", type: "counter_to", notes: "A loose knee cut gives the underhook back." },
  { source: "ex_kneecut", target: "ex_kneeshield", type: "follow_up_to" },
  { source: "ex_turtletake", target: "ex_seatbelt", type: "setup_for" },
  { source: "ex_seatbelt", target: "ex_rnc", type: "setup_for" },
  { source: "ex_armtrap", target: "ex_rnc", type: "variation_of" },
  { source: "ex_bolo", target: "ex_dlr", type: "follow_up_to" },
  { source: "ex_bolo", target: "ex_seatbelt", type: "setup_for" },
  { source: "ex_elbow", target: "ex_crossface", type: "defence_against" },
  { source: "ex_snap", target: "ex_guillotine", type: "setup_for" },
  { source: "ex_ankle", target: "ex_ashi", type: "prerequisite", notes: "Settle the entanglement before you touch the foot." },
  { source: "ex_ashi", target: "ex_ankle", type: "setup_for" },
];

const CLASSES: {
  id: string;
  title: string;
  date: string;
  start: string | null;
  end: string | null;
  type: string;
  status: "planned" | "completed" | "cancelled";
  description: string;
  objectives: string;
  warmup: string;
  notes: string;
  reflections: string;
  techniques: { id: string; notes?: string }[];
}[] = [
  {
    id: "ex_cls_guard",
    title: "Closed Guard Attacks",
    date: "2026-11-02",
    start: "18:30",
    end: "19:45",
    type: "gi",
    status: "completed",
    description: "A fundamentals class on making closed guard attacks connect to each other.",
    objectives: "Break posture before choosing a sweep or a submission.",
    warmup: "Hip escapes and sit-ups, then partner posture drills.",
    notes: "The room was mostly newer students. Keep the kimura for the second round next time.",
    reflections: "Hip bump and armbar linked well. Scissor sweep needed more shin detail.",
    techniques: [
      { id: "ex_posture", notes: "Spend the first round only on the break." },
      { id: "ex_hipbump" },
      { id: "ex_scissor", notes: "Emphasise the shin across the belt." },
      { id: "ex_kimura" },
      { id: "ex_armbar" },
    ],
  },
  {
    id: "ex_cls_back",
    title: "Back Takes and the Rear Naked Choke",
    date: "2026-11-04",
    start: "12:00",
    end: "13:15",
    type: "nogi",
    status: "completed",
    description: "From turtle to a finished choke, using the same seatbelt the whole way.",
    objectives: "Do not attack the neck until the seatbelt and chest are connected.",
    warmup: "Shrimps, technical stand-ups, and partner hand fighting.",
    notes: "",
    reflections: "The arm-trap was the right second option for people who rushed the hands.",
    techniques: [
      { id: "ex_turtletake" },
      { id: "ex_seatbelt", notes: "No hooks until the hands are locked." },
      { id: "ex_rnc", notes: "Show the wrist position before the finish." },
      { id: "ex_armtrap" },
    ],
  },
  {
    id: "ex_cls_half",
    title: "Half Guard and the Knee Cut",
    date: "2026-11-09",
    start: "18:30",
    end: "19:45",
    type: "gi",
    status: "completed",
    description: "Bottom player keeps the knee shield. Top player learns the slice. Bottom player answers with the old school sweep.",
    objectives: "See the knee cut and the old school sweep as two sides of the same underhook.",
    warmup: "Hip switches and underhook pummel.",
    notes: "",
    reflections: "",
    techniques: [{ id: "ex_kneeshield" }, { id: "ex_kneecut" }, { id: "ex_oldschool", notes: "Only after the knee cut is understood." }],
  },
  {
    id: "ex_cls_wrestle",
    title: "Snap Down to Guillotine",
    date: "2026-11-11",
    start: "19:00",
    end: "20:00",
    type: "wrestling",
    status: "completed",
    description: "A short standing class that ends in the front headlock.",
    objectives: "Change level before the snap, and do not fall backward on the choke.",
    warmup: "Stance, level changes, and collar-tie pummel.",
    notes: "",
    reflections: "People still curled the snap with the arms. Cue the hips next time.",
    techniques: [{ id: "ex_snap" }, { id: "ex_guillotine" }],
  },
  {
    id: "ex_cls_bolo",
    title: "De La Riva to the Back",
    date: "2026-11-16",
    start: "18:30",
    end: "20:00",
    type: "advanced",
    status: "completed",
    description: "An advanced gi class connecting the De La Riva hook to the berimbolo and the same back finishes from earlier in the month.",
    objectives: "Arrive at the seatbelt. The invert is only the trip there.",
    warmup: "Inversions on the wall and hip heists.",
    notes: "Small group. Safe to spend time inverting.",
    reflections: "The link back to the rear naked choke made the bolo feel useful.",
    techniques: [{ id: "ex_dlr" }, { id: "ex_bolo" }, { id: "ex_seatbelt" }, { id: "ex_rnc", notes: "Same choke as 4 November. Do not reteach the whole thing." }],
  },
  {
    id: "ex_cls_legs",
    title: "Ashi and the Straight Ankle",
    date: "2026-11-18",
    start: "12:00",
    end: "13:15",
    type: "nogi",
    status: "completed",
    description: "A careful introduction to the straight ankle lock. No heel hooks.",
    objectives: "Treat ashi as the technique. The ankle lock is the finish after the position is quiet.",
    warmup: "Hip mobility and sole-to-sole stretches.",
    notes: "Remind the room this is a straight ankle only.",
    reflections: "The prerequisite idea landed. Several people stopped attacking from a loose entanglement.",
    techniques: [{ id: "ex_ashi", notes: "Spend most of the round here." }, { id: "ex_ankle" }],
  },
  {
    id: "ex_cls_mount",
    title: "Mount Control and the Elbow Escape",
    date: "2026-11-23",
    start: "18:30",
    end: "19:45",
    type: "gi",
    status: "completed",
    description: "Top player holds mount with a crossface. Bottom player escapes and, if they recover guard, looks at the armbar they already know.",
    objectives: "Make the crossface and the elbow escape feel like one conversation.",
    warmup: "Bridges and hip escapes.",
    notes: "",
    reflections: "",
    techniques: [{ id: "ex_crossface" }, { id: "ex_elbow" }, { id: "ex_armbar", notes: "Only if the escape recovers closed guard." }],
  },
  {
    id: "ex_cls_cancelled",
    title: "Competition Rounds",
    date: "2026-11-25",
    start: "17:00",
    end: "18:30",
    type: "competition",
    status: "cancelled",
    description: "Planned live rounds. Cancelled because the mat was closed for maintenance.",
    objectives: "",
    warmup: "",
    notes: "Reschedule rather than deleting. The plan can be reused.",
    reflections: "",
    techniques: [],
  },
  {
    id: "ex_cls_planned",
    title: "Back Retention and Attacks",
    date: "2026-12-02",
    start: "18:30",
    end: "19:45",
    type: "gi",
    status: "planned",
    description: "A planned class that reuses the back attacks and adds time on keeping the seatbelt when they turn.",
    objectives: "Retention first, then the choke they already know.",
    warmup: "Hip heists and partner seatbelt rounds.",
    notes: "",
    reflections: "",
    techniques: [
      { id: "ex_seatbelt", notes: "Add the turn-in retention this time." },
      { id: "ex_rnc" },
      { id: "ex_armtrap" },
    ],
  },
];

function ensureTag(name: string) {
  const existing = get<{ id: string }>("SELECT id FROM tags WHERE name = ?", [name]);
  if (existing) return existing.id;
  const id = newId("tag");
  const slug = uniqueSlug(name, (candidate) => Boolean(get("SELECT id FROM tags WHERE slug = ?", [candidate])));
  run("INSERT INTO tags (id, name, slug, description) VALUES (?, ?, ?, '')", [id, name, slug]);
  return id;
}

export function exampleCounts() {
  return {
    techniques: countOf("SELECT COUNT(*) AS total FROM techniques WHERE is_example = 1"),
    classes: countOf("SELECT COUNT(*) AS total FROM classes WHERE is_example = 1"),
  };
}

export function loadExamples(actor: Actor | null) {
  if (actor && actor.role !== "admin") throw new PermissionError();
  if (exampleCounts().techniques > 0) return { loaded: false as const };
  const stamp = nowIso();
  tx(() => {
    for (const technique of TECHNIQUES) {
      const slug = uniqueSlug(slugify(technique.name), (candidate) => Boolean(get("SELECT id FROM techniques WHERE slug = ?", [candidate])));
      run(
        `INSERT INTO techniques (
          id, name, slug, alternate_names, summary, explanation, steps, key_details, common_mistakes, technique_types,
          gi_status, difficulty, status, cover_media_id, is_example, created_by, updated_by, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'published', NULL, 1, ?, ?, ?, ?)`,
        [
          technique.id,
          technique.name,
          slug,
          JSON.stringify(technique.alternate ?? []),
          technique.summary,
          technique.explanation,
          JSON.stringify(technique.steps.map((text) => ({ id: newId("step"), text }))),
          JSON.stringify(technique.details),
          JSON.stringify(technique.mistakes),
          JSON.stringify(technique.types),
          technique.gi,
          technique.difficulty,
          actor?.id ?? null,
          actor?.id ?? null,
          stamp,
          stamp,
        ],
      );
      technique.systems.forEach((systemId) => {
        run("INSERT INTO technique_systems (technique_id, system_id, is_primary) VALUES (?, ?, ?)", [
          technique.id,
          systemId,
          systemId === technique.primarySystem ? 1 : 0,
        ]);
      });
      technique.categories.forEach((categoryId) => {
        run("INSERT INTO technique_categories (technique_id, category_id, is_primary) VALUES (?, ?, ?)", [
          technique.id,
          categoryId,
          categoryId === technique.primaryCategory ? 1 : 0,
        ]);
      });
      for (const tag of technique.tags) {
        run("INSERT OR IGNORE INTO technique_tags (technique_id, tag_id) VALUES (?, ?)", [technique.id, ensureTag(tag)]);
      }
      reindexTechnique(technique.id);
    }
    for (const relation of RELATIONS) {
      run(
        `INSERT INTO technique_relations (id, source_technique_id, target_technique_id, relation_type, notes)
         VALUES (?, ?, ?, ?, ?)`,
        [newId("rel"), relation.source, relation.target, relation.type, relation.notes ?? ""],
      );
    }
    for (const item of CLASSES) {
      run(
        `INSERT INTO classes (
          id, title, class_date, start_time, end_time, class_type, status, description, objectives, notes,
          warmup_notes, reflections, archived, is_example, created_by, updated_by, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 1, ?, ?, ?, ?)`,
        [
          item.id,
          item.title,
          item.date,
          item.start,
          item.end,
          item.type,
          item.status,
          item.description,
          item.objectives,
          item.notes,
          item.warmup,
          item.reflections,
          actor?.id ?? null,
          actor?.id ?? null,
          stamp,
          stamp,
        ],
      );
      run("INSERT INTO class_instructors (id, class_id, user_id, label) VALUES (?, ?, NULL, ?)", [newId("ins"), item.id, "Example coach"]);
      item.techniques.forEach((technique, index) => {
        run(
          `INSERT INTO class_techniques (id, class_id, technique_id, sort_order, class_specific_notes, created_at)
           VALUES (?, ?, ?, ?, ?, ?)`,
          [newId("ct"), item.id, technique.id, index, technique.notes ?? "", stamp],
        );
      });
      reindexClass(item.id);
    }
    markSeedRun("demo");
    audit(actor?.id ?? null, "examples.load", "system", null, "Loaded the labeled example library.");
  });
  return { loaded: true as const };
}

export function loadExamplesIfNeeded() {
  if (process.env.SEED_DEMO !== "true") return;
  if (hasSeedRun("demo")) return;
  loadExamples(null);
}

export function clearExamples(actor: Actor) {
  if (actor.role !== "admin") throw new PermissionError();
  const techniqueIds = all<{ id: string }>("SELECT id FROM techniques WHERE is_example = 1").map((row) => row.id);
  const classIds = all<{ id: string }>("SELECT id FROM classes WHERE is_example = 1").map((row) => row.id);
  const affected = all<{ class_id: string }>(
    `SELECT DISTINCT ct.class_id AS class_id FROM class_techniques ct
     JOIN techniques t ON t.id = ct.technique_id WHERE t.is_example = 1`,
  ).map((row) => row.class_id);
  tx(() => {
    for (const id of techniqueIds) run("DELETE FROM technique_search WHERE technique_id = ?", [id]);
    for (const id of classIds) run("DELETE FROM class_search WHERE class_id = ?", [id]);
    if (techniqueIds.length) run("DELETE FROM techniques WHERE is_example = 1");
    if (classIds.length) run("DELETE FROM classes WHERE is_example = 1");
    audit(actor.id, "examples.clear", "system", null, "Removed the example library.", {
      techniques: techniqueIds.length,
      classes: classIds.length,
    });
  });
  for (const id of affected) {
    if (!classIds.includes(id)) reindexClass(id);
  }
}
