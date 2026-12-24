/** Splits a screen between players. Returns rectangles measured from the top left. */
export function splitScreen(count, width, height) {
  if (count <= 1) return [{ x: 0, y: 0, w: width, h: height }];
  const w = width / 2;
  const h = height / 2;
  if (count === 2) {
    return width >= height
      ? [{ x: 0, y: 0, w, h: height }, { x: w, y: 0, w, h: height }]
      : [{ x: 0, y: 0, w: width, h }, { x: 0, y: h, w: width, h }];
  }
  return [[0, 0], [w, 0], [0, h], [w, h]].slice(0, count).map(([x, y]) => ({ x, y, w, h }));
}
