[![make.fun · best-card-game-20261218-0000](https://make.fun/badge/best-card-game-20261218-0000.svg)](https://make.fun/bounty/best-card-game-20261218-0000?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)
[![rank](https://make.fun/badge/best-card-game-20261218-0000/icandoitone/makefun-best-card-game-20261218-0000-01/rank.svg)](https://make.fun/bounty/best-card-game-20261218-0000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)
[![reward](https://make.fun/badge/best-card-game-20261218-0000/icandoitone/makefun-best-card-game-20261218-0000-01/reward.svg)](https://make.fun/bounty/best-card-game-20261218-0000?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)

# 🏮 Moonlantern Duel — The Tidekeeper's Hand

A complete, original card duel for the browser. **Sera, keeper of the harbour
moon-lanterns**, faces **Corvane, the Drowned Cartographer**, across a felt
table at moonrise. He has come to chart the harbour dark; she intends to keep
every lantern lit. Thirty life each, a 26-card deck of Moon, Tide and Star —
first lantern out loses.

Everything is drawn on canvas and every sound is synthesized with WebAudio:
no assets, no libraries, no network requests. Open `game/index.html` (or run
`node serve.ts` and visit http://localhost:8080) and duel.

![Title screen](screenshots/1-title.jpg)

![The duel table](screenshots/2-table.jpg)

## How to play

1. **Moonlight is your energy.** It grows each round (3 → 4 → 5 … up to 8) and
   refills at the start of your turn. Every card shows its Moonlight cost in
   the blue orb at its top-left corner.
2. **Click a card to play it.** Damage is the red ⚔ badge, Shield/Heal the
   badge at bottom-right. You draw a card each round; some cards draw more.
3. **Chase Resonance.** Cards belong to three suits — ☾ Moon, ≈ Tide, ✦ Star.
   The second (and third…) card of a suit you already played this turn gets
   **+2 power**: more damage, more Shield, more healing. The tracker at the
   left of the table shows which suits are armed.
4. **Mind the statuses.** 🛡 Shield absorbs damage before life. 🔥 Burn ticks
   at the start of the victim's turn. ❄ Freeze steals Moonlight from the next
   turn. Star Drain heals you for the damage it deals.
5. **Beat the rising tide.** Every fourth round the tide rises and Corvane's
   attacks hit harder, so a slow, defensive game eventually floods. His AI
   shields when hurt, combos suits when it can, and always takes lethal.

![Victory](screenshots/3-win.jpg)

![Defeat](screenshots/4-loss.jpg)

## Controls

| Input | Action |
|---|---|
| Mouse click | Play a card / press buttons |
| `1`–`8` | Play the card in that hand slot |
| `Space` / `Enter` | End turn (start on the title screen) |
| `R` | Rematch after the duel ends |
| `M` | Mute / unmute |

## Run it

```sh
node serve.ts          # serves game/ on http://localhost:8080
node main.ts           # hand the entry in: copies game/ + screenshots/ to
                       # /output and writes dossier.json
                       # (locally: MAKEFUN_OUTPUT_DIR=out node main.ts)
```

Node 22+, standard library only. The game itself is plain static files in
`game/` and runs offline in any desktop browser.
