# My projects

Mostly games and little things I wanted to try out.

For the site, run `python dev.py web` from this folder and open the link it prints.

## Chess

Install [Bun](https://bun.sh/docs/installation). If you already have this repo and Python, run these from `projects`. Skip the first line if you already have `Chess-server` next to it.

```powershell
git clone https://github.com/dxpressedskittle/Chess-server.git ../Chess-server
python dev.py chess
```

Choose **Play a bot** for a solo game. Pick your color, time and an estimated rating from 400 to 3000, or choose Max. The server runs Stockfish locally. The bot picker lives in `Games/Chess/bots.js` and the roster in `Chess-server/src/bots.ts`.

Right-click to highlight a square or right-drag to draw an arrow. Knight moves bend automatically. Hold Shift for green, Ctrl for red or Alt for blue. On touchscreens, use **Draw on board**. Repeat a mark to remove it. Outside drawing mode, left-click to clear all marks.

Move while waiting to queue up to ten premoves. The board previews your line. Left-click an empty square or press Esc to clear the queue. Each move must still be legal when its turn comes.

Open the link in two tabs to try multiplayer. For other devices, follow the [LAN setup](https://github.com/dxpressedskittle/Chess-server#lan).

## Scanner

Clone [Python](https://github.com/dxpressedskittle/Python) next to this repo and run `python dev.py scan` from `projects`.
