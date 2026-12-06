/**
 * W5 visual H: how far the tooltip of a node at viewBox x must slide back so it
 * stays inside the map. The map is 460px wide at most and the tooltip is about
 * 90px, so anything within 15% of either edge (EDGE = 60 of 400 viewBox units)
 * would be clipped by the hero's overflow:hidden. Inside that band the shift is
 * 0; across the band it ramps at 1.6px per viewBox unit and is clamped to MAX =
 * 52px, which is roughly half the tooltip width, so a node on the edge cannot
 * push the tooltip out of the other side.
 *
 * It is a pure function of x so the rule can be tested for any ring size: the
 * number of nodes decides whether any of them actually lands in the edge band.
 */
export function tipShift(x: number): string {
  const EDGE = 60
  const MAX = 52
  if (x >= EDGE && x <= 400 - EDGE) return '0px'
  const px = x < EDGE ? -(EDGE - x) * 1.6 : (400 - EDGE - x) * 1.6
  const clamped = Math.max(-MAX, Math.min(MAX, px))
  return `${clamped.toFixed(1)}px`
}
