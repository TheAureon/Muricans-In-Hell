# HellDrivers

*(A loving nod to Helldivers. Same spirit, but you never leave the car.)*

An open-world, low-poly 3D browser game: invade Hell in a car you build
yourself (and never, ever get out of).

**The story:** gas hit fifteen bucks a gallon. Hank "Redline" Mercer (retired
F1 champion, ex-military) and his genius friend Dr. Wendell "Doc" Pike figure
the biggest untapped oil field has to be in Hell. Doc builds a machine that
rips holes in reality, they drive through, and set up a walled base with a
garage in the Ash Plains. A new game opens with the story (rewatch it from
**STORY** in the menu), and Doc talks to you over the radio as you play. All
the words are in `src/story/story.js` (names are placeholders: change them
there).

- **The base:** you start inside Doc's walls. Drive into the hangar and press
  **G** to build. Demons can't get past the walls and gate wards.
- **Teleporters** need hell magic, so they only exist at a source (look for a
  purple light in the sky). The Ash Plains has none; the Lava Rivers has one
  somewhere. Reach it to set it up: its field heals you completely, and **F**
  on the pad teleports you home to the garage (and back from the base pad).
  Away from base, the garage is only reachable that way.
- **Jobs:** Doc radios in jobs that move the story along: road tests,
  seismic surveys hunting for the oil, demon samples, finding hell magic.
  Open the **job board** (**J** or the JOBS button) to accept them. Your jobs
  show on the right; places to go are marked with beams of light and a
  second arrow at the top. Finished jobs pay souls and unlock the next one.
  Jobs stay done when you wreck. (They live in `src/missions/missions.js`;
  anyone in the cast can give jobs, so new characters can hand them out later.)
- **Wrecked?** You lose nothing: Doc patches you up and you're back at the
  region's teleporter if you've set one up, or at its start, with your souls,
  unlocks, chassis and whatever parts were still on the car (repaired; parts
  you lost stay lost).
  Regions reached, bosses beaten, teleporters and jobs are remembered.
- **More people give jobs:** Buck "Bootlegger" Dawson (a rival racer: speed,
  drift and jump challenges), Grizzle (a demon mechanic who quit Infernal
  Petroleum: hunting jobs) and Carol Finch (the Devil's fired assistant:
  sabotage).
- **Doc's daily job:** a new hard job every real-world day (the same for
  everyone that day), for big souls.
- **Bounties:** every region has a WANTED demon (Big Earl, Old Smokey...),
  posted by Grizzle. Giant, tough, with a name tag. Hurt it and it runs.
- **Boss salvage:** each boss drops its own one-of-a-kind part the first time
  you kill it (Titan's Fist, Magma Heart, Harpy Wings, the Devil's
  Contract...). After that you can buy more in the garage.
- **Paint shop:** paint jobs in the garage, bought with souls, plus 5 secret
  ones. Paint jobs are kept forever.
- **Races vs Mirror Hank:** after Buck's first job, every region has a race
  course (drive into the 🏁 start gate). You race a silver ghost of your own
  best run; the first win in each region pays souls.
- **Hidden areas:** two secret stashes per region (rings of standing stones,
  far from the roads) with lore notes, souls and secret paint jobs. Carol
  radios when you're close. Read the notes in the logbook (**J** → NOTES).
- **Random events:** every couple of minutes something happens: a demon
  stampede, fire rain, an oil convoy to blow up, or a soul storm.
- **Loot crates:** supply crates lie around every region (look for the
  colored light beams) and demons sometimes drop one (big demons more
  often). Drive into one to smash it open. The color is the rarity:
  gray COMMON, blue RARE, purple EPIC, gold LEGENDARY. Inside: souls, spare
  parts, repairs, free part unlocks, paint jobs, even copies of boss parts.
  Bounties always drop an EPIC or better, bosses a LEGENDARY, and surviving
  a random event drops a RARE or better.
