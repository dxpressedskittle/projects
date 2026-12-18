const canvas = document.querySelector("canvas");
const ctx = canvas.getContext("2d");
const el = id => document.getElementById(id);
const arrows = new BoardArrows();
const arrowButton = el("draw-arrows");
const inks = el("inks");
const statusLine = document.querySelector("#match-status");
const start = document.querySelector("#start-match");
const join = document.querySelector("#join-match");
const dialog = document.querySelector("#promotion");
let session = JSON.parse(sessionStorage.getItem("chess") || "null");
let game, selected, pressed, busy = false, pending = false;
let size, targets = [];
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

const indexOfSquare = s => (8 - Number(s[1])) * 8 + s.charCodeAt(0) - 97;
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const slides = [];
let preview, frame;
function repaint() {
  if (!frame) frame = requestAnimationFrame(() => {
    frame = null;
    draw();
  });
}

function position(id) {
  const i = orient(id);
  return {x:i%8, y:Math.floor(i/8)};
}

// Apply a move to a copy for animation or the private premove preview.
function slide(board, move, drop, animate = true) {
  const from = indexOfSquare(move), to = indexOfSquare(move.slice(2));
  const piece = board[from];
  if (!piece) return board;
  const after = board.slice();
  const moving = [{from, to, start:drop || position(from)}];
  after[from] = null;
  after[to] = move[4] ? piece[0]+move[4] : piece;
  if (piece[1] === "p" && !board[to] && from%8 !== to%8 &&
      board[from - from%8 + to%8] === (piece[0] === "w" ? "bp" : "wp"))
    after[from - from%8 + to%8] = null; // en passant
  if (piece[1] === "k" && Math.abs(from-to) === 2) {
    const rook = to > from ? from+3 : from-4;
    const end = (from+to)/2;
    moving.push({from:rook, to:end, start:position(rook)});
    after[end] = board[rook];
    after[rook] = null;
  }
  if (animate && !reducedMotion.matches) {
    const begin = Math.max(performance.now(), slides.at(-1)?.end || 0);
    slides.push({board, moving, begin, end:begin+(drop ? 75 : 155)});
  }
  return after;
}

function updateMotion(next) {
  const same = game?.ready && next.ready && next.round === game.round && next.watching === game.watching;
  if (!same) slides.length = 0;
  else if (next.ply > game.ply) {
    const count = next.ply - game.ply;
    const moves = count === 1 ? [next.lastMove] :
      count === 2 && next.replyTo ? [next.replyTo, next.lastMove] : [];
    let board = game.board;
    if (preview && preview.move.slice(0,4) === moves[0]?.slice(0,4)) {
      board = preview.board;
      moves.shift();
    } else slides.length = 0;
    for (const move of moves) board = slide(board, move);
    if (!next.watching) new Audio("UI sounds/move-self.wav").play().catch(()=>{});
  }
  preview = null;
}

const squareCenter = pos => position(indexOfSquare(pos));

// Show queued pieces on their intended squares, including promotions and
// castling. Only the server commits moves after an opponent actually plays.
function projectedBoard() {
  return (game?.premoves || []).reduce((board, move) => slide(board,move,null,false), game?.board);
}

function draw() {
  if (!size) return;
  const now = performance.now();
  while (slides.length && slides[0].end <= now) slides.shift();
  const animation = slides[0];
  const board = animation?.board || preview?.board || projectedBoard() || initial;
  const drag = pressed?.drag;
  const queued = game?.premoves;
  ctx.font = "bold "+Math.max(9,size*.15)+"px system-ui";
  for (let i=0; i<64; i++) {
    const row = Math.floor(i/8), col = i%8;
    const x = col*size, y = row*size;
    const id = orient(i), piece = board[id], pos = square(id);
    const dark = (row+col)%2;
    ctx.fillStyle = dark ? "#829bbc" : "#eaf0f8";
    if (game?.lastMove?.includes(pos)) ctx.fillStyle = dark ? "#aaa3df" : "#c8bffa";
    if (queued?.some(move => move.startsWith(pos) || move.slice(2,4) === pos))
      ctx.fillStyle = dark ? "#e79470" : "#ffc49b";
    if (selected === pos) ctx.fillStyle = "#b3dffa";
    if (game?.check && piece === game.turn+"k") ctx.fillStyle = "#f79aa7";
    ctx.fillRect(x,y,size+0.5,size+0.5);
    arrows.highlight(ctx,pos,x,y,size);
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
    if (piece && !(drag && selected === pos) && !animation?.moving.some(m=>m.from===id))
      pieceAt(piece,x,y);
    if (targets.includes(pos)) {
      ctx.beginPath();
      ctx.arc(x+size/2,y+size/2,size*(piece ? .44 : .14),0,Math.PI*2);
      ctx.fillStyle = ctx.strokeStyle = "#112d6199";
      ctx.lineWidth = size*.07;
      if (piece) ctx.stroke();
      else ctx.fill();
    }
  }
  if (animation) {
    const {begin,end,moving} = animation;
    const t = 1 - Math.pow((end-now)/(end-begin), 3);
    for (const {from,to,start} of moving) {
      const dest = position(to);
      pieceAt(board[from], (start.x+(dest.x-start.x)*t)*size, (start.y+(dest.y-start.y)*t)*size);
    }
    repaint();
  }
  arrows.draw(ctx, size, squareCenter);
  if (drag) pieceAt(board[indexOfSquare(selected)],drag.x*size,drag.y*size);
}

