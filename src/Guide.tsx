import { dynasty } from "./identity";
import {
  BackBtn,
  ContactPage,
  CreditsPage,
  PageContainer,
  PageHeader,
} from "@gumlark/blipit-components/game";
import * as React from "react";
import { ArrowRight, ChevronRight, Search } from "lucide-react";
import "./guide.css";

declare const __ICE_RELEASES__: { version: string; notes: string[] }[];
const repository = "https://github.com/gumlark/blipit-dynasty";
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
    hint: "Tell us what you would like to do in Hockey Dynasty and how it would help.",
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
  key: string;
  title: string;
  summary: string;
  route?: [string, string];
  sections: [string, string][];
};
const topics: Topic[] = [
  {
    key: "getting-started",
    title: "Your first game",
    summary: "Watch a faceoff in a few clicks, then try the bench.",
    route: ["New exhibition game", "/exhibition/new"],
    sections: [
      [
        "1. Pick a matchup",
        "Choose two different clubs for an exhibition. The first team plays away, the second at home. Stay in watch mode for a hands-off game. The skaters, goalies and coaches make their own decisions.",
      ],
      [
        "2. Choose a view",
        "Classic keeps the score, rink and play-by-play together. Try 3D to follow the puck from the seats. Radio describes where the action is while you listen. Start in Classic if you have a slow connection.",
      ],
      [
        "3. Follow the first shift",
        "The center tries to win the faceoff. Watch a winger skate wide to give the puck carrier a passing option. When a defender moves deep, look for a forward dropping back to cover.",
      ],
      [
        "4. Take the bench",
        "Pick a team to manage. A good first experiment is changing the breakout. Try Stretch for longer passes up ice or Chip to send the puck past the defense.",
      ],
      [
        "Play it again",
        "Keep the seed, teams, roster order, starting goalies, rules and coaching inputs the same to reproduce a game. Coaching at a different moment can change the result.",
      ],
    ],
  },
  {
    key: "hockey-basics",
    title: "Read the rink",
    summary: "Find the blue lines, goal line, crease and slot.",
    sections: [
      [
        "The puck goes first",
        "If your team is attacking to the right, its attacking zone is beyond the right blue line. Put the puck over that line before a teammate skates in. The teams switch ends between periods.",
      ],
      [
        "Where shots become dangerous",
        "The blue paint in front of the goal is the crease. The slot is the space between the faceoff circles in front of the net. A screen there can hide a shot from the goalie. The puck can travel behind the net.",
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
        "Five on five means five skaters on each side, usually with a goalie apiece. A 5-on-4 gives the first club an extra skater. A pulled goalie leaves an empty net. Check the penalty clocks to see when a skater can return.",
      ],
      [
        "Follow a player",
        "Switch the club on the stats table and choose a player’s name for their career record. On a narrow phone, scroll the table sideways to reach the remaining columns.",
      ],
      [
        "Control the pace",
        "Pause for a closer look. Slow, Normal and Fast change how quickly Classic advances. Instant runs ahead without waiting for the booth. Broadcast pace is separate.",
      ],
      [
        "Keyboard shortcuts",
        "Press K to pause or resume, N to skip ahead, R to replay or return to live action and Esc to exit a replay. Use C to change camera and F to toggle fullscreen. Shortcuts stay out of the way when you edit a field.",
      ],
    ],
  },
  {
    key: "3d-broadcast",
    title: "TV, radio and replays",
    summary: "Change cameras, listen to the booth or go back to a play.",
    sections: [
      [
        "Pick your angle",
        "Start a new game in 3D or Radio for the warmup, starting goalies and opening lines. Choose Skip intro or press N to go to the faceoff. Instant goes straight to the result. For the team comparison and play log without leaving fullscreen, open More and choose Stats and play-by-play. During a replay it shows the score, shots and events up to the frame you are watching. Director follows the puck and tightens the shot around the goal. It cuts to the penalized skater after a call, visits the benches at intermission and follows penalty shots from behind the shooter. Try Wide or Overhead for passing lanes, End zone for a goalie’s angle, or Referee to see a play from ice level. You can also pick a goalie or another dressed player by name.",
      ],
      [
        "Take a seat",
        "Pick a section, row and seat. Drag to look around. Pinch, scroll or press + and − to zoom. Zoom past 1.4× to raise binoculars, up to 8×. Press Home or choose Watch the play to reset. In Free view, drag to orbit and double-tap to reset.",
      ],
      [
        "Replay",
        "A replay uses recent pictures. It cannot add a shot, change a score or make a coach decide twice. Return to Live to pick up play. A newly opened game needs some playing time before there is anything to replay. Replays from a seat or a player's view start on TV. After the game, Highlights shows goals and penalty attempts from this viewing session. Skip between clips or choose Done to return to the final recap.",
      ],
      [
        "Hear the game",
        "Jules calls the play. Mara explains the chances. Television leaves room for the picture. Radio adds the direction of play, location and game situation. Use captions if speech is unavailable. Fast skips routine calls.",
      ],
      [
        "Where the sound comes from",
        "The two voices use locally generated recordings. Custom names may use a voice installed on your device. Without a suitable voice you may hear a shorter call. The event log keeps player names. Adjust voices, crowd, effects, arena music, public address and decision chime separately.",
      ],
      [
        "Trouble with 3D",
        "The rink needs WebGL 2. If the browser blocks it, use Classic or Radio. For a different look in 3D, choose Matinee, Evening or Night under arena lighting. The indoor lights change without affecting the clock or play. Auto chooses a detail level and adjusts resolution during play. Low reduces crowd and ice effects. Medium keeps ice effects, High adds detail and Ultra increases resolution on supported screens. Broadcast settings show the actual drawing size. Download 3D while connected before you rely on it offline.",
      ],
    ],
  },
  {
    key: "manager-mode",
    title: "Manage a team",
    summary: "Change tactics, handle special teams and know when to pull the goalie.",
    sections: [
      [
        "Read the bench",
        "Choose the club you want to coach. Decisions pause play. A ten-second countdown lets the game move on if you leave the choice alone. The computer continues to run the other bench.",
      ],
      [
        "Make a change",
        "Switch the forward line or defensive pair. Changes wait for a safe opportunity. Watch for tired skaters heading to the bench in waves, with the carrier staying on the ice. A team called for icing must keep its unit for the next draw.",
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
        "Getting the puck deep is a safer time to pull your goalie. An extra attacker helps keep the puck in, but an interception can lead to an empty-net goal. Recall the goalie after you tie the score. In regular-season overtime a voluntary pull can cost the losing point.",
      ],
      [
        "Shootout",
        "Set the order before the first attempt. Eligible skaters take turns. A player still serving a penalty cannot shoot.",
      ],
    ],
  },
  {
    key: "decision-tuning",
    title: "Decision tuning",
    summary: "Choose the questions you want and trade risk for possession.",
    sections: [
      [
        "A quieter bench",
        "Use decision preferences to turn off questions you prefer to leave alone. A skipped question keeps play moving. In an exhibition, open your bench during a question and choose Keep current and hand both benches to AI to leave Manager Mode. Closing the bench by itself preserves the question. The notification option needs browser permission.",
      ],
      [
        "Protect a lead",
        "Start with Protect, one forechecker and less pressure. A defender is less likely to jump into the play. Carry favors skating the puck out. Chip can relieve pressure but risks icing at even strength.",
      ],
      [
        "Chase a tie",
        "Try Attack, more pressure and Stretch. Watch for defenders pinching and a center rotating back to cover. The trailing club already takes more risks in the last five minutes.",
      ],
      [
        "Play the matchup",
        "Match lines if you want a response to the other team. Pick a specific line to override the rotation. Return to automatic changes so the same players do not have to stay out.",
      ],
    ],
  },
  {
    key: "teams",
    title: "Teams and players",
    summary: "Build a club, edit a player and set every line.",
    route: ["Manage teams", "/teams"],
    sections: [
      [
        "Name your club",
        "Choose Create new team. Give the team a unique name and optionally add a city. The short name takes two or three letters. Make the whole team for me preserves what you typed. You can save immediately or keep editing.",
      ],
      [
        "Pick a uniform",
        "Look lets you choose the main and accent colors, crest, home and road colors, and jersey stripes. Use Home or Road to check each kit. Turn the model, zoom in on the face or use the drawn jersey if 3D is unavailable. Undo and Redo reverse recent edits.",
      ],
      [
        "Fill just the openings",
        "Add player creates one player for the first missing position. Edit the name, number from 0 to 99, position, shooting or catching hand, appearance and equipment. Choose Done, then Fill them for me. Your own players stay on the roster.",
      ],
      [
        "Dress twenty",
        "Dress four lines of center, left wing and right wing, three defense pairs and two goalies. Additional players are scratches. Use Auto-arrange if assignments need work. On a complete roster, drag a grip onto another player or tap two grips. With a keyboard, press Space on a grip, move with the arrows, then press Space again.",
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
        "Done returns from a player to the roster. Save team commits the club. A draft can survive a reload in the same tab. Cancel lets you discard changes. During a season, names and players are locked. Past results keep the roster from game time.",
      ],
    ],
  },
  {
    key: "leagues",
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
        "All autogen builds the entire field. Mixed combines your clubs with generated opponents. Hand-pick fills every slot from saved teams. A club can play in one active league at a time. Choose Classic, Sci-fi, Whimsical or Mix. Higher parity brings generated ratings closer together. Keep the seed to repeat a draw.",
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
    title: "Rules and whistles",
    summary: "Offside, icing, delayed penalties, overtime and shootouts.",
    sections: [
      [
        "Offside",
        "An attacker entering ahead of the puck may need to tag up by clearing the attacking zone. Touching the puck too soon stops play. A goal on a delayed offside is waved off.",
      ],
      [
        "Icing",
        "Sending the puck from behind center beyond the other goal line can bring the draw back to your end. Ice judges a retrieval race. A shorthanded team is allowed to clear the puck the length of the rink.",
      ],
      [
        "Other whistles",
        "A goalie who controls the puck can freeze it for a faceoff. A hand pass outside the defending zone, a high stick playing the puck or a puck over the glass can stop play. Goalie interference can erase a goal.",
      ],
      [
        "Delayed call",
        "The non-offending side can keep playing until the offending side gains possession or another whistle ends play. A goalie may head off for an extra attacker during the delay.",
      ],
      [
        "Time in the box",
        "A minor lasts two minutes. A double minor is two consecutive minors. A power-play goal can end a minor. A shorthanded goal does not. A major lasts five minutes even if a goal is scored. A ten-minute misconduct removes the player without reducing the number of skaters.",
      ],
      [
        "Strength",
        "A team cannot drop below three skaters because of penalties. Extra penalties can wait in a queue. Offsetting calls can keep both clubs at equal strength. In regular overtime the advantage comes from adding skaters. After a penalty expires, even numbers can stay on the ice until a whistle.",
      ],
      [
        "Extra time",
        "Regular-season overtime lasts up to five minutes, normally three on three. The first goal wins. If still tied, each club gets up to three shootout attempts, then paired rounds until a winner emerges. Playoff overtime repeats full twenty-minute periods until a goal.",
      ],
      [
        "Simulation limits",
        "Ice uses simplified on-ice judgments. The game estimates the icing race, checks for traffic in the crease and resolves penalty shots as individual attempts. There is no separate referee review desk.",
      ],
    ],
  },
  {
    key: "stats",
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
        "Each exhibition uses one slot. Before a fourth game starts, Ice asks whether to replace the one you played least recently. Cancel to keep it. Deleting a slot removes that save. Completed career records are separate.",
      ],
      [
        "Where your data lives",
        "This browser stores your clubs, seasons, games and records on this device. Settings stay local and unfinished team drafts belong to the current tab. Clearing site data or closing a private session can erase your work. There is no account, cloud sync or file transfer.",
      ],
      [
        "Recover safely",
        "If an older save cannot open, leave the site data in place. Use the app version that created it. For a newer save, update Ice first. If the browser cannot write, make room on the device and allow site storage.",
      ],
    ],
  },
  {
    key: "glossary",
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
    title: "Fix a problem",
    summary: "Restore sound, find a save, install Ice or recover from a graphics error.",
    sections: [
      [
        "The game will not start",
        "Choose two distinct teams and enter a game seed. In Manage teams, check the roster and save. Follow each validation message to find the missing assignment.",
      ],
      [
        "A player cannot swap",
        "Make sure all twenty places are filled. Goalies trade places with goalies. Swap skaters in the same group, or open an individual player to change position. Check the number is unique.",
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
        "While connected, open Ice and let it finish loading. Choose Install from the browser menu when available. On iPhone or iPad use Share, then Add to Home Screen. Open Settings and check Offline broadcast. You can stop, resume or remove the voices and arena sounds. If data saving is on or the connection is limited, choose Download now or wait until you reconnect. For 3D, choose Download 3D for offline play. A retry keeps files already saved. Wait for the saved messages and test offline before traveling.",
      ],
      [
        "A save is missing",
        "Use the same device, browser and profile. Look in the league schedule for a season game. A private window, cleared site data or insufficient local space can prevent a save from appearing.",
      ],
    ],
  },
  {
    key: "whats-new",
    title: "What’s new",
    summary: "Follow a league, flip through player cards and watch the new goalies.",
    sections: [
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
        aria-label="Overhead rink, attacking to the right. The area between the two blue lines is the neutral zone."
      >
        <rect x="10" y="5" width="200" height="85" rx="28" fill="#ebf7ff" />
        {[35, 185].map((x) =>
          [26, 69].map((y) => (
            <circle
              key={x + "-" + y}
              cx={x}
              cy={y}
              r="14"
              fill="none"
              stroke="#d16578"
              strokeWidth=".7"
            />
          )),
        )}
        {[21, 199].map((x) => (
          <g key={x}>
            <path d={"M" + x + " 11 V84"} stroke="#c33b55" strokeWidth=".85" />
            <path
              d={
                "M" +
                x +
                " 39 h" +
                (x === 21 ? "8" : "-8") +
                " v17 h" +
                (x === 21 ? "-8" : "8") +
                "Z"
              }
              fill="#86d3f5"
            />
          </g>
        ))}
        <path d="M85 5V90 M135 5V90" stroke="#2667b5" strokeWidth="1.8" />
        <path d="M110 5V90" stroke="#cc3452" strokeWidth="1.4" />
        <circle r="13" cx="110" cy="47" fill="none" stroke="#4686b4" strokeWidth=".75" />
        <g fill="#071a37" fontWeight="700" textAnchor="middle" fontSize="6.4">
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
      <figcaption>For the team attacking to the right</figcaption>
    </figure>
  );
}
type Props = { path: string; go: (path: string) => void };
export function Guide({ path, go }: Props) {
  const [query, setQuery] = React.useState("");
  const slug = path.split("/").filter(Boolean).at(-1);
  const topic = topics.find((t) => t.key === slug);
  const search = query.trim().toLowerCase();
  const results = topics.filter((t) =>
    [t.title, t.summary, ...t.sections.flat()].some((s) => s.toLowerCase().includes(search)),
  );
  const heading = topic?.title ?? "How to play";
  React.useEffect(() => {
    const old = document.title;
    document.title = heading + " · " + dynasty.name;
    return () => {
      document.title = old;
    };
  }, [heading]);
  const replay = () => {
    try {
      localStorage.removeItem("blipit-ice:studioIntroSeen");
      location.assign("/");
    } catch {
      go("/");
    }
  };
  const back = () => (history.length > 1 ? history.back() : go("/"));
  const allTopics = (
    <button type="button" onClick={() => go("/help")}>
      All topics
    </button>
  );
  if (topic?.key === "contact" || topic?.key === "credits") {
    return (
      <div className="guide guide-support">
        {topic.key === "contact" ? (
          <>
            <ContactPage onBack={back} forms={forms} email={email} emailUrl={emailUrl} />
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
          <CreditsPage onBack={() => go("/help")} credits={credits} copy={creditCopy} />
        )}
        {allTopics}
      </div>
    );
  }
  return (
    <PageContainer className="guide stack">
      <PageHeader className="row between">
        <BackBtn type="button" onClick={back}>
          ← Back
        </BackBtn>
        {topic && allTopics}
      </PageHeader>
      <h1>{heading}</h1>
      {topic ? (
        <article className="stack">
          <p className="muted">{topic.summary}</p>
          {topic.key === "hockey-basics" && <Rink />}
          {topic.sections.map(([title, body]) => (
            <section key={title}>
              <h2>{title}</h2>
              <p>{body}</p>
            </section>
          ))}
          {topic.key === "whats-new" &&
            __ICE_RELEASES__.map(({ version, notes }) => (
              <section key={version}>
                <h2>Version {version}</h2>
                <ul>
                  {notes.map((note, i) => (
                    <li key={i}>{note}</li>
                  ))}
                </ul>
              </section>
            ))}
          {topic.key === "whats-new" && <button onClick={replay}>Replay studio intro</button>}
          {topic.key === "rules" && (
            <a href="https://media.nhl.com/site/asset/public/ext/2025-26/2025-26Rules.pdf">
              Rules reference · NHL 2025–26 rulebook (PDF)
            </a>
          )}
          <div className="row">
            {topic.route && (
              <button className="primary" onClick={() => go(topic.route![1])}>
                {topic.route[0]} <ArrowRight size={16} />
              </button>
            )}
            <button onClick={() => go("/help")}>More topics</button>
          </div>
        </article>
      ) : (
        <>
          <div className="guide-search">
            <Search size={19} />
            <input
              type="search"
              aria-label="Search help"
              placeholder="Search the guide"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          {!results.length && (
            <p role="status">No topics match that search. Try “goalie”, “offside” or “save”.</p>
          )}
          <div className="grid guide-directory">
            {results.map((t) => (
              <button className="card" key={t.key} onClick={() => go(topicRoute(t.key))}>
                <span>
                  <b>{t.title}</b>
                  <span>{t.summary}</span>
                </span>
                <ChevronRight size={17} />
              </button>
            ))}
          </div>
        </>
      )}
    </PageContainer>
  );
}