- **Luck:** bullets and rams sometimes land a **CRIT!** (2.5x damage), and
  some kills are **LUCKY** (x3 souls) or even a **JACKPOT** (x10). All the
  odds are in `settings.js` under `loot`.
- **Pause menu (ESC):** resume, the full controls list, SETTINGS (volume,
  screen shake, controls card, speed lines, FPS counter, damage stats,
  graphics quality) and quit to title. Settings are also on the title menu.
  The game pauses by itself if you switch to another window.
- **Infernal Petroleum scenery:** every region is dotted with the oil company's stuff: oil derricks with burning gas flares and smoke, nodding pumpjacks, raised pipelines you can drive under, billboards ("WE DRILL DEEPER"), burning oil barrels, glowing cracks and scorch marks. In canyons the big things stand up on the cliff tops so the road stays clear. (src/world/landmarks.js)
- **Logbook (J):** JOBS, STATS (your lifetime record) and NOTES. **TAB**
  flips pages. STATS is also on the title menu.

**Current stage: Milestone 7 — regions (part 1: the Lava Rivers).** Beat the
Ash Titan and a **Hellgate** opens next to its arena: drive through it to
reach region 2, **the Lava Rivers**: black basalt plains cut by rivers of
lava. Lava burns your car from below and bogs it down, so you'll want an
Armored Car (or better) and **Hover Fans** (each fan = 25% less burn and
drag, 4 = immune). Cross on the dark crust bridges. New demons: **Fire Imps**
(their claws set you on fire) and **Magma Brutes** (ramming one burns your
front). The boss, **the Magma Colossus**, waits on an island in a lake of lava
and throws lava bombs that leave burning pools.

**Graphics:** pick **Low / Medium / High** in the main menu. Low is the
fastest (simple lighting, no shadows). Medium adds shadows, headlights, gun
flashes and glowing eyes/lava. High adds soft shadows, bloom and explosion
flashes. Demons are animated on the graphics card (legs, arms, heads, tails
and wings all move), so hundreds of them stay cheap to draw.

**Region 10, THE THRONE** (the finale): a golden road up a burning canyon
to the Devil's palace, through a gauntlet of everything so far: lava
channels, ice sheets (with the freezing cold), blood-mud, Foundry
machinery (turrets, magnets, crushers, a belt running against you),
mirrors (real, fake, and your reflection), chasms, screaming wind and
rockslides, and the worst demons of every region plus Infernal Petroleum
**Security** (suits, sunglasses, shotguns). At the top: **the Devil, CEO of
Infernal Petroleum Inc.**, in three phases: on his throne of oil barrels
(flaming oil barrels, fire-pillar lines, Security), then "You're FIRED"
(he stands up and comes at you: slams, stomps), then his TRUE FORM (wings,
fire breath, burning oil raining down). Beat him for the ending, the
credits, and then Hell is yours to drive around: the base pad can send
you to any linked region (Q picks which).

**Region 9, the Mirror Wastes**: a canyon of polished glass and
chrome under a sky that is one enormous **mirror** (on Medium/High graphics
it really reflects the world, upside down above you). Mirrors stand along
the road: some are real (ram them hard or shoot them to shatter them), some
are only reflections (drive straight through). Often, a real one
spits out a **mirror clone**: a dark chrome copy of your own car, with your
guns, that hunts you. Framed **teleport mirrors** across the road send you
somewhere else, and some of the demons are only reflections too (harmless;
they shatter). The boss, **the Reflection**, is a giant copy of your own
car (your exact build when it wakes, three times the size) that rams you,
fires your own guns back at you, charges, and calls its smaller
reflections.

**Region 8, Screaming Canyon**: a long winding canyon between high
red walls, where the oil convoys go up to the Throne. **Chasms** cut across
the canyon floor: hit the ramps fast and jump them (fall in and you're
wrecked). Stretches of narrow **ledges** where half the floor has fallen
away. **Screaming wind** gusts shove you sideways (much harder in the air),
and **rockslides** send boulders crashing down the walls at you. New part:
**Jump Jets** (thrust, lift and steering in the air). New demon: **Harpies**,
flying hags that swoop down and rip parts off your car. The boss, **the
Harpy Queen**, nests in a great bowl at the canyon's end: she circles,
swoops to rip parts off, shrieks shockwaves that bring rocks down, calls
her flock, and perches on the rock spires (shoot her then).