new ResizeObserver(() => {
  const width = canvas.getBoundingClientRect().width;
  if (!width) return;
  canvas.width = canvas.height = Math.round(width * (window.devicePixelRatio || 1));
  ctx.setTransform(canvas.width/width,0,0,canvas.height/width,0,0);
  size = width/8;
  draw();
}).observe(canvas);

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

const setup = el("setup"), settings = el("settings");
const roomCode = el("room-code");
const normalizeCode = code => code.trim().toUpperCase();
const invite = normalizeCode(new URLSearchParams(location.search).get("join") || "");
if (invite && new RegExp("^" + roomCode.pattern + "$").test(invite)) {
  roomCode.value = invite;
  el("nickname").focus();
  statusLine.textContent = "For tournaments, enter your name and press Join";
}
const timing = () => ({minutes:+el("minutes").value, increment:+el("increment").value});
setupBots(options => sync("bot",options), timing, statusLine);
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
  el("event").textContent=g.title || (g.bot ? "Bot match" : "Chess");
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
  el("arrow-tools").hidden = !g.ready;
  el("resign").hidden=!g.ready || !!g.result || !!g.watching;
  el("premove").hidden = el("resign").hidden || g.turn === g.color;
  showPremoves(g.premoves);
  arrowControls();
  clocks();
  document.querySelector("section").hidden=!g.title;
  if (g.title) renderStandings(g);
  const turn=g.turn===g.color?"Your turn":g.bot?"Bot thinking…":"Opponent’s turn";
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
  clearArrows();
  clearSelection();
  slides.length = 0;
  session = game = preview = null;
  controls(false);
  el("copy").textContent="Copy link";
  document.querySelector("main").classList.remove("bye","waiting","finished","watching");
  draw();
}

function updateBoard(next) {
  const sameBoard = next.watching === game?.watching && next.round === game?.round;
  if (sameBoard && next.ply === game.ply && next.result === game.result) {
    if (String(next.premoves) !== String(game.premoves)) clearSelection();
    return;
  }
  if (dialog.open) dialog.close("");
  clearArrows();
  updateMotion(next);
  // Keep a gesture in progress if our turn started while the pointer was down.
  if (selected && sameBoard && next.ply === game.ply + 1 && !next.watching &&
      !next.result && next.color === next.turn && next.moves.some(m => m.startsWith(selected))) {
    targets = legalTargets(next, selected);
    if (pressed?.drag) slides.length = 0;
  } else clearSelection();
}

