'use strict';

// The door simulator's renderer, for a whole building, and easier on the graphics
// card. The picture is the same.
class ViewRenderer extends Renderer {
  places = new Float32Array(16 * 1024);  // where each part is, for the graphics card

  gather(root, phantom) {
    const all = super.gather(root, phantom);
    let count = 0, last = null;
    for (const items of Object.values(all))
      for (const item of items) {
        if (item.world !== last) {
          if (16 * count === this.places.length) { const more = new Float32Array(2 * this.places.length); more.set(this.places); this.places = more; }
          this.places.set((last = item.world), 16 * count++);
        }
        item.place = 16 * (count - 1);
      }
    return all;
  }

  view(camera, width, height) { return (this.through = super.view(camera, width, height)); }

  // The shadows are drawn again only once the lamp or something in its light has
  // moved. They stay as they are while the view is turned, or a relay is watched.
  cast(solid, camera) {
    if (!this.shadowMap) this.shadows = null;
    const { shadows: was } = this, room = this.room, lamp = [...camera.target, camera.distance];
    const same = was && was.room === room && lamp.every((v, i) => v === was.lamp[i]);
    // Where the light has moved it is first cast on nothing, to learn how far
    // it reaches.
    const { light } = same ? was.cast : super.cast([], camera);
    const items = this.within(light, solid.filter((item) => !item.airy));
    if (same && ViewRenderer.still(items, was.items)) return was.cast;
    const cast = super.cast(items, camera);
    this.shadows = { room, lamp, items, cast };
    return cast;
  }
  // Whether these are the same shapes in the same places.
  static still(items, was) {
    return items.length === was.length && items.every(({ shape, world }, i) => {
      const other = was[i];
      if (shape !== other.shape) return false;
      for (let k = 0; k < 16; ++k) if (world[k] !== other.world[k]) return false;
      return true;
    });
  }

  drawAll(program, items, each) {
    if (program === this.shade) { this.put(program, items); return; }
    // Looking at one part of the building most of the rest is out of view. From
    // where all of it is in view it is small, and little covers the rest.
    const seen = this.within(this.through, items);
    if (program !== this.phantom && program !== this.range && seen.length < 0.8 * items.length) this.nearest(program, seen);
    this.put(program, seen, each);
  }
  // Each drawn in turn, telling the card only what differs from the one before.
  put(program, items, each) {
    const { gl, places } = this, { uModel } = program.u;
    let place = -1, worn = null;
    for (const item of items) {
      const mesh = this.mesh(item.shape);
      if (item.place !== place) gl.uniformMatrix4fv(uModel, false, places, (place = item.place), 16);
      if (each && item.material !== worn) each((worn = item.material));
      gl.bindVertexArray(mesh.vao);
      gl.drawElements(gl.TRIANGLES, mesh.count, gl.UNSIGNED_INT, 0);
    }
  }
  // How near the nearest of them is all over the picture, a hair farther off, so
  // that nothing behind it is colored in before it is covered.
  nearest(program, items) {
    const { gl, shade } = this;
    gl.useProgram(shade.p);
    gl.uniformMatrix4fv(shade.u.uView, false, this.through);
    gl.colorMask(false, false, false, false);
    gl.enable(gl.POLYGON_OFFSET_FILL);
    gl.polygonOffset(1, 2);
    this.put(shade, items);
    gl.disable(gl.POLYGON_OFFSET_FILL);
    gl.colorMask(true, true, true, true);
    gl.useProgram(program.p);
  }
  within(view, items) {
    const sides = ViewRenderer.sides(view);
    return items.filter(({ shape, world }) => {
      const mesh = this.mesh(shape);
      mesh.radius ??= ViewRenderer.radius(shape, mesh.middle);
      return ViewRenderer.shows(sides, world, mesh.middle, mesh.radius);
    });
  }

  // How far a shape reaches from its middle.
  static radius({ points }, [x, y, z]) {
    let most = 0;
    for (let i = 0; i < points.length; i += 3) most = Math.max(most, (points[i] - x) ** 2 + (points[i + 1] - y) ** 2 + (points[i + 2] - z) ** 2);
    return Math.sqrt(most);
  }
  // The planes that bound what shows through this view, left, right, below,
  // above and just before the eye, each facing in, by its normal and how far off
  // it is.
  static sides(m) {
    return [[0, 1], [0, -1], [1, 1], [1, -1], [2, 1]].map(([row, way]) => {
      const p = [0, 1, 2, 3].map((k) => m[4 * k + 3] + way * m[4 * k + row]), long = Math.hypot(p[0], p[1], p[2]);
      return p.map((v) => v / long);
    });
  }
  // Whether any of a ball round something may be within them, the ball as big as
  // where it stands stretches it at most.
  static shows(sides, w, [x, y, z], radius) {
    const long = (i) => w[i] * w[i] + w[i + 1] * w[i + 1] + w[i + 2] * w[i + 2], reach = radius * Math.sqrt(Math.max(long(0), long(4), long(8)));
    const at = (i) => w[i] * x + w[4 + i] * y + w[8 + i] * z + w[12 + i], ax = at(0), ay = at(1), az = at(2);
    return sides.every((p) => p[0] * ax + p[1] * ay + p[2] * az + p[3] > -reach);
  }
}
