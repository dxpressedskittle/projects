const canvas = document.querySelector("canvas");
const ctx = canvas.getContext("2d");
const statusLine = document.querySelector("#match-status");
const start = document.querySelector("#start-match");
const join = document.querySelector("#join-match");
const dialog = document.querySelector("#promotion");
let session = JSON.parse(sessionStorage.getItem("chess") || "null");
let game, selected, pressed, busy = false, pending = false;
let size;
const square = i => "abcdefgh"[i % 8] + (8 - Math.floor(i / 8));
const orient = i => !game?.watching && game?.color === "b" ? 63 - i : i;
const initial = "rnbqkbnrpppppppp                                pppppppprnbqkbnr"
  .split("").map((p,i) => p === " " ? null : (i < 16 ? "b" : "w") + p);

// Piece outlines share a 48-unit grid. Each second path is an inset detail.
const shapes = {
  p: [
    "M18 19 A8 8 0 1 1 30 19 Q32 21 32 24 L29 25 Q29 31 36 35 L37 40 H11 L12 35 Q19 31 19 25 L16 24 Q16 21 18 19Z",
    "M19 25 H29 M13 35 H35",
  ],
  r: [
    "M10 8 H16 V13 H21 V8 H27 V13 H32 V8 H38 V17 L33 21 L32 32 L37 36 V41 H11 V36 L16 32 L15 21 L10 17Z",
    "M11 17 H37 M15 21 H33 M16 32 H32 M12 36 H36",
  ],
  n: [
    "M10 41 L11 36 Q12 30 22 24 L23 21 L16 24 Q12 29 8 24 L7 21 L14 11 L19 9 L18 4 L25 8 L29 6 L29 10 Q40 14 38 36 L39 41Z",
    "M12 36 H37 M33 31 Q33 19 27 15 M15 16 L17 15 M10 22 L11 21",
  ],
  b: [
    "M21 10 A3.5 3.5 0 1 1 27 10 C39 22 35 25 30 29 L32 32 Q35 36 39 36 L39 41 H9 V36 Q14 36 16 32 L18 29 C13 25 9 22 21 10Z",
    "M19 29 H29 M17 32 H31 M14 36 H34 M29 14 L23 21",
  ],
  q: [
    "M8 14 L17 23 L16 11 L22 21 L24 7 L26 21 L32 11 L31 23 L40 14 L34 30 L34 33 L38 37 L38 41 H10 V37 L14 33 V30Z",
    "M14 30 Q24 27 34 30 M14 33 H34 M12 37 H36",
  ],
  k: [
    "M22 4 H26 V8 H30 V12 H26 V17 C35 10 46 21 34 31 V34 L38 37 V41 H10 V37 L14 34 V31 C2 21 13 10 22 17 V12 H18 V8 H22Z",
    "M24 17 V27 M14 31 Q24 28 34 31 M14 34 H34 M12 37 H36",
  ],
};
const paths = Object.fromEntries(Object.entries(shapes).map(([kind,parts]) =>
  [kind,parts.map(d => new Path2D(d))]));

function pieceAt(piece,x,y) {
  const [outline,detail] = paths[piece[1]];
  const white = piece[0] === "w";
  ctx.save();
  ctx.translate(x,y);
  ctx.scale(size/48,size/48);
  ctx.lineJoin = ctx.lineCap = "round";
  ctx.fillStyle = white ? "#fff" : "#222c40";
  ctx.strokeStyle = "#111b2d";
  ctx.lineWidth = 1.65;
  ctx.fill(outline);
  ctx.stroke(outline);
  if (piece[1] === "q") {
    for (const [cx,cy] of [[8,14],[16,11],[24,7],[32,11],[40,14]]) {
      ctx.beginPath();
      ctx.arc(cx,cy,2.45,0,Math.PI*2);
      ctx.fill();
      ctx.stroke();
    }
  }
  if (!white) ctx.strokeStyle = "#c4d2eb";
  ctx.lineWidth = white ? 1.6 : 1.25;
  ctx.stroke(detail);
  ctx.restore();
}

