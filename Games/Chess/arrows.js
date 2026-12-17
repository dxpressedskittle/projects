// Annotations belong to this board view only. Store squares, not screen pixels.
class BoardArrows {
  lines = new Map();
  anchor = null;
  stroke = null;
  enabled = false;

  clear() {
    this.lines.clear();
    this.anchor = this.stroke = null;
  }

  begin(event, point) {
    this.stroke = {
      id:event.pointerId, from:this.anchor || point.pos, point, start:point,
      right:event.button === 2, moved:false
    };
  }

  track(point) {
    const {start} = this.stroke;
    this.stroke.point = point;
    if (Math.hypot(point.x-start.x,point.y-start.y) > .06) this.stroke.moved = true;
  }

  finish(point) {
    const {from, right, moved} = this.stroke;
    this.stroke = null;
    const to = point.pos;
    if (!to) return;
    if (to === from) {
      if (!moved && !right) this.anchor = this.anchor ? null : from;
      return;
    }
    const key = from + to;
    if (!this.lines.delete(key)) {
      this.lines.set(key, {from, to, release:moved ? point : null, time:performance.now()});
    }
    this.anchor = null;
  }

  draw(ctx, size, center, now, reducedMotion) {
    if (!this.lines.size && !this.anchor && !this.stroke) return false;
    // Pointer and square coordinates both use the top-left square's center as (0,0).
    ctx.save();
    ctx.scale(size, size);
    ctx.translate(.5, .5);
    ctx.lineJoin = "round";
    ctx.lineWidth = .028;
    ctx.strokeStyle = "#693713";
    ctx.fillStyle = "#ffae32";
    let animating = false;
    for (const {from,to,release,time} of this.lines.values()) {
      const start = center(from), end = center(to);
      const t = reducedMotion ? 1 : Math.min(1, (now-time)/120);
      const remaining = (1-t)**3;
      const origin = release || start;
      this.arrow(ctx, start, {
        x:end.x + (origin.x-end.x)*remaining,
        y:end.y + (origin.y-end.y)*remaining
      }, .85);
      if (t < 1) animating = true;
    }
    if (this.stroke?.moved) {
      this.arrow(ctx, center(this.stroke.from), this.stroke.point, .75);
    } else if (this.anchor || this.stroke) {
      const {x,y} = center(this.anchor || this.stroke.from);
      ctx.beginPath();
      ctx.arc(x,y,.36,0,2*Math.PI);
      ctx.strokeStyle = "#ffae32";
      ctx.lineWidth = .08;
      ctx.stroke();
    }
    ctx.restore();
    return animating;
  }

  arrow(ctx, from, to, opacity) {
    const dx = to.x-from.x, dy = to.y-from.y;
    const length = Math.hypot(dx,dy);
    if (length < .08) return;
    const head = Math.min(.43, length*.55);
    const width = head*.55;
    ctx.save();
    ctx.translate(from.x,from.y);
    ctx.rotate(Math.atan2(dy,dx));
    ctx.globalAlpha = opacity;
    ctx.beginPath();
    ctx.moveTo(0,-width*.35);
    ctx.lineTo(length-head,-width*.35);
    ctx.lineTo(length-head,-width);
    ctx.lineTo(length,0);
    ctx.lineTo(length-head,width);
    ctx.lineTo(length-head,width*.35);
    ctx.lineTo(0,width*.35);
    ctx.arc(0,0,width*.35,Math.PI/2,Math.PI*1.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
}
