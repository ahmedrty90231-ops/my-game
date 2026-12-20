import { MathUtils } from "three";
import { sound } from "./services";
import { floor } from "./world";

const { sin, cos, atan2, PI } = Math;
const { smoothstep } = MathUtils;

export function capture(cam, beast, w, p, mob, fx, canvas) {
  const yaw = atan2(p.x - mob.x, p.z - mob.z),
    ground = floor(p.z);
  const original = cam.rotation.y,
    delta = atan2(sin(yaw - original), cos(yaw - original));
  w.hand.visible = w.beam.visible = false;
  w.torch.visible = true;
  w.fill.color.setHex(0xff1006);
  beast.root.visible = true;
  beast.root.rotation.y = yaw;
  sound(160, 26, 0.79, 0.56);
  sound(1900, 74, 0.55, 0.39, "noise");
  for (const side of [-1, 1]) {
    sound(
      290 + side * 8,
      920 + side * 24,
      0.65,
      0.098,
      "sawtooth",
      side * 0.42,
    );
    sound(865 + side * 13, 225, 1.56, 0.11, "sawtooth", side * 0.42, 0.29);
    sound(3900, 940, 1.15, 0.15, "noise", side * 0.65, 0.34);
    sound(630 + side * 10, 240, 0.97, 0.081, "triangle", side * 0.25, 0.96);
  }
  sound(115, 24, 0.4, 0.46, "sine", 0, 1.93);
  sound(1130, 57, 0.32, 0.22, "noise", 0, 1.93);
  let start;
  return (now, dt) => {
    start ??= now;
    const s = (now - start) / 1000,
      fall = smoothstep(s, 1.64, 1.99),
      turn = smoothstep(s, 0, 0.115);
    const lunge =
      0.69 - 0.127 * smoothstep(s, 0, 0.27) + 0.068 * Math.abs(sin(8 * s));
    const shake = (1 - fall) * (0.013 + 0.021 * Math.pow(sin(11 * s), 4));
    cam.position.set(p.x, ground + 1.703 - 1.57 * fall, p.z);
    cam.rotation.set(
      shake * sin(s * 91) + fall * 0.11,
      original + turn * delta + shake * cos(s * 72),
      (fall * PI) / 2 + shake * sin(s * 49),
      "YXZ",
    );
    cam.fov = 71 - 39 * smoothstep(s, 0.04, 0.32) + 2 * sin(s * 21) + 32 * fall;
    cam.updateProjectionMatrix();
    beast.root.position.set(
      p.x - sin(yaw) * lunge,
      ground,
      p.z - cos(yaw) * lunge,
    );
    beast.update(dt, 0, false, true);
    w.fill.position.copy(cam.position);
    w.fill.position.y -= 0.18;
    w.fill.intensity = 1.25 + 0.52 * sin(s * 22);
    w.torch.target.position.set(0, 0, -4);
    w.torch.intensity =
      (1 - fall) * (sin(17 * s) + 0.55 * cos(29 * s) > 0.45 ? 1.52 : 0.048);
    canvas.style.opacity = String(1 - smoothstep(s, 1.92, 2.16));
    fx.draw(s, 0, true);
    return s >= 2.2;
  };
}
