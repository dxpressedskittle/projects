// Private annotations use algebraic squares so resizing and rotating the board
// don't change their meaning. A second gesture recolors or toggles a mark.
class BoardArrows {
  colors = { orange:"#ed8a12", red:"#e33643", green:"#27a558", blue:"#217cde" };
  lines = new Map();
  marks = new Map();
  stroke = null;
  enabled = false;
  color = "orange";

  clear() {
    this.lines.clear();
    this.marks.clear();
    this.stroke = null;
  }

  begin(event, point) {
    this.stroke = { id:event.pointerId, from:point.pos, to:point.pos,
      color:event.shiftKey ? "green" : event.ctrlKey ? "red" : event.altKey ? "blue" :
        this.enabled ? this.color : null };
  }

  track(point) {
    this.stroke.to = point.pos;
  }

  finish(point) {
    const {from, color} = this.stroke;
    this.stroke = null;
    const to = point.pos;
    if (!to) return;
    const highlight = from === to;
    const marks = highlight ? this.marks : this.lines;
    const key = highlight ? from : from + to;
    const ink = color || (highlight ? "red" : "orange");
    if (marks.get(key)?.ink === ink) marks.delete(key);
    else marks.set(key, {from, to, ink});
  }

  highlight(ctx, pos, x, y, size) {
    const mark = this.marks.get(pos);
    if (!mark) return;
    ctx.save();
    ctx.globalAlpha = .65;
    ctx.fillStyle = this.colors[mark.ink];
    ctx.fillRect(x,y,size,size);
    ctx.restore();
  }

  draw(ctx, size, center) {
    if (!this.lines.size && !this.stroke) return;
    ctx.save();
    ctx.scale(size, size);
    ctx.translate(.5, .5);
    ctx.globalAlpha = .82;
    for (const {from,to,ink} of this.lines.values()) {
      this.arrow(ctx, center(from), center(to), ink);
    }
    if (this.stroke?.to) {
      const {from,to,color} = this.stroke;
      ctx.globalAlpha = .6;
      if (from !== to) this.arrow(ctx, center(from), center(to), color || "orange");
      else {
        const {x,y} = center(from);
        ctx.fillStyle = this.colors[color || "red"];
        ctx.fillRect(x-.5,y-.5,1,1);
      }
    }
    ctx.restore();
  }

  arrow(ctx, from, to, ink) {
    const dx = to.x-from.x, dy = to.y-from.y;
    // Knight arrows travel two squares along the longer axis, then turn.
    const bend = Math.abs(dx*dy) === 2
      ? (Math.abs(dx) === 2 ? {x:to.x,y:from.y} : {x:from.x,y:to.y})
      : from;
    const angle = Math.atan2(to.y-bend.y,to.x-bend.x);
    const length = Math.hypot(to.y-bend.y,to.x-bend.x);
    ctx.save();
    ctx.translate(bend.x,bend.y);
    ctx.rotate(angle);
    const leg = (from.y-bend.y)*Math.cos(angle) - (from.x-bend.x)*Math.sin(angle);
    const r = .095, base = length-.42;
    ctx.fillStyle = this.colors[ink];
    // Fill one polygon so the bend and head have uniform opacity.
    ctx.beginPath();
    ctx.moveTo(base,-r);
    ctx.lineTo(base,-.30);
    ctx.lineTo(length,0);
    ctx.lineTo(base,.30);
    ctx.lineTo(base,r);
    if (bend === from) ctx.arc(0,0,r,Math.PI/2,Math.PI*1.5);
    else {
      const sign = Math.sign(leg);
      ctx.lineTo(sign*r,r);
      ctx.lineTo(sign*r,leg);
      ctx.arc(0,leg,r,sign > 0 ? 0 : Math.PI,sign > 0 ? Math.PI : Math.PI*2);
      ctx.lineTo(-sign*r,-r);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}