function draw() {
  const ratio = window.devicePixelRatio || 1;
  const width = canvas.getBoundingClientRect().width;
  if (!width) return;
  canvas.width = canvas.height = Math.round(width*ratio);
  ctx.scale(canvas.width/width,canvas.height/width);
  size = width/8;
  ctx.font = "bold "+Math.max(9,size*.15)+"px system-ui";
  const targets = selected ? game.moves.filter(m=>m.startsWith(selected)).map(m=>m.slice(2,4)) : [];
  for (let i=0; i<64; i++) {
    const row = Math.floor(i/8), col = i%8;
    const x = col*size, y = row*size;
    const id = orient(i), piece = (game?.board || initial)[id], pos = square(id);
    const dark = (row+col)%2;
    ctx.fillStyle = dark ? "#829bbc" : "#eaf0f8";
    if (game?.lastMove?.includes(pos)) ctx.fillStyle = dark ? "#aaa3df" : "#c8bffa";
    if (selected === pos) ctx.fillStyle = "#b3dffa";
    if (game?.check && piece === game.turn+"k") ctx.fillStyle = "#f79aa7";
    ctx.fillRect(x,y,size+0.5,size+0.5);
    ctx.fillStyle = dark ? "#eaf0f8" : "#526c91";
    if (col===0) {
      ctx.textAlign="left";
      ctx.textBaseline="top";
      ctx.fillText(pos[1],x+size*.045,y+size*.03);
    }
    if (row===7) {
      ctx.textAlign="right";
      ctx.textBaseline="bottom";
      ctx.fillText(pos[0],x+size*.955,y+size*.97);
    }
    if (piece) pieceAt(piece,x,y);
    if (targets.includes(pos)) {
      ctx.beginPath();
      ctx.arc(x+size/2,y+size/2,size*(piece ? .44 : .14),0,Math.PI*2);
      ctx.fillStyle = ctx.strokeStyle = "#112d6199";
      ctx.lineWidth = size*.07;
      if (piece) ctx.stroke();
      else ctx.fill();
    }
  }
}
new ResizeObserver(draw).observe(canvas);
async function request(action, extra = {}) {
  const res = await fetch("/game", {
    method:"POST", signal:AbortSignal.timeout(6000),
    headers:{"Content-Type":"application/json", Authorization:"Bearer "+(session?.token || "")},
    body:JSON.stringify({action,code:session?.code,...extra})
  });
  if (res.status === 404 && !session && action==="create") throw Error("Start the server with python dev.py chess");
  const data = await res.json();
  if (!res.ok) {
    if (session && [403,404].includes(res.status)) reset();
    throw Error(data.error);
  }
  return data;
}

const el = id => document.getElementById(id);
const setup = el("setup"), settings = el("settings");
const invite = new URLSearchParams(location.search).get("join");
if (invite && /^[a-f0-9]{10}$/.test(invite)) {
  el("room-code").value = invite;
  el("nickname").focus();
  statusLine.textContent = "For tournaments, enter your name and press Join";
}
const timing = () => ({minutes:+el("minutes").value, increment:+el("increment").value});
el("host").onclick = () => {
  settings.elements.minutes.value = timing().minutes;
  settings.elements.increment.value = timing().increment;
  settings.elements.player.value = el("nickname").value;
  setup.showModal();
};
el("cancel").onclick = () => setup.close();
settings.onsubmit = e => {
  e.preventDefault();
  const f = settings.elements;
  setup.close();
  sync("create",{tournament:true,title:f.title.value,name:f.player.value,
    rounds:+f.rounds.value,capacity:+f.capacity.value,minutes:+f.minutes.value,increment:+f.increment.value});
};
el("watch").onchange = () => sync("watch",{watch:+el("watch").value,round:game.round});