**Region 7, the Iron Foundry**: the Throne's industrial hell where
Hell's oil is refined, all inside one gigantic, low, crowded factory hall:
a steel roof 24 m up with trusses and red skylights, a forest of support
columns, pipe runs along the ceiling, pipe bridges you drive under, gantry
cranes with hanging hooks, catwalks, low lamps, painted aisle lines,
machines, storage tanks, and walls of lit windows where the sky would be. Gun **turrets** on towers fire bursts of shells
(blow them up for souls; new **Radar Jammers** make them miss), **conveyor
belts** carry you along, giant **crushers** slam down over the belts on a
rhythm (watch the red light), runaway **ore carts** roll along their rails,
**magnet towers** switch on and pull your car in (the more parts bolted on,
the harder; new **Degaussers** shield you), and channels of molten metal
burn like lava. New demon: the **Iron Husk**, half demon, half machine. The
boss, **the Iron Colossus**, is a giant demon-driven war machine: missile
volleys, stomps, fist slams and a flamethrower.

**Region 6, Ice Hell**: the frozen bottom of Hell. Snow, great
glassy ice sheets, and the damned frozen in the ice up to their necks. On
ice you slide, drift and brake forever; new **Spiked Tires** give the grip
back (each one a quarter). The cold slowly freezes your engine (less power
and speed) unless you keep moving fast; new **Heaters** slow the freezing,
and teleporter fields thaw you out. Snow roads are the grippy way through.
New demons: fast **Frost Wraiths** whose touch chills your engine, and huge
**Frost Brutes**. The boss, **the Frozen Warden**, is a three-faced demon
frozen to its waist in a glacier at the edge of a frozen lake: fist smashes,
lines of ice spikes racing at you, and a freezing breath that shoves you
away and freezes your engine.

**Region 5, the Blood Swamp**: a rotting bog of blood-mud, dead
trees and reeds. The mud grabs HEAVY builds: the heavier your car, the
slower you go and the deeper you sink, while light builds skim across. So
here the HELL TANK is the worst car to bring, unless you bolt on the new
**Mud Tires** (each one cuts the stickiness by a quarter; 4 = barely notice).
Rickety boardwalks are the dry way through. New demons: swarms of **Blood
Leeches** and blood-spitting **Mire Toads**. The boss, **the Bog Mother**, is a
giant hag-toad squatting in a pool of blood: her tongue grabs your car and
reels it in (shoot her to break free), she spits, belly-flops, belches up
leeches and lays egg sacs that hatch into Mire Toads (smash them first).

**Region 4, the Flooded City**: a drowned hell-city. Its streets are
canals between blocks of ruined buildings, crossed by stone bridges, with
winding rivers and a web of shallow streams between every few houses
(wade through them).
Shallow water slows you; deep water floods your engine (you sink to the
bottom and the low parts of the car take damage) unless you bolt on two
**Pontoons**, a new part: then you float, slow and slidey, like a boat.
Treads (Half-Track, HELL TANK) are too heavy to float. New demons: hordes of
**Drowned** and the **Bloater**, which pops when it dies or reaches you (shoot
it from far away; its pop sets off other Bloaters). The boss, **the Drowned
Leviathan**, is a sea serpent in the old plaza's lake: it rises near you,
spits water and slams its head down, then dives and comes up somewhere
else. You can only hurt it while it's up.

**Region 3, the Bone Mountains**: the first region with real hills.
Uphill slows you down, downhill speeds you up, and on a slope too steep for
your tires you slide back down. Cars manage the valleys; treads (Half-Track,
HELL TANK) climb the steep stuff, and the Bone King waits on the highest
plateau. New demons: charging **Bone Rams** and spear-throwing **Bone
Archers**.

