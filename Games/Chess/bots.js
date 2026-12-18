// The server owns the roster. Use the same id for the slider and game request.
function setupBots(play, timing, statusLine) {
  const open = document.getElementById("play-bot");
  const picker = document.getElementById("bot-picker");
  const form = document.getElementById("bot-settings");
  const slider = document.getElementById("bot-level");
  const back = document.getElementById("weaker");
  const next = document.getElementById("stronger");
  let bots;
  function update() {
    const i = +slider.value;
    const {name, rating, tier} = bots[i];
    const text = name + " · " + (rating ?? tier);
    document.getElementById("bot-name").textContent = text;
    document.getElementById("bot-tier").textContent = rating ? tier : "No strength limit";
    slider.setAttribute("aria-valuetext", text);
    back.disabled = !i;
    next.disabled = i === bots.length-1;
  }
  back.onclick = () => { slider.stepDown(); update(); };
  next.onclick = () => { slider.stepUp(); update(); };
  slider.oninput = update;
  open.onclick = async () => {
    if (!bots) {
      open.disabled = true;
      try {
        const res = await fetch("/bots", {signal:AbortSignal.timeout(6000)});
        if (!res.ok) throw Error();
        bots = await res.json();
        slider.max = bots.length-1;
        slider.value = Math.max(0,bots.findIndex(b => b.rating === 1200));
      } catch {
        statusLine.textContent = "Bots unavailable. Start the updated Chess-server.";
        return;
      } finally { open.disabled = false; }
    }
    if (open.closest("[hidden]")) return;
    update();
    const {minutes,increment} = timing();
    form.elements.minutes.value = minutes;
    form.elements.increment.value = increment;
    picker.showModal();
  };
  document.getElementById("bot-back").onclick = () => picker.close();
  form.onsubmit = e => {
    e.preventDefault();
    picker.close();
    const fields = form.elements;
    play({bot:bots[+slider.value].id, color:fields.color.value,
      minutes:+fields.minutes.value, increment:+fields.increment.value});
  };
}
