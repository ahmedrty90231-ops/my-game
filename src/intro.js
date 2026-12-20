import * as T from "three";
import { sound } from "./services";
const captions = [
  "Найдите 5 ключ-карт, чтобы открыть выход из больницы",
  "Используйте УФ-свет для поиска подсказок и бросайте предметы, чтобы отвлечь её",
  "Прячьтесь в шкафах и не шумите на битом стекле, когда слышите плач",
  "Она реагирует на свет и звук. Выживите любой ценой",
];
export function prologue(cam, w, beast, subtitle) {
  let shot = -1,
    shocked = false;
  const lamp = new T.PointLight(0xbbefff, 0, 8);
  cam.parent.add(lamp);
  lamp.position.set(0.2, 2, -6);
  w.hand.visible = false;
  subtitle(captions[0]);
  return {
    frame(elapsed, dt) {
      const i = Math.min(3, Math.floor(elapsed / 3.5)),
        u = T.MathUtils.smoothstep(elapsed - i * 3.5, 0, 3.5);
      if (i !== shot) {
        shot = i;
        subtitle(captions[i]);
        sound(90, 34, 1.7, 0.16);
      }
      const flash = i === 3 && u > 0.4 && u < 0.55;
      if (i === 0) {
        cam.position.set(-0.72 + u, 1.66 - u * 0.36, -1.2 + 1.9 * u);
        cam.lookAt(0, 1.61 - 0.31 * u, 2.73);
      }
      if (i === 1) {
        cam.position.set(-4.84 - 1.1 * u, 1.67 + 0.24 * u, 0.42 - 0.42 * u);
        cam.lookAt(-6.12, 1.13, -1.48);
      }
      if (i === 2) {
        cam.position.set(-6.19 + 0.71 * u, 1.24 + 0.4 * u, -0.44 - 0.78 * u);
        cam.lookAt(-3.57, 1.35 + 0.3 * u, -1.9);
      }
      if (i === 3) {
        cam.position.set(-0.19, 1.48 - 0.1 * u, 0.88 - u * 1.2);
        cam.rotation.set(
          -0.09,
          1.52 * (1 - T.MathUtils.smoothstep(u, 0, 0.38)),
          0.024 * Math.sin(6 * u),
          "YXZ",
        );
      }
      w.tick(
        elapsed,
        dt,
        cam.position,
        { x: 0, z: -5 },
        false,
        false,
        0,
        i === 3 && u < 0.4,
      );
      beast.root.visible = i === 3 && u > 0.41;
      if (beast.root.visible) {
        if (!shocked) {
          shocked = true;
          sound(1200, 64, 1.25, 0.44, "noise");
          sound(90, 20, 1.7, 0.47);
        }
        beast.root.position.set(0, 0, -5.22 + u * 1.45);
        beast.update(dt, 1, false, true);
      }
      if (i === 3) {
        lamp.position.set(0.2, 2, -6);
        lamp.color.setHex(0xbbefff);
        lamp.intensity = flash ? 105 : u > 0.4 ? 13 : 0;
      } else {
        lamp.position.copy(cam.position);
        lamp.position.x += 0.5;
        lamp.position.y += 0.52;
        lamp.color.setHex(i === 1 ? 0xeddbc4 : 0xc1eaff);
        lamp.intensity = i === 0 ? 12 - 7 * u : 3.5;
      }
    },
    end() {
      lamp.removeFromParent();
      lamp.dispose();
      w.hand.visible = true;
      cam.position.y = 1.64;
      subtitle("");
    },
  };
}
