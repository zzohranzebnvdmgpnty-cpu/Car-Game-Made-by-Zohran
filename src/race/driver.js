// Drives a full-physics car along the racing line. Used after the finish, and by the automated tests.
export function autopilot(car, track, pace = 0.95, out = {}) {
  const d = 8 + car.speed * 0.45, at = track.i(Math.floor((car.s + d) / track.step)), p = track.point(car.s + d, track.line[at]);
  const want = Math.atan2(p.px - car.x, p.pz - car.z), e = Math.atan2(Math.sin(want - car.yaw), Math.cos(want - car.yaw));
  const v = track.cornerSpeed[track.i(Math.floor(car.s / track.step))] * pace;
  return Object.assign(out, { steer: Math.max(-1, Math.min(1, e * 4)), throttle: car.speed < v ? 1 : 0, brake: car.speed > v + 3 ? 0.8 : 0, handbrake: false, nitro: false, reverse: false });
}