async function sync(action="state", extra={}) {
  if (busy) {
    if (action === "state") return;
    const seat = session;
    while (busy) await new Promise(resolve => setTimeout(resolve,30));
    if (!seat || session !== seat) return;
  }
  busy = start.disabled = el("play-bot").disabled = join.querySelector("button").disabled = true;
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
    updateBoard(next);
    game = next;
    panel();
    draw();
  } catch (error) {
    if (preview) {
      preview = null;
      slides.length = 0;
      draw();
    }
    if (action === "move" || action === "premove") {
      if (game) showPremoves(game.premoves);
      if (session) setTimeout(() => sync(), 0);
    }
    statusLine.textContent = error instanceof TypeError || error.name === "TimeoutError"
      ? (session ? "Disconnected. Retrying…" : "Start the server with python dev.py chess") : error.message;
  } finally {
    busy = start.disabled = el("play-bot").disabled = join.querySelector("button").disabled = false;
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
    if (!game?.done || game?.bot) {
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
  if (!session) sync("join",{name:el("nickname").value,code:normalizeCode(roomCode.value)});
};
if (location.pathname.includes("/Games/Chess/")) {
  statusLine.textContent = "Run python dev.py chess and open the address it prints.";
  start.disabled = true;
  join.hidden = true;
  el("host").disabled=el("play-bot").disabled=true;
}
if (session) sync();
function poll() {
  if (session && !game?.done && (!pending || dialog.open)) sync();
  setTimeout(poll, game?.bot && !game.done && game.color !== game.turn ? 400 : 1000);
}
setTimeout(poll, 1000);

function showPremoves(moves = []) {
  const queue = el("premove");
  if (!moves.length) {
    queue.textContent = "Move while you wait to queue up to 10 premoves.";
    return;
  }
  const list = document.createElement("strong");
  list.textContent = moves.map((m,i) => (i+1)+". "+m.slice(0,2)+"→"+m.slice(2)).join(" · ");
  queue.replaceChildren(list, "Click an empty square or press Esc to clear the queue.");
}

// A capture can become possible on the opponent's next move, even on
// an empty square. Only the server decides whether the reply is legal.
function canQueue(board, from, to) {
  const piece = board[from], color = piece[0];
  const dx = to%8 - from%8, dy = Math.floor(to/8) - Math.floor(from/8);
  const x = Math.abs(dx), y = Math.abs(dy);
  if (from === to || board[to]?.[0] === color) return false;
  switch (piece[1]) {
    case "p": {
      const step = color === "w" ? -1 : 1;
      return (dy === step && x <= 1) ||
        (dy === step*2 && !x && Math.floor(from/8) === (color === "w" ? 6 : 1));
    }
    case "n": return x*y === 2;
    case "k": return Math.max(x,y) === 1 ||
      (from === (color === "w" ? 60 : 4) && !y && x === 2 && board[dx>0 ? from+3 : from-4] === color+"r");
    case "r": if (x && y) return false; break;
    case "b": if (x !== y) return false; break;
    case "q": if (x && y && x !== y) return false; break;
  }
  const step = Math.sign(dx) + 8*Math.sign(dy);
  for (let i=from+step; i!==to; i+=step) if (board[i]) return false;
  return true;
}

function clearSelection() {
  selected = pressed = null;
  targets = [];
  canvas.classList.remove("dragging");
}

function legalTargets(state, from) {
  return state.moves.filter(m=>m.startsWith(from)).map(m=>m.slice(2,4));
}

function pointer(e) {
  const rect = canvas.getBoundingClientRect();
  const x = (e.clientX-rect.left)/size, y = (e.clientY-rect.top)/size;
  const pos = x>=0 && x<8 && y>=0 && y<8 ? square(orient(Math.floor(y)*8+Math.floor(x))) : null;
  return {x:x-.5, y:y-.5, pos};
}

for (const [color, ink] of Object.entries(arrows.colors)) {
  const button = document.createElement("button");
  button.type = "button";
  button.setAttribute("aria-label",color);
  button.style.backgroundColor = ink;
  button.onclick = () => { arrows.color = color; arrowControls(); };
  inks.append(button);
}

function arrowControls() {
  arrowButton.setAttribute("aria-pressed", String(arrows.enabled));
  arrowButton.querySelector("span").textContent = arrows.enabled ? "Done drawing" : "Draw on board";
  canvas.classList.toggle("drawing", arrows.enabled);
  inks.hidden = !arrows.enabled;
  for (const button of inks.children)
    button.setAttribute("aria-pressed",String(button.getAttribute("aria-label") === arrows.color));
  el("drawing-tip").textContent = arrows.enabled
    ? "Tap to highlight or drag to draw. Repeat to remove. Finish drawing and tap the board to clear."
    : "Right-click to highlight or right-drag for arrows. Shift for green, Ctrl for red, Alt for blue. Left-click to clear.";
  repaint();
}

function clearArrows() {
  arrows.clear();
  arrows.enabled = false;
  arrowControls();
}

arrowButton.onclick = () => {
  clearSelection();
  arrows.stroke = null;
  arrows.enabled = !arrows.enabled;
  arrowControls();
};

// The board uses pointer events. Keep a touch drag from suppressing the
// next tap on the drawing controls as part of a native scroll gesture.
canvas.addEventListener("touchstart", e => {
  if (arrows.enabled && e.cancelable) e.preventDefault();
}, { passive:false });

canvas.onpointerdown = e => {
  if (!game?.ready || !e.isPrimary || pressed || arrows.stroke || ![0,2].includes(e.button)) return;
  const point = pointer(e);
  const {pos} = point;
  if (!pos) return;
  if (e.button === 2 || arrows.enabled) {
    clearSelection();
    arrows.begin(e,point);
    canvas.setPointerCapture(e.pointerId);
    repaint();
    return;
  }
  if (arrows.lines.size || arrows.marks.size) clearArrows();
  if (game.watching || game.result || pending) return;
  slides.length = 0;
  const from = indexOfSquare(pos);
  const board = projectedBoard();
  const own = board[from]?.[0] === game.color;
  if (game.premoves?.length && !own && !targets.includes(pos)) {
    cancelSelection();
    return;
  }
  const toggle = selected === pos;
  if (own) {
    selected = pos;
    targets = game.turn === game.color
      ? legalTargets(game,pos)
      : board.flatMap((_,i)=>canQueue(board,from,i) ? [square(i)] : []);
  }
  if (!selected) return;
  pressed = {id:e.pointerId, own, toggle, x:e.clientX, y:e.clientY};
  canvas.setPointerCapture(e.pointerId);
  draw();
};

canvas.onpointermove = e => {
  if (arrows.stroke?.id === e.pointerId) {
    arrows.track(pointer(e));
    repaint();
    return;
  }
  if (!pressed?.own || pressed.id !== e.pointerId) return;
  if (!pressed.drag && Math.hypot(e.clientX-pressed.x,e.clientY-pressed.y) < 4) return;
  slides.length = 0;
  pressed.drag = pointer(e);
  canvas.classList.add("dragging");
  repaint();
};

canvas.onpointercancel = canvas.onlostpointercapture = e => {
  if (arrows.stroke?.id === e.pointerId) {
    arrows.stroke = null;
    repaint();
    return;
  }
  if (pressed?.id !== e.pointerId) return;
  clearSelection();
  draw();
};

canvas.onpointerup = async e => {
  if (arrows.stroke?.id === e.pointerId) {
    const point = pointer(e);
    arrows.finish(point);
    arrowControls();
    return;
  }
  if (pressed?.id !== e.pointerId || e.button !== 0) return;
  const drop = pointer(e);
  const {drag, toggle} = pressed;
  pressed = null;
  canvas.classList.remove("dragging");
  if (drop.pos === selected && !drag && !toggle) return;
  const valid = targets.includes(drop.pos);
  const move = selected + drop.pos;
  const piece = projectedBoard()[indexOfSquare(selected)];
  clearSelection();
  draw();
  if (!valid) {
    if (toggle && !drag) cancelSelection();
    return;
  }

  const {ply,round,turn,color} = game;
  const queue = turn !== color;
  pending = true;
  try {
    let choice = move;
    if (piece[1] === "p" && (move[3] === "1" || move[3] === "8")) {
      dialog.returnValue = "";
      dialog.showModal();
      await new Promise(resolve => dialog.onclose = resolve);
      if (!dialog.returnValue) return;
      choice += dialog.returnValue;
    }
    while (busy) await new Promise(resolve => setTimeout(resolve,20));
    if (!session || game.ply !== ply || game.round !== round || game.result || game.watching) return;
    if (queue) {
      if (game.premoves?.length >= 10) {
        statusLine.textContent = "Premove queue full";
        return;
      }
      showPremoves([...(game.premoves || []),choice]);
      await sync("premove",{move:choice,ply,round,append:true});
    } else {
      preview = {move:choice, board:slide(game.board,choice,drag && drop)};
      draw();
      await sync("move",{move:choice,ply,round});
    }
  } finally { pending = false; }
};

function cancelSelection() {
  clearSelection();
  draw();
  if (game?.premoves?.length && game.ready && !game.result && !game.watching && game.turn !== game.color)
    sync("premove",{move:null,ply:game.ply,round:game.round});
}
canvas.oncontextmenu = e => e.preventDefault();
document.addEventListener("keydown", e => {
  if (e.key !== "Escape" || dialog.open || setup.open) return;
  clearArrows();
  cancelSelection();
});