The garage also has a button in the bottom-right corner (it lights up when
you're at the base).

Souls from kills buy parts and chassis upgrades in the garage (**G**):
Muscle Car → Armored Car → Half-Track → **HELL TANK**.

Get wrecked (lose the cabin) and you keep your souls, unlocks, chassis and
every part still on the car, fully repaired, at the region's teleporter or
start. Parts and body sections you lost stay lost. A boss you were fighting goes back to sleep at full health;
one you killed stays dead. (Set `progression.keepOnWreck` to `false` in
`src/settings.js` to make a wreck cost your souls, unlocks, chassis and build.)

Damage is physical: every body section and bolted-on part takes its own
damage and breaks off as that actual piece. Press **E** to grab scrap, then
bolt it back on in the garage (**G**), anywhere you like.

## How to play (easiest)

Double-click **`HELLDRIVERS.html`**. That's it: no install, works offline.
**On a website:** upload the main folder (or just `index.html`). `index.html`
is the same ready-to-play game as `HELLDRIVERS.html`, so a website that opens
`index.html` by default gets the game. (The developer page in `src/index.html`
only runs through `npm start`; if anything opens it directly, it jumps to the
game.)

To rebuild `HELLDRIVERS.html` and `index.html` after changing code: `npm run build:single`.

## How to run it (developer mode, live-reloads when you edit settings)

You need [Node.js](https://nodejs.org) (the "LTS" version) installed once.
Then, in a terminal inside this folder:

```
npm install && npm start
```

Your browser opens the game at http://localhost:5173. (After the first time,
`npm start` alone is enough.) Stop it with `Ctrl + C` in the terminal.

## Controls

| Key | Action |
| --- | --- |
| W / S (or arrows) | Gas / brake, then reverse |
| A / D | Steer |
| Space | Handbrake (drift!) |
| Mouse | Aim the roof gun |
| Click (hold) | Fire the roof gun |
| Mouse wheel | Zoom camera |
| R | Unstick the car |
| Backspace | Back to the start |
| E | Grab scrap that fell off your car |
| R (in garage) | Turn a loose car piece before placing it |
| Ctrl/⌘ + Z (in garage) | Undo the last change |
| G | Garage: build + repair (only at the base) |
| F | Teleport (standing on a teleporter pad) |
| J | Job board: accept and track jobs |
| C | Dev / creative panel: no enemies, no damage, free building, jump to any region |
| T | Live tuning panel |
| M | Mute |
| H | Hide help |

## Changing how it feels

All the "feel" numbers (speed, turning, weight, grip, camera) are in
**`src/settings.js`**, each with a plain-English comment. Edit a number,
save, and the game reloads. Or press **T** in-game to drag sliders live.

## Folder layout

```
src/
  index.html          the web page (developer version)
  main.js             starts the game and runs the main loop
  settings.js         ALL the tweakable feel numbers
  style.css           look of the on-screen text
  core/               input, physics setup, sound, random numbers, graphics quality
  regions/            one data file per region (Ash Plains, Lava Rivers, Bone Mountains, Flooded City, Blood Swamp, Ice Hell, Iron Foundry, Screaming Canyon, Mirror Wastes, The Throne) + the travel order
  story/              the story text (story.js), the radio, the intro panels
  missions/           the jobs (missions.js), goal kinds (goals.js), the job tracker
  world/              sky, ground, scenery, lava (hazards), Hellgates, lighting, effects, gore, scrap
  vehicle/            the car's driving physics, 3D model, parts + build grid
  demons/             demon types (data), 3D models, spawning + AI, the boss, fireballs
  combat/             bullets and the damage-per-minute tracker
  camera/             the chase camera
  ui/                 speedometer, help text, tuning panel, garage
```

## Tech

Three.js (3D graphics), Rapier (physics), Vite (dev server / build).
Everything is generated from code: no art or sound files.

To make a version for a website: `npm run build`, then upload the `dist/` folder.