function boardPicker(g) {
  el("watch-panel").hidden = !g.boards.length;
  document.querySelector("main").classList.toggle("watching",!!g.watching);
  const picker = el("watch");
  if (!g.boards.length) return;
  const options = [new Option(g.color ? "My board" : "My bye", "0")];
  for (const b of g.boards) {
    const label = b.id+". "+b.white+" vs "+b.black+" · "+(b.result || "Live");
    options.push(new Option(label,String(b.id)));
  }
  // Keep an open picker intact while the board updates.
  if (picker.options.length !== options.length ||
      options.some((o,i) => picker.options[i].text !== o.text)) picker.replaceChildren(...options);
  picker.value = String(g.watching || 0);
}
el("begin").onclick = () => sync("start");
el("resign").onclick = () => {
  if (confirm("Resign this game?")) sync("resign",{round:game.round,ply:game.ply});
};
el("copy").onclick = async () => {
  const input=el("link");
  input.select();
  try {
    await navigator.clipboard.writeText(input.value);
    el("copy").textContent="Copied";
  } catch {
    el("copy").textContent=document.execCommand("copy") ? "Copied" : "Ctrl+C";
  }
};
function controls(active) {
  document.querySelector("aside").hidden=!active;
  el("lobby").hidden=active;
  el("leave").hidden=!active;
  for (const id of ["white","black"]) el(id).hidden=!game?.ready;
  el("board").classList.toggle("flipped",game?.color==="b" && !game.watching);
}
let received=0;
function clocks() {
  if (!game?.clock) return;
  for (const [id,color] of [["white","w"],["black","b"]]) {
    const active=!game.result && game.turn===color;
    const seconds=Math.max(0,Math.ceil((game.clock[color]-(active?performance.now()-received:0))/1000));
    const label = Math.floor(seconds/60)+":"+String(seconds%60).padStart(2,"0");
    const cell = el(id);
    cell.classList.toggle("active",active);
    cell.classList.toggle("low",active && seconds<=10);
    const name = game[id] + (game.title && game[id]===game.me ? " (you)" : "");
    if (cell.firstChild?.textContent !== name) {
      const player = document.createElement("span");
      player.textContent = name;
      cell.replaceChildren(player,document.createElement("strong"));
    }
    if (cell.lastChild.textContent !== label) cell.lastChild.textContent = label;
  }
}
setInterval(clocks,250);
function renderStandings(g) {
  const rows = g.standings;
  const me = rows.find(p => p.name === g.me);
  el("my-rank").textContent = g.round ? "You · #" + me.rank + " · " + me.points + " pts" : "";
  const winners = rows.filter(p => p.rank === 1 && !p.withdrawn);
  el("outcome").hidden = !g.done;
  if (g.done) {
    const title = winners.length === 1 ? "Winner" : "Joint winners";
    el("outcome").textContent = title + " · " + winners.map(p => p.name).join(", ");
  }

  el("scores").replaceChildren(...rows.map(p => {
    const row = document.createElement("tr");
    if (p.name === g.me) row.className = "me";
    if (p.withdrawn) row.className = "out";
    row.insertCell().textContent = p.withdrawn || !g.round ? "–" : p.rank;
    const name = row.insertCell();
    name.textContent = p.name;
    if (p.withdrawn || p.byes) {
      const note = document.createElement("small");
      note.textContent = p.withdrawn ? "Withdrew" : p.byes + (p.byes === 1 ? " bye" : " byes");
      name.append(note);
    }
    row.insertCell().textContent = [p.wins,p.draws,p.losses].join("–");
    row.insertCell().textContent = p.strength;
    row.insertCell().textContent = p.points;
    return row;
  }));
}

function phase(g) {
  const timing = g.minutes + " min + " + g.increment + " sec";
  if (!g.title) return timing;
  const count = g.standings.length;
  if (!g.round) {
    const format = count === 2 ? "First win takes it" : "Up to " + g.rounds + " rounds";
    return count + "/" + g.capacity + " joined · " + format + " · " + timing;
  }
  if (g.done) return "Final standings · " + g.round + (g.round === 1 ? " round" : " rounds");
  const progress = g.countdown ? "Next round in " + g.countdown + "s" :
    g.activeBoards + (g.activeBoards === 1 ? " game left" : " games left");
  return "Round " + g.round + "/" + g.rounds + " · " + progress + " · " + timing;
}

function panel() {
  controls(true);
  received=performance.now();
  const g=game, waiting=!g.round;
  el("event").textContent=g.title || "Chess";
  const main = document.querySelector("main");
  main.classList.toggle("finished",g.done);
  main.classList.toggle("waiting",waiting);
  el("phase").textContent=phase(g);
  main.classList.toggle("bye",!waiting && !g.ready);
  el("leave").textContent=g.done ? "New game" : g.title && g.round ? "Withdraw" : "Leave";
  el("begin").hidden=!(g.host && g.title && waiting);
  el("begin").disabled=g.standings.length<2;
  el("invite").hidden=!waiting;
  el("qr").hidden=!waiting || !session.qr;
  if (waiting && session.qr && el("qr").src!==session.qr) el("qr").src=session.qr;
  const link=location.origin+"/?join="+session.code;
  if (el("link").value!==link) el("link").value=link;

  boardPicker(g);
  el("resign").hidden=!g.ready || !!g.result || !!g.watching;
  clocks();
  document.querySelector("section").hidden=!g.title;
  if (g.title) renderStandings(g);
  const turn=g.turn===g.color?"Your turn":"Opponent’s turn";
  const side = g.color==="w"?"White":"Black";
  const outcome = g.ownResult?.replace(/^(White|Black) wins/, (_,winner) =>
    winner===side ? "You won" : "You lost");
  if (g.watching) {
    const mine = g.color ? outcome : "Bye · +1 point";
    statusLine.textContent = mine+" · Watching board "+g.watching+" · "+
      (g.result || (g.turn==="w"?"White":"Black")+" to move"+(g.check?" · Check":""));
    return;
  }
  statusLine.textContent=waiting ? "Room "+session.code+(g.host?"":" · Waiting for host") :
    !g.ready ? "Bye · +1 point" : outcome || side+" · "+turn+(g.check?" · Check":"");
}

