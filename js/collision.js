/**
 * collision.js
 * Accurate segment-to-circle collision detection between the index fingertip's
 * movement path (prev -> current) and flying fruit/bomb hitboxes.
 */

const MIN_SLICE_SPEED_PX = 4.5;

/**
 * Computes shortest distance squared from point (cx, cy) to line segment (x1, y1)-(x2, y2).
 */
function pointToSegmentDistSq(cx, cy, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;

  if (lenSq === 0) {
    const ex = cx - x1;
    const ey = cy - y1;
    return ex * ex + ey * ey;
  }

  let t = ((cx - x1) * dx + (cy - y1) * dy) / lenSq;
  t = Math.max(0, Math.min(1, t));

  const projX = x1 + t * dx;
  const projY = y1 + t * dy;
  const distX = cx - projX;
  const distY = cy - projY;
  return distX * distX + distY * distY;
}

/**
 * Checks if the index fingertip movement segment intersects any unsliced object.
 * Avoids registering cuts when the finger is stationary.
 */
export function detectSlicedObjects(tip, objects) {
  if (!tip.active || !tip.canSlice || !tip.hasPrev || tip.speed < MIN_SLICE_SPEED_PX) {
    return [];
  }

  const hits = [];
  for (const obj of objects) {
    if (obj.sliced) continue;
    const hitRadius = obj.radius * 1.06;
    const distSq = pointToSegmentDistSq(
      obj.x,
      obj.y,
      tip.prevX,
      tip.prevY,
      tip.x,
      tip.y
    );

    if (distSq <= hitRadius * hitRadius) {
      obj.sliced = true;
      hits.push(obj);
    }
  }

  return hits;
}
