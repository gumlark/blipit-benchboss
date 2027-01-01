import { BetaNote } from "./BetaNote";
import { pageTitle } from "./installIdentity";
import { dynasty } from "./identity";
import {
  ContactPage,
  CreditsPage,
  HelpReader,
  Icon,
  type HelpTopic,
  type IconName,
} from "@gumlark/blipit-components/game";
import * as React from "react";
import "@gumlark/blipit-components/help.css";
import { ArrowRight, Goal } from "lucide-react";
import "./guide.css";

declare const __ICE_RELEASES__: { version: string; notes: string[] }[];
const repository = "https://github.com/gumlark/blipit-benchboss";
const email = "hello@gumlark.com";
const reportPrompt =
  "What happened, or what is your idea?\n\n\nSteps to reproduce\n\n\nGame seed, period and clock (optional)\n\n\nBrowser and device\n";
const emailUrl = `mailto:${email}?subject=${encodeURIComponent(dynasty.name)}&body=${encodeURIComponent(reportPrompt)}`;
const issue = (body: string) => repository + "/issues/new?body=" + encodeURIComponent(body);
const forms = [
  {
    label: "Something is broken",
    hint: "Describe a crash, missing data or a problem with the picture, sound or controls.",
    href: issue(reportPrompt),
    testId: "contact-page-issue-link",
  },
  {
    label: "A play or call looks wrong",
    hint: "Describe the play and include the game seed, period and clock if you know them.",
    href: issue(
      "What happened on the ice?\n\n\nWhat did you expect?\n\n\nGame seed, period and clock\n\n\nViewing mode and manager decisions\n",
    ),
    testId: "contact-page-wrong-play-link",
  },
  {
    label: "Suggest an idea",
    hint: "Tell us what you would like to do in Bench Boss Hockey and how it would help.",
    href: issue("What would you like to do?\n\n\nHow would it improve the game?\n"),
    testId: "contact-page-idea-link",
  },
];
const openFont = {
  license: "SIL Open Font License 1.1",
  licenseUrl: "https://openfontlicense.org",
};
const gpl = { license: "GPL-3.0-only", licenseUrl: repository + "/blob/main/LICENSE" };
const rocketbox = {
  source: "https://github.com/microsoft/Microsoft-Rocketbox",
  license: "MIT License",
};
const creditCopy =
  "By gumlark and contributors. All clubs and players are fictional. The cover is a still from the live 3D rink, photographed during the Summit and Bolts game.";
const credits = [
  {
    title: "The game",
    items: [
      {
        what: dynasty.name,
        by: "Hockey simulation, presentation, equipment and music by Gumlark.",
        source: repository,
        ...gpl,
      },
      {
        what: "BlipIt Core",
        by: "Shared game controls, navigation and the Gumlark studio opening.",
        source: "https://github.com/gumlark/blipit-core",
        ...gpl,
      },
      {
        what: "BlipIt Baseball Legends",
        by: "Audio, scheduling, camera tools and character rigs adapted for hockey.",
        source: "https://github.com/gumlark/blipit-legends",
        ...gpl,
      },
    ],
  },
  {
    title: "Characters and rink",
    items: [
      {
        what: "Rocketbox player faces",
        by: "Adapted from the Microsoft Rocketbox Avatar Library. Copyright 2020 Microsoft.",
        ...rocketbox,
        licenseUrl: "/people/LICENSE-rocketbox.txt",
      },
      {
        what: "Spectators",
        by: "Microsoft Rocketbox avatars, adapted for the stands. Copyright 2020 Microsoft.",
        ...rocketbox,
        licenseUrl: "/people/fans/LICENSE.txt",
      },
      {
        what: "Three.js",
        by: "The Three.js authors. Renders the 3D rink.",
        source: "https://github.com/mrdoob/three.js",
        license: "MIT License",
        licenseUrl: "https://github.com/mrdoob/three.js/blob/dev/LICENSE",
      },
    ],
  },
  {
    title: "Voices and arena",
    items: [
      {
        what: "First Shift",
        by: "Gumlark’s hockey arrangement of the BlipIt theme uses recordings from the Versilian Studios Chamber Orchestra 2 Community Edition.",
        source: "https://github.com/sgossner/VSCO-2-CE/tree/6dd651d5",
        license: "CC0",
        licenseUrl: "https://creativecommons.org/publicdomain/zero/1.0/",
      },
      {
        what: "Rink boards",
        by: "Verticopolis and Gumlark artwork from BlipIt. For ad space, contact hello@gumlark.com. The other sponsors are fictional.",
        source: "https://github.com/gumlark/blipit-core/blob/v0.6.1/docs/boards.md",
        ...gpl,
      },
      {
        what: "Synthetic commentary",
        by: "Jules, Mara and the public-address voice use synthetic performances generated with KittenML Kitten TTS Nano.",
        source: "https://huggingface.co/KittenML/kitten-tts-nano-0.8-int8",
        license: "Apache License 2.0",
        licenseUrl: "https://www.apache.org/licenses/LICENSE-2.0",
      },
      {
        what: "Crowd recordings",
        by: "Freesound contributors include eeease, FoolBoyMedia, cognito perceptu, phillyfan972, AlaskaRobotics, jayfrosting, jentlemen, HowardV, phmiller42, meisterleise and lafashion. BlipIt Baseball Legends mixes their recordings with generated voices.",
        source: "https://freesound.org",
        license: "CC0",
        licenseUrl: "https://creativecommons.org/publicdomain/zero/1.0/",
      },
    ],
  },
  {
    title: "Design",
    items: [
      {
        what: "Inter",
        by: "The Inter Project Authors.",
        source: "https://github.com/rsms/inter",
        ...openFont,
      },
      {
        what: "Barlow Condensed",
        by: "The Barlow Project Authors.",
        source: "https://github.com/jpt/barlow",
        ...openFont,
      },
      {
        what: "BlipIt wordmark",
        by: "Custom lettering based on Caprasimo by the Caprasimo Project Authors.",
        source: "https://github.com/docrepair-fonts/caprasimo-fonts",
        ...openFont,
      },
      {
        what: "Studio lettering",
        by: "Bricolage Grotesque by Mathieu Triay.",
        source: "https://fonts.google.com/specimen/Bricolage+Grotesque",
        ...openFont,
      },
      {
        what: "Lucide icons",
        by: "Lucide contributors with portions by Cole Bemis from Feather.",
        source: "https://github.com/lucide-icons/lucide",
        license: "ISC and MIT",
        licenseUrl: "https://github.com/lucide-icons/lucide/blob/main/LICENSE",
      },
    ],
  },
];

