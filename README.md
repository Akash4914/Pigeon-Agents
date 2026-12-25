# Pigeon Agents — test build (CrazyGames HTML5)

## How to test (important)
Do **not** just double-click `index.html` — browsers block the 3D model file
when opened as a local file. Use one of these:

**Option A — local server (recommended)**
1. Unzip `pigeon-agents-crazygames.zip`.
2. Open a terminal in the unzipped folder and run:
   - Windows: `py -m http.server 8000`
   - Mac/Linux: `python3 -m http.server 8000`
3. Open **Google Chrome** and go to `http://localhost:8000`

**Option B — VS Code**: install the "Live Server" extension, right-click
`index.html` → "Open with Live Server".

Use Chrome with **Hardware acceleration ON**
(Chrome → Settings → System → "Use graphics acceleration when available"),
otherwise the game will show a message asking you to enable it.
If the game feels slow on a weak laptop, add `?quality=low` to the URL.

## Controls
- **W A S D** — walk (slow = blend in)
- **Mouse** — click the game once for mouse-look aiming, or drag to look
- **Click / F** — shoot revolver (6 bullets only)
- **E / Space** — peck the ground (look like a bot, suspicion goes down)
- **Shift** — sprint (fast, but suspicious!)
- **Phone** — joystick + SHOOT / PECK buttons, drag to look

## How to play
You are a secret agent pigeon hidden in a flock of 36 pigeons on a rooftop.
5 enemy agents are hiding in the flock. Act like a dumb bird (walk slowly,
peck), watch for pigeons that move wrong (sudden sprints, staring, aiming),
and shoot them before the 2:30 timer ends. Shooting an innocent pigeon
exposes you with a red marker and the agents will shoot you.

## CrazyGames submission notes
- Submit as **HTML5**. Upload the **contents** of the zip (index.html at root).
- All paths are relative; total size is well under the 50 MB initial limit.
- CrazyGames SDK v3 is integrated (guarded): gameplay start/stop events fire
  on CrazyGames; locally the game runs without it.
- English UI, no external logins/ads/links, no custom fullscreen button.
- Multiplayer room-code mode is **not in this test build** (button is disabled
  and labelled "coming after test"). It needs an always-on game server, which
  CrazyGames does not provide — decide the server after testing solo.
- Still needed before submitting: cover images (1920×1080, 800×1200, 800×800)
  and a 15–20s preview video. Screenshots in `screenshots/` can seed the covers.

## Credits
See `game/CREDITS.txt` (pigeon model is CC0).
