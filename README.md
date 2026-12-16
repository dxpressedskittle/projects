# My projects

Mostly games and random stuff I wanted to try out. I keep the chess server and my Python stuff in their own repos.

## How I run everything

I open a terminal in `projects` and run whichever one I'm working on.

```powershell
python dev.py web           # just the site
python dev.py chess         # site + chess server
python dev.py scan          # document scanner
python dev.py check         # check all 3 repos
```

For the site or chess I open the link it prints. Ctrl+C stops it. If I'm testing chess by myself I open the same link in two tabs, start a match in one and put the room code in the other. I keep the whole link since the last part tells it what port the server is on.

For the scanner I use Q to quit. Mine defaults to camera 1. If you only have one webcam try `python dev.py scan --camera 0`. I added `--debug` so I can see what it's picking up at each step.

## First time setup

I keep the folders next to each other like this. The folder above them can be called whatever you want.

```text
dev/
  projects/
    dev.py
  Chess-server/
  Python/
    Scanner/
```

- For the site I just need Python. I use 3.12. No npm install needed.
- For chess I also need Bun (tested with 1.4.2) and the Chess-server repo. The script installs the server dependencies.
- For the scanner I need the Python repo. The first run takes a bit since it sets up a virtual environment and installs OpenCV and the other packages. On Windows I can also run `start.bat` from the Python repo.
- For the full check I need all three repos and Node. It checks the chess JavaScript syntax, runs the server type check and tries reading a QR code without opening my camera.

If Windows only recognizes `py` I use `py -3.12 dev.py web` etc. In VS Code or PyCharm I pick `Python\Scanner\venv\Scripts\python.exe` for scanner work after the first run.

## If something breaks

I run `python dev.py doctor` first to see which programs it's actually using and what files I've changed. If a port is taken I can run `python dev.py chess --port 3200 --api 3201`. I only use this server locally since the rooms page shows player keys.

## Trying something new

`python dev.py new web my-demo` makes a starter folder in `experiments` next to the repos. I can swap `web` for `python` or `bun`. It prints the folder and the command to run inside it. It won't replace an existing folder.