type Topic = {
  category: string;
  icon: IconName | "rink";
  key: string;
  title: string;
  summary: string;
  route?: [string, string];
  sections: [string, string][];
};
const topics: Topic[] = [
  {
    key: "getting-started",
    category: "Start here",
    icon: "play",
    title: "Your first game",
    summary: "Watch a faceoff in a few clicks, then try the bench.",
    route: ["New exhibition game", "/exhibition/new"],
    sections: [
      [
        "1. Pick a matchup",
        "Choose two different clubs and a starting goalie for each. The first club plays away, the second at home. Use Swap home and away to reverse them. Choose Watch to let both benches run themselves, or Away or Home to coach that side.",
      ],
      [
        "2. Choose a view",
        "Classic keeps the score, rink and play-by-play together and works well on a slow connection. Try 3D to follow the puck from the seats. Choose Radio for a listening view. Check Announcers separately, then choose Drop the puck.",
      ],
      [
        "3. Follow the first shift",
        "The center tries to win the faceoff. Watch a winger skate wide to give the puck carrier a passing option. When a defender moves deep, look for a forward dropping back to cover.",
      ],
      [
        "4. Take the bench",
        "Open your bench and choose Game plan. Try changing the breakout. Carry favors skating the puck out, Stretch looks for longer passes up ice and Chip sends the puck past the defense.",
      ],
      [
        "Play it again",
        "Keep the seed, teams, roster order, starting goalies, rules and coaching inputs the same to reproduce a game. Coaching at a different moment can change the result.",
      ],
    ],
  },
  {
    key: "hockey-basics",
    category: "Watch a game",
    icon: "rink",
    title: "Read the rink",
    summary: "Find the blue lines, goal line, crease and slot.",
    sections: [
      [
        "The puck goes first",
        "If your team is attacking to the right, its attacking zone is beyond the right blue line. Put the puck over that line before a teammate skates in. The teams switch ends between periods.",
      ],
      [
        "Where shots become dangerous",
        "The blue paint in front of the goal is the crease. The slot is the space between the faceoff circles in front of the net. A screen there can hide a shot from the goalie. Behind the goal line, the goalie can play the puck inside the marked trapezoid.",
      ],
      [
        "What the five skaters do",
        "A center and two wings make a forward line. The two defenders usually stay behind the forwards. Players change during play, so the lineup you see at the next whistle can be different.",
      ],
      [
        "When the horn sounds",
        "Three 20-minute periods make a regulation game. The clock stops for whistles. A goal requires the entire puck to cross the goal line inside the frame. Tied games continue to overtime.",
      ],
    ],
  },
  {
    key: "game-screen",
    category: "Watch a game",
    icon: "watch",
    title: "Scoreboard and controls",
    summary: "Read the clock, strength, shots and live tables.",
    route: ["Start watching", "/exhibition/new"],
    sections: [
      [
        "Read across a row",
        "The visitors are first. P1 through P3 show goals in each period. OT adds extra time. SO shows successful shootout attempts. The winner earns one extra goal on the scoreboard regardless of the number of successful attempts.",
      ],
      [
        "Read the strength",
        "Five on five means five skaters on each side, usually with a goalie apiece. A 5-on-4 gives the first club an extra skater. EN beside a club’s short name means its net is empty. Check the penalty clocks to see when a skater can return.",
      ],
      [
        "Follow a player",
        "Switch the club on the stats table and choose a player’s name for their career record. On a narrow phone, scroll the table sideways to reach the remaining columns.",
      ],
      [
        "Control the pace",
        "Classic and Radio share Slow, Normal and Fast. In 3D, Realistic runs at game speed and Brisk doubles the pace. Fast runs at six times normal speed. Instant runs ahead without waiting for the booth. A manager decision can still pause play.",
      ],
      [
        "Keyboard shortcuts",
        "Press K to pause or resume, N to skip the intro or advance to the next play, and R to replay. During a replay, N or R returns to live action. Esc also ends a replay outside fullscreen. Use F to toggle fullscreen and C to change cameras in 3D. Shortcuts stay out of the way when you edit a field.",
      ],
    ],
  },
  {
    key: "3d-broadcast",
    category: "Watch a game",
    icon: "float",
    title: "TV, radio and replays",
    summary: "Change cameras, listen to the booth or go back to a play.",
    sections: [
      [
        "Pick your angle",
        "Your first game opens in 3D with captions on. Change captions in Broadcast settings under Live. Your view and caption choices carry over to the next game. Both 3D and Radio include the warmup, starting goalies and opening lines. Choose Skip intro or press N to go to the faceoff. Instant skips the introductions. In 3D, open More and choose Stats and play-by-play for the score, shots and events up to the frame you are watching. Director follows the puck and tightens the shot around the goal. It cuts to the penalized skater after a call, visits the benches at intermission and follows penalty shots from behind the shooter. Try Wide or Overhead for passing lanes, End zone for a goalie’s angle, or Referee to see a play from ice level. Open Whose eyes to pick a goalie or another dressed player by name.",
      ],
      [
        "Take a seat",
        "In 3D, open More, then Choose a seat. Pick a section, row and seat. Drag or use the arrow keys to look around. Pinch, scroll or press + and − to zoom. Zoom past 1.4× to raise binoculars, up to 8×. Choose Big screen to face the arena display. Press Home or choose Watch the play to follow the puck again. In Free view, use arrows to pan, Shift and arrows to orbit, and Home to reset.",
      ],
      [
        "Replay",
        "A replay uses recent pictures. It cannot add a shot, change a score or make a coach decide twice. Return to Live to pick up play. A newly opened game needs some playing time before there is anything to replay. Replays from a seat or a player's view start on TV. After the game, Highlights shows goals and penalty attempts from this viewing session. Skip between clips or choose Done to return to the final recap.",
      ],
      [
        "Hear the game",
        "Jules calls the play. Mara explains the chances. Television leaves room for the picture. Radio adds the direction of play, location and game situation. Seats and first-person views start with the announcers off. Open More, then Announcers and sound to change them. Use captions if speech is unavailable. Fast skips routine calls.",
      ],
      [
        "Where the sound comes from",
        "The two voices use locally generated recordings. Custom names may use a voice installed on your device. Without a suitable voice you may hear a shorter call. The event log keeps player names. Music controls both the menu theme and the rink organ. The theme continues in Help and stops when a game starts. Alerts controls the decision chime separately. Adjust voices, crowd, ice sounds and arena PA independently.",
      ],
      [
        "Trouble with 3D",
        "The rink needs WebGL 2. If the browser blocks it, use Classic or Radio. For a different look in 3D, choose Matinee, Evening or Night under arena lighting. The indoor lights change without affecting the clock or play. Auto chooses a detail level and adjusts resolution during play. Low reduces crowd and ice effects. Medium keeps ice effects, High adds detail and Ultra increases resolution on supported screens. Broadcast settings show the actual drawing size. Download 3D while connected before you rely on it offline.",
      ],
    ],
  },
  {
    key: "manager-mode",
    category: "Take charge",
    icon: "manager",
    title: "Manage a team",
    summary: "Change tactics, handle special teams and know when to pull the goalie.",
    sections: [
      [
        "Read the bench",
        "Choose the club you want to coach. A decision pauses play for up to ten seconds. Open your bench to pause the countdown while you check tactics or player energy. Help also holds the clock and decision until you close it. Close the panel to answer. If time runs out, your current setup stays in place.",
      ],
      [
        "Make a change",
        "Open Lines to select a forward line, defense pair or goaltender. Changes wait for a safe opportunity. Watch for tired skaters heading to the bench in waves, with the puck carrier staying on the ice. Choose Rotate automatically to release a line or pair. After icing, the offending team must keep its skaters for the next draw.",
      ],
      [
        "Stop a rush",
        "Counter sets one forechecker, lower pressure and a stretch breakout. Press sets three forecheckers, high pressure and a chip breakout. You can adjust each setting separately. A high forecheck sends more skaters after the puck. If your defenders keep facing odd-man rushes, lower the forecheck and use Protect. Try line matching to respond to the opposing unit.",
      ],
      [
        "Power play and penalty kill",
        "Umbrella spreads the attack to open passing lanes. Crash sends an extra body toward the crease. On the kill, protect the middle and send a challenger only when the puck gets close. Set the first units in the team editor before the season starts.",
      ],
      [
        "Use your timeout",
        "Call one timeout per game at a stoppage to restore energy. You cannot use it after your team ices the puck.",
      ],
      [
        "A goal down late",
        "Once you have the puck deep, open Lines and choose Pull goalie for an extra attacker. An interception can lead to an empty-net goal. Use Return goalie after tying the score. In regular-season overtime, you must wait for a stoppage to bring the goalie back. An empty-net loss costs the overtime point unless a delayed penalty is pending against the opponent.",
      ],
      [
        "Shootout",
        "In Lines, choose your goaltender before the first attempt. The goalie stays in for the whole shootout. Expand Shootout order to rank your first five skaters. The visitors shoot first. Ejected players and skaters still serving a misconduct are ineligible. A minor alone does not rule a shooter out. If the shootout continues, other eligible skaters take turns until the shorter list runs out and both teams can reuse shooters.",
      ],
    ],
  },
  {
    key: "decision-tuning",
    category: "Take charge",
    icon: "settings",
    title: "Decision tuning",
    summary: "Choose the questions you want and trade risk for possession.",
    sections: [
      [
        "A quieter bench",
        "In Decision tuning, uncheck situations under Ask before changing to keep your current tactics without a prompt. Raise Minimum energy loss for matchup prompts to wait until someone on the ice is tired. To stop coaching during an exhibition question, open your bench and choose Keep current and hand both benches to AI. Notifications need browser permission.",
      ],
      [
        "Protect a lead",
        "Start with Protect, one forechecker and less pressure. A defender is less likely to jump into the play. Carry favors skating the puck out. Chip can relieve pressure but risks icing at even strength.",
      ],
      [
        "Chase a tie",
        "Try Attack, more pressure and Stretch. Watch for defenders pinching and a center rotating back to cover. In the last five minutes of the third period, a trailing computer coach on Balanced switches to Attack.",
      ],
      [
        "Play the matchup",
        "Match lines if you want a response to the other team. Pick a specific line to override the rotation. Return to automatic changes so the same players do not have to stay out.",
      ],
    ],
  },
  {
    key: "teams",
    category: "Take charge",
    icon: "teams",
    title: "Teams and players",
    summary: "Build a club, edit a player and set every line.",
    route: ["Manage teams", "/teams"],
    sections: [
      [
        "Name your club",
        "Choose Create new team. Give the team a unique name and optionally add a city. The short name takes two or three letters. Make the whole team for me keeps what you typed and fills the openings. For a saved club, go straight to Name, Look or Players. A warning icon points to a section worth checking.",
      ],
      [
        "Pick a uniform",
        "In Look, choose colors, logo, jersey front, sleeves and stripes. Use Home or Road to check each kit. A new club’s logo follows its name until you pick one. Renaming a saved club keeps its logo. Open Logo and select Use the logo from the name to refresh it. If the teams’ colors clash, the visitors may wear an alternate jersey for that game.",
      ],
      [
        "Fill just the openings",
        "Add player fills the first missing position. Give each player a unique number from 0 to 99. Edit the name, position, shooting or catching hand, appearance and equipment. Turn the 3D model or zoom in on the face to check your choices. Choose Done, then Fill them for me. Your players stay on the roster. Undo removes the generated additions in one step.",
      ],
      [
        "Dress twenty",
        "Dress four lines of center, left wing and right wing, three defense pairs and two goalies. A generated roster has 23 players. Anyone beyond the first 20 is a scratch. Use Auto-arrange if assignments need work. On a complete roster, drag a grip onto another player or tap two grips. With a keyboard, press Space on a grip, move with the arrows, then press Space again.",
      ],
      [
        "Manage the units",
        "Choose Special units for your starter, five power-play skaters, four penalty killers, three overtime skaters and five shootout choices. Picking a skater already in that group swaps places. These assignments follow lineup slots if you reorder players.",
      ],
      [
        "Spend ratings carefully",
        "Each main rating can reach 96. Spend up to 320 points across the four main ratings. Skaters have skating, shot, passing and awareness. Goalies use reflexes instead of shot. Saving locks these ratings. Supporting skills and tendencies can still change when the club is free.",
      ],
      [
        "Keep or discard",
        "Done returns to the roster. Undo and Redo step through recent edits. Save team commits the club. A draft can survive a reload in the same tab, but its undo history ends when you leave. Cancel lets you discard changes. During a season you can still edit the club’s look. Names and players stay locked. Past results keep the roster from game time.",
      ],
    ],
  },
  {
    key: "leagues",
    category: "Take charge",
    icon: "trophy",
    title: "Run a league",
    summary: "Build the schedule and follow the standings through the final.",
    route: ["Leagues", "/leagues"],
    sections: [
      [
        "Choose the field",
        "Use eight teams for 14, 28 or 42 games each. Sixteen teams play 60 games apiece in two conferences with two divisions each. Opponents stay inside their conference until the final.",
      ],
      [
        "Make the clubs",
        "All autogen builds the entire field. Mixed combines your clubs with generated opponents. Hand-pick fills every slot from saved teams. A club can play in one active league at a time. Choose Classic, Sci-fi, Whimsical or Mix. Higher parity brings generated ratings closer together. Each season gets a fresh draw automatically. To replay a setup, open Advanced options under Clubs and enter the master seed with the same clubs and settings.",
      ],
      [
        "Review the draw",
        "In a sixteen-team league, arrange four clubs in each division and check the conference and division names before creating the season. Choose a team to manage or watch the whole league.",
      ],
      [
        "Advance one day",
        "Every scheduled game on a day must finish before the next day opens. Simulated games use the same player decisions and rules as watched games. After heavy or consecutive starts the computer may give the backup goalie a turn.",
      ],
      [
        "Break a tie",
        "The order is points, fewer games played, regulation wins, wins without shootouts, all wins, goal differential, then goals scored. A seeded draw separates clubs still tied.",
      ],
      [
        "Eight teams",
        "Choose a best-of-three final between the top two clubs, or send four clubs through best-of-three semifinals to a best-of-five final. The highest seed meets the lowest.",
      ],
      [
        "Sixteen teams",
        "Both division winners in each conference qualify ahead of the next two clubs. Best-of-three semifinals lead to best-of-five conference finals. The conference champions meet in a best-of-seven series. Playoff games do not alter regular-season standings.",
      ],
    ],
  },
  {
    key: "rules",
    category: "Look something up",
    icon: "random",
    title: "Rules and whistles",
    summary: "Offside, icing, delayed penalties, overtime and shootouts.",
    sections: [
      [
        "Offside",
        "An attacker entering ahead of the puck may need to tag up by clearing the attacking zone. Touching the puck too soon stops play. A goal on a delayed offside is waved off.",
      ],
      [
        "Icing",
        "Sending the puck from behind center beyond the other goal line can bring the draw back to your end. The game estimates who would reach the puck first. An attacking skater can beat the icing call by winning that race. A shorthanded team may clear the puck the length of the rink.",
      ],
      [
        "Other whistles",
        "A goalie who controls the puck can freeze it for a faceoff. A hand pass outside the defending zone, a high stick playing the puck or a puck over the glass can stop play. Goalie interference can erase a goal.",
      ],
      [
        "Delayed call",
        "The non-offending side can keep playing until the offending side gains possession or another whistle ends play. Its goalie may head off for an extra attacker during the delay. If the attacking team scores, an eligible minor already on the clock ends first. Otherwise the goal can cancel a pending minor.",
      ],
      [
        "Time in the box",
        "A minor lasts two minutes. A double minor is two consecutive minors. A power-play goal can end one minor. A shorthanded goal does not. A major lasts five minutes even if a goal is scored. Fighting majors offset each other, but an instigator can also get a minor. A ten-minute misconduct removes the player without reducing team strength. An ejected player cannot return.",
      ],
      [
        "Strength",
        "Penalties cannot reduce a team below three skaters. A third penalty can wait in a queue. When it starts, a player whose clock just expired may have to stay in the box until a whistle or another opening. In regular-season overtime a penalty usually adds a skater to the other side. After it expires, play can continue four on four until the next whistle.",
      ],
      [
        "Extra time",
        "Regular-season overtime lasts up to five minutes, normally three on three. The first goal wins. If still tied, each club gets up to three shootout attempts, then paired rounds until a winner emerges. Playoff overtime repeats full twenty-minute periods until a goal. Turn on Playoff overtime in an exhibition to use that format instead of a shootout.",
      ],
      [
        "Simulation limits",
        "The game estimates the icing race and checks for traffic in the crease. A foul from behind on a clear breakaway can give the puck carrier a penalty shot or an awarded goal against an empty net. During the approach, the clock stops and the defending goalie stays in. A penalty-shot goal counts in the scorer’s totals and leaves penalty clocks intact. There is no separate referee review desk.",
      ],
    ],
  },
  {
    key: "stats",
    category: "Look something up",
    icon: "stats",
    title: "Read the records",
    summary: "Decode skater totals, goalie rates and standings points.",
    route: ["Career stats", "/stats"],
    sections: [
      [
        "Skaters",
        "GP counts games played. G is goals, A assists and PTS their sum. A goal can have up to two assists. EN marks an empty net when a skater replaces the goalie. SO beside the final score marks a shootout. SOG means shots on goal. Blocks and shots wide do not count. PPG and SHG are power-play and shorthanded goals.",
      ],
      [
        "Beyond goals",
        "Plus/minus changes for skaters on the ice at qualifying goals. Power-play goals and penalty shots are excluded. PIM is penalty minutes. TOI is time on ice. FO shows draws won and taken. BLK, HIT and TA count blocks, hits and takeaways.",
      ],
      [
        "Goalies",
        "SA counts shots faced and SV counts saves. GA is goals allowed. Save percentage is saves divided by shots faced. Goals-against average is goals allowed per 60 minutes played. SO in a goalie table means shutouts. Empty-net goals do not count against a goalie. To qualify for save percentage and goals-against average rankings, a goalie must face at least one shot and average 20 or more minutes per team game in the selected part of the season.",
      ],
      [
        "Standings",
        "A win is worth two points. An overtime or shootout loss usually earns one. Regulation losses earn none. GF and GA are goals for and against. Goal differential subtracts goals against from goals for. A shootout win adds one to the winning club’s final score without crediting an individual goal.",
      ],
      [
        "Look back",
        "Choose a player’s name to follow their game log. A save keeps the names and numbers from that matchup. Changing a uniform or name later does not rewrite a finished game.",
      ],
    ],
  },
  {
    key: "saves",
    category: "Keep your games safe",
    icon: "saves",
    title: "Saves and privacy",
    summary: "Resume a game and keep local records safe.",
    route: ["Saved games", "/saves"],
    sections: [
      [
        "Pick up where you left off",
        "Open Saved games and choose Resume beside an unfinished game or Recap beside a completed one. Home offers a shortcut to an unfinished game. League games also belong to their season.",
      ],
      [
        "Keep three exhibitions",
        "Each exhibition uses one slot. Before a fourth game starts, you’ll be asked whether to replace the one you played least recently. Cancel to keep it. Deleting a slot removes that save. Completed career records are separate.",
      ],
      [
        "Where your data lives",
        "This browser stores your clubs, seasons, games and records on this device. Settings stay local and unfinished team drafts belong to the current tab. Clearing site data or closing a private session can erase your work. Nothing is synced to a cloud account.",
      ],
      [
        "Back up or restore",
        "Save your changes first. In Saved games, choose Back up or restore, then Prepare backup and Download backup. Keep the .blipit file private. To restore your teams, leagues, saves and career records, open the file on the same screen, check the summary and choose Use this copy. You can switch back with Open original library. Your settings and unfinished edits stay on the device.",
      ],
      [
        "Recover safely",
        "If an older save cannot open, leave the site data in place. Use the app version that created it. For a newer save, update the game first. If the browser cannot write, make room on the device and allow site storage.",
      ],
    ],
  },
  {
    key: "glossary",
    category: "Look something up",
    icon: "help",
    title: "Hockey glossary",
    summary: "Look up the language of the bench and the booth.",
    sections: [
      [
        "Breakout",
        "Moving the puck out of your defending end under control. A stretch pass looks farther up the rink.",
      ],
      ["Cycle", "Passing around the offensive zone to move defenders and open a shot."],
      ["Dump and chase", "Sending the puck deep, then skating after it to regain control."],
      ["Forecheck", "Pressure applied while the opponent tries to leave its defending zone."],
      [
        "Pinch",
        "A defender moves down the boards to keep the attack alive. Another player should cover the vacated space.",
      ],
      [
        "Power play and penalty kill",
        "The power play has a numerical advantage. The penalty kill tries to survive with fewer skaters.",
      ],
      [
        "Rebound",
        "A loose puck after a save. It can produce a second chance before the goalie resets.",
      ],
      ["Scratch", "A roster player who is outside the twenty dressed for the game."],
      ["Screen and tip", "A screen blocks the goalie’s view. A tip changes the flight of a shot."],
      [
        "Shift",
        "One uninterrupted turn on the ice. A skater can change on the fly or at a stoppage.",
      ],
      [
        "Tag up",
        "Clear the attacking zone after entering early so the team can legally attack again.",
      ],
    ],
  },
  {
    key: "troubleshooting",
    category: "Keep your games safe",
    icon: "warning",
    title: "Fix a problem",
    summary: "Restore sound, find a save, install the game or recover from a graphics error.",
    sections: [
      [
        "The game will not start",
        "Choose two distinct teams and enter a game seed. In Manage teams, check the roster and save. Follow each validation message to find the missing assignment.",
      ],
      [
        "A player cannot swap",
        "Make sure all twenty places are filled. Goalies trade places only with goalies. Among dressed skaters, swap forwards with forwards and defenders with defenders. A scratched skater can take either kind of slot. Open a player to change position. After saving, a skater cannot become a goalie or vice versa.",
      ],
      [
        "The booth is silent",
        "Tap a control to unlock browser audio. Check that Announcers is set to TV or Radio and that commentary is audible. Leave Instant speed. Use captions if speech remains unavailable.",
      ],
      [
        "The clock stopped",
        "Look for a pending decision, intermission, replay or pause. Bring the game tab forward. Background tabs on mobile can be suspended by the operating system.",
      ],
      [
        "Notifications are missing",
        "Turn on decision alerts only if you want them. If you blocked notifications, open your browser’s permissions for this site. On supported devices you can accept the suggested change or keep your setup from the alert while the game stays open. Tap the alert to return to the game. If your device cannot show notifications, use the on-screen prompt.",
      ],
      [
        "The picture is blank",
        "Return to Classic. Check WebGL 2 support and hardware acceleration, or try another browser. Choose a lower quality if the picture stutters.",
      ],
      [
        "Install or use offline",
        "While connected, open BlipIt Bench Boss Hockey and let it finish loading. Choose Install from the browser menu when available. On iPhone or iPad use Share, then Add to Home Screen. Open Settings and check Offline broadcast. You can stop, resume or remove the voices and arena sounds. If data saving is on or the connection is limited, choose Download now or wait until you reconnect. For 3D, choose Download 3D for offline play. A retry keeps files already saved. Wait for the saved messages and test offline before traveling.",
      ],
      [
        "A save is missing",
        "Use the same device, browser and profile. Look in the league schedule for a season game. A private window, cleared site data or insufficient local space can prevent a save from appearing.",
      ],
    ],
  },
  {
    key: "whats-new",
    category: "About the game",
    icon: "star",
    title: "What’s new",
    summary: "See what’s changing in the beta and how to report a play.",
    sections: [
      [
        "Playing the Bench Boss Hockey beta",
        "Bench Boss Hockey is a work in progress. We’re tuning skating, puck movement and goaltending across the game. Classic, 3D and Radio all use the same simulation. If a play looks wrong, note the game seed, period, clock and view, then choose “Report a bug or idea” at the bottom of the page. Back up a league you want to keep from Settings.",
      ],
      [
        "Build a league",
        "The home screen opens your active league or helps you start one. Pick two clubs in the division grid to swap places. Open a club from the standings, then choose a name for its player card. Select a season row to see the games behind it.",
      ],
      [
        "At the crease",
        "Goalies read the height and angle of the shot, seal the ice with their pads and reach for pucks with the catcher or blocker. Look for an outlet after a clean stop.",
      ],
      [
        "Every shift has a story",
        "The rink, booth and box score share one running game. Follow the same club from the first faceoff through overtime, a shootout or a playoff series.",
      ],
      [
        "A quieter start",
        "Turn on reduced motion on your device to skip the studio opening. First-person cameras then hold their view during a play and reset at the next restart. You can replay the opening from this page when reduced motion is off.",
      ],
    ],
  },
  {
    key: "credits",
    category: "About the game",
    icon: "teams",
    title: "Credits",
    summary: "Game, artwork, voices, music and licenses.",
    sections: [
      [dynasty.name, creditCopy],
      ...credits.map(({ title, items }): [string, string] => [
        title,
        items.map(({ what, by, license }) => [what, by, license].join(" ")).join(" "),
      ]),
    ],
  },
  {
    key: "contact",
    category: "About the game",
    icon: "contact",
    title: "Report a bug or idea",
    summary: "Prepare a useful report without sending private data.",
    sections: [
      [
        "Reproduce the problem",
        "Note the screen, game seed, period and clock, then write the shortest steps that show the issue. Include what you expected and what happened. For visual issues include the viewing mode, device and browser.",
      ],
      [
        "Check what you share",
        "Remove any personal player names and private information from screenshots. Review your draft before sending. No saves or screenshots are attached automatically.",
      ],
    ],
  },
];
const topicRoute = (key: string) =>
  ["contact", "credits"].includes(key) ? "/" + key : "/help/" + key;