function reset() {
  sessionStorage.removeItem("chess");
  session = game = selected = pressed = null;
  controls(false);
  el("copy").textContent="Copy link";
  document.querySelector("main").classList.remove("bye","waiting","finished","watching");
  draw();
}

async function sync(action="state", extra={}) {
  if (busy) {
    if (action === "state") return;
    const seat = session;
    while (busy) await new Promise(resolve => setTimeout(resolve,30));
    if (!seat || session !== seat) return;
  }
  busy = start.disabled = join.querySelector("button").disabled = true;
  el("leave").disabled = true;
  try {
    if (!session) {
      session = await request(action,extra);
      sessionStorage.setItem("chess",JSON.stringify(session));
      action = "state";
    }
    const next = action === "watch" ? await request("state", extra) :
      action === "state" ? await request("state",{revision:game?.revision,watch:game?.watching,round:game?.round}) :
      await request(action,extra);
    if (next.unchanged) {
      game.clock = next.clock;
      game.countdown = next.countdown;
      received = performance.now();
      el("phase").textContent = phase(game);
      clocks();
      if (statusLine.textContent.startsWith("Disconnected")) panel();
      return;
    }
    if (next.watching !== game?.watching || next.round !== game?.round || next.ply !== game?.ply || next.result) {
      if (dialog.open) dialog.close("");
      selected = null;
      if (game && !game.watching && !next.watching && next.ply > game.ply)
        new Audio("UI sounds/move-self.wav").play().catch(()=>{});
    }
    game = next;
    panel();
    draw();
  } catch (error) {
    statusLine.textContent = error instanceof TypeError || error.name === "TimeoutError"
      ? (session ? "Disconnected. Retrying…" : "Start the server with python dev.py chess") : error.message;
  } finally {
    busy = start.disabled = join.querySelector("button").disabled = false;
    el("leave").disabled = false;
  }
}
start.onclick = () => sync("create",timing());
el("leave").onclick = async () => {
  if (busy || !session) return;
  const message = game?.host && !game.round ? "Close this lobby for everyone?" :
    game?.title && game.round ? "Withdraw from the tournament? Any unfinished game will count as a loss." :
    "Leave this game? You’ll lose your seat.";
  if (game?.done || confirm(message)) {
    if (!game?.done) {
      busy=true;
      try { await request("leave"); }
      catch (error) { statusLine.textContent=error.message; return; }
      finally { busy=false; }
    }
    reset();
    statusLine.textContent = "";
  }
};
join.onsubmit = e => {
  e.preventDefault();
  if (!session) sync("join",{name:el("nickname").value,code:join.elements.room.value.toLowerCase()});
};
if (location.pathname.includes("/Games/Chess/")) {
  statusLine.textContent = "Run python dev.py chess and open the address it prints.";
  start.disabled = true;
  join.hidden = true;
  el("host").disabled=true;
}
if (session) sync();
setInterval(() => {
  if (session && !game?.done && (!pending || dialog.open)) sync();
}, 1000);

function target(e) {
  const rect = canvas.getBoundingClientRect();
  const x = Math.floor((e.clientX-rect.left)/size);
  const y = Math.floor((e.clientY-rect.top)/size);
  if (x>=0 && x<8 && y>=0 && y<8) return square(orient(y*8+x));
}
canvas.onpointerdown = e => {
  if (!game?.ready || game.watching || game.result || game.turn !== game.color || pending || !e.isPrimary) return;
  pressed = target(e);
  if (pressed && game.moves.some(m => m.startsWith(pressed))) selected = pressed;
  canvas.setPointerCapture(e.pointerId);
  draw();
};
canvas.onpointerup = async e => {
  if (!pressed || !selected || !game?.ready || game.watching || !e.isPrimary) return;
  pressed = null;
  const move = selected + target(e);
  const options = game.moves.filter(m => m.startsWith(move));
  if (!options.length) return;
  pending = true;
  try {
    let choice = options[0];
    if (options.length > 1) {
      dialog.returnValue = "";
      dialog.showModal();
      await new Promise(resolve => dialog.onclose = resolve);
      if (!dialog.returnValue) return;
      choice = move + dialog.returnValue;
    }
    const {ply,round} = game;
    while (busy) await new Promise(resolve => setTimeout(resolve,30));
    if (session && game.ply === ply && game.round===round) await sync("move",{move:choice,ply,round});
  } finally { pending = false; }
};
