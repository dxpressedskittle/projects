const canvas = document.querySelector("canvas");
const ctx = canvas.getContext("2d");
const statusLine = document.querySelector("#match-status");
const start = document.querySelector("#start-match");
const join = document.querySelector("#join-match");
const dialog = document.querySelector("#promotion");
const symbols = { br:"♜", bn:"♞", bb:"♝", bq:"♛", bk:"♚", bp:"♟",
                  wr:"♖", wn:"♘", wb:"♗", wq:"♕", wk:"♔", wp:"♙" };
let session = JSON.parse(sessionStorage.getItem("chess") || "null");
let game, selected, pressed, busy = false, pending = false;
let size, left, topEdge;
const square = i => "abcdefgh"[i % 8] + (8 - Math.floor(i / 8));
const orient = i => game?.color === "b" ? 63 - i : i;
const initial = "rnbqkbnrpppppppp                                pppppppprnbqkbnr"
  .split("").map((p,i) => p === " " ? null : (i < 16 ? "b" : "w") + p);

function draw() {
  const w = canvas.width = canvas.clientWidth;
  const h = canvas.height = canvas.clientHeight;
  size = Math.min(w,h) * .11;
  left = (w - size*8)/2;
  topEdge = (h - size*8)/2;
  ctx.font = size*.87 + "px Arial";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  for (let i=0; i<64; i++) {
    const row = Math.floor(i/8), col = i%8;
    const x = left + col*size, y = topEdge + row*size;
    const id = orient(i), piece = (game?.board || initial)[id];
    ctx.fillStyle = (row+col)%2 ? "#773F1A" : "#E5C4A1";
    if (game?.check && piece === game.turn+"k") ctx.fillStyle = "#de6253";
    if (selected === square(id)) ctx.fillStyle = "#edc550";
    ctx.fillRect(x,y,size+0.5,size+0.5);
    if (piece) {
      ctx.fillStyle = piece[0] === "w" ? "white" : "black";
      ctx.fillText(symbols[piece],x+size/2,y+size*.58);
    }
    if (selected && game?.moves?.some(m => m.startsWith(selected+square(id)))) {
      ctx.fillStyle = "#215f47aa";
      ctx.beginPath();
      ctx.arc(x+size/2,y+size/2,size*.15,0,Math.PI*2);
      ctx.fill();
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
  if (res.status === 404 && !session) throw Error("Start the server with python dev.py chess");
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
  el("host").hidden=active;
  document.querySelectorAll(".timing").forEach(item=>item.hidden=active);
  join.hidden=active;
  start.textContent=active?"Leave":"Start match";
}
let received=0;
function clocks() {
  if (!game?.clock) return;
  for (const [id,color] of [["white","w"],["black","b"]]) {
    const active=!game.result && game.turn===color;
    const seconds=Math.max(0,Math.ceil((game.clock[color]-(active?performance.now()-received:0))/1000));
    const time=document.createElement("strong");
    time.textContent=Math.floor(seconds/60)+":"+String(seconds%60).padStart(2,"0");
    el(id).classList.toggle("active",active);
    el(id).replaceChildren(game[id],time);
  }
}
setInterval(clocks,250);
function panel() {
  controls(true);
  received=performance.now();
  const g=game, waiting=!g.round;
  el("event").textContent=g.title || "Chess";
  el("phase").textContent=(g.title ? (waiting ? g.standings.length+"/"+g.capacity+" joined" :
    g.done ? "Final standings" : "Round "+g.round+"/"+g.rounds) + " · " : "")+
    g.minutes+" min + "+g.increment+" sec"+(g.countdown?" · Next round in "+g.countdown+"s":"");
  el("begin").hidden=!(g.host && g.title && waiting);
  el("begin").disabled=g.standings.length<2;
  el("invite").hidden=!waiting;
  el("qr").hidden=!waiting || !session.qr;
  if (waiting && session.qr && el("qr").src!==session.qr) el("qr").src=session.qr;
  const link=location.origin+"/?join="+session.code;
  if (el("link").value!==link) el("link").value=link;
  el("clocks").hidden=!g.ready;
  el("resign").hidden=!g.ready || !!g.result;
  clocks();
  document.querySelector("section").hidden=!g.title;
  el("scores").replaceChildren(...g.standings.map(p=>{
    const row=document.createElement("div"), points=document.createElement("span");
    if (p.name===g.me) row.className="me";
    points.textContent=p.points+" pts";
    row.append(p.rank+". "+p.name,points);
    return row;
  }));
  const turn=g.turn===g.color?"Your turn":"Opponent’s turn";
  statusLine.textContent=waiting ? "Room "+session.code+(g.host?"":" · Waiting for host") :
    !g.ready ? "Bye · +1 point" : (g.color==="w"?"White · ":"Black · ")+(g.result || turn+(g.check?" · Check":""));
}

function reset() {
  sessionStorage.removeItem("chess");
  session = game = selected = pressed = null;
  controls(false);
  el("copy").textContent="Copy link";
  draw();
}

async function sync(action="state", extra={}) {
  if (busy) return;
  busy = start.disabled = join.querySelector("button").disabled = true;
  try {
    if (!session) {
      session = await request(action,extra);
      sessionStorage.setItem("chess",JSON.stringify(session));
      action = "state";
    }
    start.textContent = "Leave";
    join.hidden = true;
    const next = await request(action,extra);
    if (next.round !== game?.round || next.ply !== game?.ply || next.result) {
      if (dialog.open) dialog.close("");
      selected = null;
      if (game && next.ply > game.ply)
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
  }
}
start.onclick = async () => {
  if (!session) return sync("create",timing());
  const message=game?.host && !game.round ? "Close this lobby for everyone?" : "Leave this game? You’ll lose your seat.";
  if (game?.done || confirm(message)) {
    if (game && !game.round) {
      busy=true;
      try { await request("leave"); }
      catch (error) { statusLine.textContent=error.message; return; }
      finally { busy=false; }
    }
    reset();
    statusLine.textContent = "Start or join a match";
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
  if (session && !game?.done) sync();
}, 1000);

function target(e) {
  const rect = canvas.getBoundingClientRect();
  const x = Math.floor((e.clientX-rect.left-left)/size);
  const y = Math.floor((e.clientY-rect.top-topEdge)/size);
  if (x>=0 && x<8 && y>=0 && y<8) return square(orient(y*8+x));
}
canvas.onpointerdown = e => {
  if (!game?.ready || game.turn !== game.color || pending || !e.isPrimary) return;
  pressed = target(e);
  if (pressed && game.moves.some(m => m.startsWith(pressed))) selected = pressed;
  canvas.setPointerCapture(e.pointerId);
  draw();
};
canvas.onpointerup = async e => {
  if (!pressed || !selected || !game?.ready || !e.isPrimary) return;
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