function Rink() {
  return (
    <figure className="guide-rink">
      <svg
        viewBox="0 0 220 96"
        role="img"
        aria-label="Overhead rink, attacking to the right. The area between the two blue lines is the neutral zone. Red lines mark the trapezoid behind each goal."
      >
        <rect x="10" y="5" width="200" height="85" rx="28" fill="#ebf7ff" />
        {[false, true].map((mirror) => (
          <g
            key={String(mirror)}
            transform={mirror ? "translate(220 0) scale(-1 1)" : undefined}
            stroke="#ba435b"
            strokeWidth=".72"
            fill="none"
          >
            <path d="M21 11 V84 M10 33.5L21 36.5 M10 61.5L21 58.5" />
            <path d="M21 44.5H18Q17.5 47.5 18 50.5H21Z" fill="#f7feff" strokeWidth="1.1" />
            <path d="M21 43.5h4.5Q28.5 47.5 25.5 51.5H21Z" fill="#9cdafa" />
            {[25.5, 69.5].map((y) => (
              <g key={y}>
                <circle cx="41" cy={y} r="15" />
                <circle cx="41" cy={y} r="1.25" fill="#ba435b" />
                <circle cx="90" cy={y} r=".9" fill="#ba435b" />
              </g>
            ))}
          </g>
        ))}
        <path d="M85 5V90 M135 5V90" stroke="#2667b5" strokeWidth="1.8" />
        <path d="M110 5V90" stroke="#cc3452" strokeWidth="1.4" />
        <circle r="13" cx="110" cy="47" fill="none" stroke="#4686b4" strokeWidth=".75" />
        <g
          fill="#071a37"
          stroke="#ebf7ff"
          strokeWidth="1.8"
          paintOrder="stroke"
          fontWeight="700"
          textAnchor="middle"
          fontSize="6.4"
        >
          <text x="56" y="49">
            Defending
          </text>
          <text x="110" y="49">
            Neutral
          </text>
          <text x="167" y="49">
            Attacking
          </text>
        </g>
        <path d="M93 71H127L122 66M127 71L122 76" stroke="#0d2445" strokeWidth="2" fill="none" />
      </svg>
      <figcaption>
        The arrow shows the direction of play. Each net sits behind the blue crease.
      </figcaption>
    </figure>
  );
}
// Keep routes, hockey terms, diagrams and release notes here. Core owns
// grouping, search, topic and section links, focus and the responsive reader.
const index: HelpTopic[] = topics.map(({ key, title, category, icon, summary, sections }) => {
  const content: HelpTopic["sections"][number][] = sections.map(([name, body], i) => ({
    id: name
      .toLowerCase()
      .replace(/[’']/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, ""),
    title: name,
    searchText: body,
    content: (
      <>
        {key === "hockey-basics" && i === 0 && <Rink />}
        <p>{body}</p>
      </>
    ),
  }));
  if (key === "whats-new") {
    for (const { version, notes } of __ICE_RELEASES__) {
      content.push({
        id: "version-" + version.replaceAll(".", "-"),
        title: "Version " + version,
        searchText: notes.join(" "),
        content: (
          <ul>
            {notes.map((note, i) => (
              <li key={i}>{note}</li>
            ))}
          </ul>
        ),
      });
    }
  }
  return {
    id: key,
    href: topicRoute(key),
    title,
    category,
    icon: icon === "rink" ? <Goal size={26} /> : <Icon name={icon} size={26} />,
    description: summary,
    sections: content,
  };
});

type Props = { path: string; go: (path: string) => void; onClose?: () => void };
export function Guide({ path, go, onClose }: Props) {
  const [query, setQuery] = React.useState("");
  const topic = topics.find((t) => t.key === path.split("/").filter(Boolean).at(-1));
  const heading = topic?.title ?? "How to Play";
  const support = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    const old = document.title;
    if (!onClose) document.title = pageTitle(heading + " · " + dynasty.name);
    const title = support.current?.querySelector("h1");
    if (title) {
      title.tabIndex = -1;
      title.focus();
    }
    return () => {
      if (!onClose) document.title = old;
    };
  }, [heading, onClose]);
  const replay = () => {
    try {
      localStorage.removeItem("blipit-ice:studioIntroSeen");
      location.assign("/");
    } catch {
      go("/");
    }
  };
  const directory = () => go("/help");
  if (topic?.key === "contact" || topic?.key === "credits") {
    return (
      <div className="guide guide-support" ref={support}>
        {topic.key === "contact" ? (
          <>
            <ContactPage onBack={directory} forms={forms} email={email} emailUrl={emailUrl} />
            <section className="card stack">
              {topic.sections.map(([title, body]) => (
                <div key={title}>
                  <h2>{title}</h2>
                  <p>{body}</p>
                </div>
              ))}
              <a href={repository} target="_blank" rel="noopener noreferrer">
                Game repository
              </a>
            </section>
          </>
        ) : (
          <CreditsPage onBack={directory} credits={credits} copy={creditCopy} />
        )}
        <a
          href="/help"
          onClick={(e) => {
            if (e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
            e.preventDefault();
            directory();
          }}
        >
          All topics
        </a>
      </div>
    );
  }
  const action = topic?.route;
  return (
    <div className="guide">
      <HelpReader
        topics={index}
        embedded={!!onClose}
        homeHref="/help"
        title={onClose ? "Hockey guide" : "How to Play"}
        currentId={topic?.key ?? null}
        query={query}
        onQueryChange={setQuery}
        onNavigate={(id) => go(id ? topicRoute(id) : "/help")}
        onBack={onClose ?? (() => go("/"))}
        backLabel={onClose ? "Back to game" : "Home"}
      >
        {!topic && !query.trim() && (
          <BetaNote>Search for “beta” to learn what’s changing and how to send feedback.</BetaNote>
        )}
        {topic?.key === "rules" && (
          <a
            href="https://media.nhl.com/site/asset/public/ext/2025-26/2025-26Rules.pdf"
            target="_blank"
            rel="noopener noreferrer"
          >
            Rules reference · NHL 2025–26 rulebook (PDF)
          </a>
        )}
        {topic?.key === "whats-new" && !onClose && (
          <button onClick={replay}>Replay studio intro</button>
        )}
        {topic && onClose && (
          <button type="button" onClick={onClose}>
            Back to game
          </button>
        )}
        {action && !onClose && (
          <button className="primary" onClick={() => go(action[1])}>
            {action[0]} <ArrowRight size={16} aria-hidden="true" />
          </button>
        )}
      </HelpReader>
    </div>
  );
}
