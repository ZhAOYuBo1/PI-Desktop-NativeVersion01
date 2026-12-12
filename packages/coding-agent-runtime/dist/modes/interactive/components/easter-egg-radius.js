// The morph's own clock, in seconds; storyTime maps the easter egg's clock onto it.
const TIMES = {
    lens: [1.0, 2.6],
    move: [2.8, 7.4],
    swoopShape: [7.4, 8.0],
    swoopSweep: [8.0, 9.2],
    legTurn: [9.2, 9.8],
    legGrow: [9.8, 10.5],
    lensBack: [10.3, 11.4],
};
// The morph runs PACE times faster than TIMES, and RUSH times faster again from the end of the tilt until the leg
// is complete.
const PACE = 1.45;
const RUSH = 1.61;
const RUSH_START = TIMES.lens[1];
const RUSH_END = TIMES.legGrow[1];
// The easter egg's clock, times PACE, when the rush ends.
const RUSH_END_PACED = RUSH_START + (RUSH_END - RUSH_START) / RUSH;
/** Seconds from the easter egg's start until the morph has finished on the Radius logo. */
export const RADIUS_DURATION = (RUSH_END_PACED + TIMES.lensBack[1] - RUSH_END) / PACE;
/** What Radius adds, from the Radius announcement. The captions show one at a time, in this order, then repeat. */
export const RADIUS_FEATURES = [
    "Curated frontier and open models, language, image and decision models, from hand-picked providers",
    "Memberships from $15, with $1 of free usage for every $5 spent",
    "Web search built in",
    "Virtual models and routing rules, set up from inside Pi",
    "Budgets for people, teams and agents",
    "Usage analytics",
    "Rules that trim context, so you pay for less",
    "Share artifacts with your team",
    "One account for your whole team",
];
/** Text in the features that the easter egg draws in rainbow colors. */
export const RADIUS_RAINBOW = "free usage";
// Caption times, in seconds since the easter egg started. "Radius extends your Pi" decodes as the view turns to the
// front on the finished logo; then the features cycle, the sign-up offer follows the first one, and the hint to
// leave comes last.
const TITLE = { start: RADIUS_DURATION - 1.1, reveal: 0.8 };
const FEATURES = { start: TITLE.start + 0.9, reveal: 0.8, fade: 0.5 };
// Each feature stays until it can be read at a relaxed pace: a second to find it, then 15 characters a second.
const FEATURE_PERIODS = RADIUS_FEATURES.map((text) => FEATURES.reveal + 1 + text.length / 15 + FEATURES.fade);
const FEATURE_CYCLE = FEATURE_PERIODS.reduce((sum, period) => sum + period, 0);
const SIGN_UP = { start: FEATURES.start + 1, reveal: 0.6 };
const HINT = { start: SIGN_UP.start + 0.8, fade: 0.5 };
/** The captions at `time` seconds since the easter egg started. `signUp` adds the sign-up offer. */
export function radiusCaptions(time, signUp) {
    const captions = [];
    const decode = (kind, start, reveal) => {
        if (time > start)
            captions.push({ kind, reveal: Math.min(1, (time - start) / reveal), alpha: 1 });
    };
    decode("title", TITLE.start, TITLE.reveal);
    if (time > FEATURES.start) {
        let phase = (time - FEATURES.start) % FEATURE_CYCLE;
        let index = 0;
        while (index < FEATURE_PERIODS.length - 1 && phase >= FEATURE_PERIODS[index])
            phase -= FEATURE_PERIODS[index++];
        captions.push({
            kind: "feature",
            text: RADIUS_FEATURES[index],
            reveal: Math.min(1, phase / FEATURES.reveal),
            alpha: Math.min(1, (FEATURE_PERIODS[index] - phase) / FEATURES.fade),
        });
    }
    if (signUp)
        decode("sign-up", SIGN_UP.start, SIGN_UP.reveal);
    if (time > HINT.start)
        captions.push({ kind: "hint", reveal: 1, alpha: Math.min(1, (time - HINT.start) / HINT.fade) });
    return captions;
}
/** The morph at `time` seconds since the easter egg started. */
export function radiusFrame(time, colors) {
    const story = storyTime(time);
    const lens = inOut(span(story, TIMES.lens)) * (1 - inOut(span(story, TIMES.lensBack)));
    const move = sine(span(story, TIMES.move));
    const prisms = [];
    const add = (outline, [x, y, z], color) => prisms.push({ outline: outline.map(([px, py]) => [px + x - 2, py + y - 2]), z, color });
    const blue = place(SWOOP, move);
    const yellow = place(BLEND, move);
    // Blue comes from the left and yellow from the right; they overlap once less than a cell apart.
    const overlap = yellow[0] - blue[0] < 1;
    for (const block of BLOCKS) {
        if (block === COVERED && move >= 0.97)
            continue;
        if (block === BLEND && overlap)
            continue;
        if (block === SWOOP && overlap && move < 1) {
            const band = (left, right) => [
                [left, blue[1] - 0.5],
                [right, blue[1] - 0.5],
                [right, blue[1] + 0.5],
                [left, blue[1] + 0.5],
            ];
            const height = [0, 0, blue[2]];
            add(band(blue[0] - 0.5, yellow[0] - 0.5), height, colors.blue);
            add(band(yellow[0] - 0.5, blue[0] + 0.5), height, colors.teal);
            add(band(blue[0] + 0.5, yellow[0] + 0.5), height, colors.yellow);
            continue;
        }
        const color = block === SWOOP && move >= 1 ? colors.teal : colors[block.color];
        add(outline(block, story), place(block, move), color);
    }
    return { prisms, yaw: -0.5 * lens, pitch: 0.62 * lens };
}
/** The morph's clock at `time` seconds since the easter egg started. */
function storyTime(time) {
    const paced = time * PACE;
    if (paced <= RUSH_START)
        return paced;
    if (paced <= RUSH_END_PACED)
        return RUSH_START + (paced - RUSH_START) * RUSH;
    return RUSH_END + paced - RUSH_END_PACED;
}
// Outlines have SIDE points per side, so a square can morph point by point into the swoop and the leg.
const SIDE = 12;
// The swoop is a quarter of the ring around (1, 1) between radii 1.5 and 2.5.
const RING = { x: 1, y: 1, inner: 1.5, outer: 2.5 };
// Before it sweeps, the swoop is a wedge one cell long, measured along the ring's middle.
const SEED_ANGLE = 1 / ((RING.inner + RING.outer) / 2);
// Where the coral, blue and yellow blocks meet: the middle of that wedge, so the turquoise block bends in place.
const MEET = onRing((RING.inner + RING.outer) / 2, SEED_ANGLE / 2);
/** A block whose arc rises with the distance it moves, so paths cross over each other instead of through. */
function block(color, from, to) {
    return { color, from, to, lift: 0.5 + 0.55 * Math.hypot(to[0] - from[0], to[1] - from[1]) };
}
// The coral corner slides flat; blue and yellow arc equally high, so they meet level and overlap as one band.
const COVERED = { color: "coral", from: [2.5, 1.5], to: MEET, lift: 0 };
const SWOOP = { color: "blue", from: [1.5, 2.5], to: MEET, lift: 0.5 + 0.55 * Math.SQRT2 };
const BLEND = { ...SWOOP, color: "yellow", from: [3.5, 2.5] };
const LEG_BLOCK = block("yellow", [3.5, 3.5], [3.5, 3.5]);
const BLOCKS = [
    block("blue", [0.5, 1.5], [0.5, 1.5]),
    block("blue", [0.5, 2.5], [0.5, 2.5]),
    block("blue", [0.5, 3.5], [0.5, 3.5]),
    block("coral", [0.5, 0.5], [1.5, 0.5]),
    block("coral", [1.5, 0.5], [2.5, 0.5]),
    block("coral", [2.5, 0.5], [3.5, 0.5]),
    COVERED,
    SWOOP,
    BLEND,
    LEG_BLOCK,
];
/** A block's center at move progress `u`: a cubic arc that rises toward the camera and lands on its target. */
function place(block, u) {
    const v = 1 - u;
    const along = u * u * (3 - 2 * u);
    return [
        block.from[0] + (block.to[0] - block.from[0]) * along,
        block.from[1] + (block.to[1] - block.from[1]) * along,
        3 * v * u * block.lift,
    ];
}
/** A block's outline relative to its center: a square, or on its way to the swoop or the leg. */
function outline(block, story) {
    if (block === SWOOP) {
        const sweep = sine(span(story, TIMES.swoopSweep));
        if (sweep > 0)
            return relative(wedge(SEED_ANGLE + (Math.PI / 2 - SEED_ANGLE) * sweep), MEET);
        return morph(SQUARE, relative(wedge(SEED_ANGLE), MEET), inOut(span(story, TIMES.swoopShape)));
    }
    if (block === LEG_BLOCK) {
        const grow = inOut(span(story, TIMES.legGrow));
        if (grow > 0)
            return morph(relative(LEG_FOOT, block.to), relative(LEG, block.to), grow);
        // The square turns 45 degrees while its center moves onto the foot's.
        const turn = inOut(span(story, TIMES.legTurn));
        const [cx, cy] = FOOT_CENTER;
        const angle = (turn * Math.PI) / 4;
        const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
        return SQUARE.map(([x, y]) => [x * cos - y * sin + cx * turn, x * sin + y * cos + cy * turn]);
    }
    return SQUARE;
}
function line(a, b) {
    return Array.from({ length: SIDE }, (_, i) => [
        a[0] + ((b[0] - a[0]) * i) / SIDE,
        a[1] + ((b[1] - a[1]) * i) / SIDE,
    ]);
}
function onRing(radius, angle) {
    return [RING.x + Math.cos(angle) * radius, RING.y + Math.sin(angle) * radius];
}
function arc(radius, from, to) {
    return Array.from({ length: SIDE }, (_, i) => onRing(radius, from + ((to - from) * i) / SIDE));
}
/** The ring from angle 0 to `to`, starting at its edge at angle 0, as a square starts at its top-left corner. */
function wedge(to) {
    return [
        ...line(onRing(RING.inner, 0), onRing(RING.outer, 0)),
        ...arc(RING.outer, 0, to),
        ...line(onRing(RING.outer, to), onRing(RING.inner, to)),
        ...arc(RING.inner, to, 0),
    ];
}
const SQUARE = [
    ...line([-0.5, -0.5], [0.5, -0.5]),
    ...line([0.5, -0.5], [0.5, 0.5]),
    ...line([0.5, 0.5], [-0.5, 0.5]),
    ...line([-0.5, 0.5], [-0.5, -0.5]),
];
// Corners of the Radius logo's leg, from its SVG (560 units, 140 per cell). Its inner end follows the ring's outside.
const svg = (x, y) => [x / 140, y / 140];
const LEG_TOP = svg(432.014, 333.019);
const LEG_RIGHT = svg(560, 461.005);
const LEG_BOTTOM = svg(461.005, 560);
const LEG_LEFT = svg(333.019, 432.014);
const angleOf = ([x, y]) => Math.atan2(y - RING.y, x - RING.x);
const LEG = [
    ...line(LEG_TOP, LEG_RIGHT),
    ...line(LEG_RIGHT, LEG_BOTTOM),
    ...line(LEG_BOTTOM, LEG_LEFT),
    ...arc(RING.outer, angleOf(LEG_LEFT), angleOf(LEG_TOP)),
];
/** The leg's outer end, one cell turned 45 degrees: what the last yellow block becomes before it stretches. */
const LEG_FOOT = (() => {
    const back = Math.SQRT1_2;
    const top = [LEG_RIGHT[0] - back, LEG_RIGHT[1] - back];
    const left = [LEG_BOTTOM[0] - back, LEG_BOTTOM[1] - back];
    return [...line(top, LEG_RIGHT), ...line(LEG_RIGHT, LEG_BOTTOM), ...line(LEG_BOTTOM, left), ...line(left, top)];
})();
// The foot's center relative to the last yellow block's center.
const FOOT_CENTER = centroid(relative(LEG_FOOT, LEG_BLOCK.to));
function relative(points, [x, y]) {
    return points.map(([px, py]) => [px - x, py - y]);
}
function morph(from, to, amount) {
    return from.map(([x, y], i) => [x + (to[i][0] - x) * amount, y + (to[i][1] - y) * amount]);
}
function centroid(points) {
    let x = 0;
    let y = 0;
    for (const [px, py] of points) {
        x += px;
        y += py;
    }
    return [x / points.length, y / points.length];
}
function span(time, [start, end]) {
    return Math.max(0, Math.min(1, (time - start) / (end - start)));
}
function inOut(u) {
    return u < 0.5 ? 4 * u * u * u : 1 - (-2 * u + 2) ** 3 / 2;
}
function sine(u) {
    return (1 - Math.cos(Math.PI * u)) / 2;
}
//# sourceMappingURL=easter-egg-radius.js.map