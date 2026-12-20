import { attachProp } from "./rig";
import { shaft } from "./cinema";
import * as T from "three";
export const rooms = [
    "Охрана",
    "Палата 01",
    "Палата 02",
    "Архив",
    "Сестринская",
    "Палата 03",
    "Аптека",
    "Врач",
    "Изолятор",
    "Хирургия",
    "Палата 04",
    "Склад",
    "Палата 05",
    "Морг",
    "Палата 06",
    "Техотдел",
    "Процедурная",
    "Ординаторская",
    "Перевязочная",
    "Лаборатория",
    "Палата 07",
    "Рентген",
    "Реанимация",
    "Пост Б",
    "Стерилизация",
    "Карантин",
    "Буфет",
    "Палата 08",
    "Диагностика",
    "Прачечная",
    "Архив Б",
    "Диспетчерская",
  ],
  cardIds = [0, 3, 7, 9, 14];
export const notes = {
  0: [
    "Журнал охраны",
    "04:12. Снова плач в вентиляции. Карты разнесли по обоим крыльям. Проверяйте столы и тумбы. Щиток в подвале откроется только с пятью картами.",
  ],
  3: [
    "Протокол эвакуации",
    "Код выхода: сначала номер пациента, затем номер ячейки. Карту пациента и бирку могли перенести в другое крыло.",
  ],
  7: [
    "Карта пациента",
    "Пациент № 47. Перестал говорить на третий день. Сёстры слышат плач даже из закрытой палаты. Первые две цифры кода — номер пациента.",
  ],
  9: [
    "Запись хирурга",
    "Я видел, как она передвигалась на четвереньках. Свет привлекает её. Если она заметила тебя, не прячься у неё на глазах.",
  ],
  13: [
    "Бирка из тайника",
    "Ячейка № 16. Дверца открыта изнутри. Вместо имени — «Плачущая». Номер ячейки завершает код.",
  ],
};
export const floor = (z) => Math.min(0, Math.max(-2.56, (z + 93) * 0.32)),
  dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const pi = Math.PI,
  R = Math.random;
export function world(scene, cam, layout) {
  const loader = new T.TextureLoader(),
    mats = [],
    groups = new Map(),
    blocks = [],
    doors = [],
    items = [],
    ticks = [],
    lights = [];
  const maps = ["/material.jpg", "/relief.jpg", "/rough.jpg"].map((url) =>
    loader.load(url, (atlas) => {
      for (const m of mats)
        for (const t of [m.map, m.normalMap, m.roughnessMap])
          if (t?.source === atlas.source) t.needsUpdate = true;
    }),
  );
  maps[0].colorSpace = T.SRGBColorSpace;
  for (let i = 0; i < 4; i++) {
    const [map, normalMap, roughnessMap] = maps.map((atlas) => {
      const part = new T.Texture();
      part.source = atlas.source;
      part.colorSpace = atlas.colorSpace;
      part.offset.set((i % 2) * 0.5 + 0.004, i < 2 ? 0.504 : 0.004);
      part.repeat.set(0.492, 0.492);
      part.anisotropy = 4;
      return part;
    });
    const depth = [1.6, 0.78, 1.15, 0.45][i];
    mats.push(
      new T.MeshStandardMaterial({
        map,
        normalMap,
        roughnessMap,
        normalScale: new T.Vector2(depth, depth),
        roughness: i === 1 ? 0.48 : i === 0 ? 0.82 : 1,
        metalness: i === 2 ? 0.48 : 0,
      }),
    );
  }
  mats.push(new T.MeshPhongMaterial(), new T.MeshBasicMaterial());
  // Wet tile highlights beneath the fluorescent strips and red emergency fixtures.
  const intensity = { value: 1 };
  mats[1].onBeforeCompile = (shader) => {
    shader.uniforms.stripLight = intensity;
    shader.vertexShader =
      "varying vec3 floorPoint;\n" +
      shader.vertexShader.replace(
        "#include <project_vertex>",
        `#include <project_vertex>
 floorPoint=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz;`,
      );
    shader.fragmentShader =
      "varying vec3 floorPoint;uniform float stripLight;\n" +
      shader.fragmentShader.replace(
        "#include <opaque_fragment>",
        `float offset=mod(floorPoint.z+5.,6.)-3.;float edge=abs(floorPoint.x)-1.74;
 float redZ=mod(floorPoint.z+8.5,9.)-4.5;
 float tile=clamp(diffuseColor.g*10.,0.,1.);
 outgoingLight+=tile*tile*(stripLight*vec3(.13,.21,.24)*exp(-floorPoint.x*floorPoint.x*2.4-offset*offset*.22)+vec3(.27,.009,.002)*step(0.,floorPoint.x)*exp(-edge*edge*5.-redZ*redZ*.22));
 #include <opaque_fragment>`,
      );
  };
  const cube = new T.BoxGeometry(),
    cyl = new T.CylinderGeometry(1, 1, 1, 16),
    sphere = new T.SphereGeometry(1, 14, 10),
    plane = new T.PlaneGeometry();
  function obj(
    x,
    y,
    z,
    w,
    h,
    d,
    m = 2,
    c = 0xffffff,
    p = null,
    g = cube,
    rx = 0,
    ry = 0,
    rz = 0,
  ) {
    let o = new T.Mesh(g, mats[m]);
    o.position.set(x, y, z);
    o.rotation.set(rx, ry, rz);
    o.scale.set(w, h, d);
    if (p) {
      o.material = mats[m].clone();
      o.material.color.set(c);
      p.add(o);
      o.castShadow = m !== 5;
      o.receiveShadow = true;
    } else {
      let k = [m, g.id, Math.floor((z + 3) / 12)].join();
      if (!groups.has(k)) groups.set(k, []);
      o.updateMatrix();
      groups.get(k).push([o, new T.Color(c)]);
    }
    return o;
  }
  function group(x, y, z, parent = scene) {
    let p = new T.Group();
    p.position.set(x, y, z);
    parent.add(p);
    return p;
  }
  function block(x, z, w, d, door) {
    blocks.push({ x, z, w: w / 2, d: d / 2, door });
  }
  function wall(x, z, w, d) {
    obj(x, 1.75, z, w, 3.5, d, 0);
    block(x, z, w, d);
  }
  function text(
    x,
    y,
    z,
    label,
    angle = 0,
    w = 1.68,
    h = 0.35,
    bg = "#172827",
    fg = "#dbdfcf",
    parent = scene,
  ) {
    let c = document.createElement("canvas");
    c.width = 512;
    c.height = 112;
    let a = c.getContext("2d");
    a.fillStyle = bg;
    a.fillRect(0, 0, 512, 112);
    a.strokeStyle = a.fillStyle = fg;
    a.lineWidth = 3;
    a.strokeRect(6, 6, 500, 100);
    a.font = "bold 60px Arial";
    a.textAlign = "center";
    a.fillText(label.toUpperCase(), 256, 77, 466);
    let map = new T.CanvasTexture(c);
    map.colorSpace = T.SRGBColorSpace;
    let o = new T.Mesh(plane, new T.MeshBasicMaterial({ map }));
    o.position.set(x, y, z);
    o.rotation.y = angle;
    o.scale.set(w, h, 1);
    parent.add(o);
    return o;
  }
  function item(type, x, z, n, g) {
    let o = { type, x, z, n, g };
    items.push(o);
    return o;
  }
  function bed(x, z) {
    block(x, z, 2.16, 0.94);
    obj(x, 0.53, z, 2.17, 0.13, 0.96);
    obj(x, 0.69, z, 2.1, 0.22, 0.92, 3);
    obj(x + 0.68, 0.85, z, 0.61, 0.16, 0.71, 3);
    for (let s of [-1, 1]) {
      for (let j of [-1, 1]) {
        obj(
          x + s,
          0.62,
          z + j * 0.46,
          0.025,
          1.1,
          0.025,
          2,
          0xffffff,
          null,
          cyl,
        );
        obj(
          x + s,
          0.088,
          z + j * 0.46,
          0.08,
          0.08,
          0.052,
          4,
          0x191b1b,
          null,
          sphere,
        );
      }
      for (let y of [0.28, 0.95, 1.16]) obj(x + s, y, z, 0.04, 0.04, 0.96);
      obj(x, 0.31, z + s * 0.44, 2, 0.036, 0.036);
    }
  }
  function wire(x, z, i) {
    let g = group(x, 3.48, z);
    let curve = new T.CatmullRomCurve3(
      [
        [0, 0, 0],
        [0.09, -0.41, 0],
        [0.02, -0.72, 0.04],
        [0.07, -0.8 - i * 0.078, 0.12],
      ].map((a) => new T.Vector3(...a)),
    );
    obj(
      0,
      0,
      0,
      1,
      1,
      1,
      4,
      0x151110,
      g,
      new T.TubeGeometry(curve, 15, 0.012, 6),
    );
    ticks.push((t) => (g.rotation.z = 0.08 * Math.sin(t * 1.5 + i)));
  }
  for (let i = 0; i < 16; i++) {
    let z = -6 * i;
    obj(0, -0.07, z, 4.6, 0.14, 6, 1);
    obj(0, 3.56, z, 4.6, 0.12, 6, 2);
    obj(0, 3.29, z - 2, 1.63, 0.14, 0.42);
    let tube = obj(0, 3.21, z - 2, 1.5, 0.032, 0.25, 5, 0xe6ffff, scene);
    lights.push(tube);
    obj(0, 3.09, z, 4.6, 0.06, 0.06);
    for (let k = 0; k < 7; k++)
      obj(
        k < 4 ? -2 + k * 0.2 : 1.31 + (k - 4) * 0.23,
        3.25,
        z,
        0.065 + (k % 2) * 0.028,
        6,
        0.065 + (k % 2) * 0.028,
        2,
        k === 2 ? 0x924132 : 0xbbbbbb,
        null,
        cyl,
        pi / 2,
      );
    for (let k = 0; k < 15; k++)
      obj(
        R() * 4 - 2,
        0.008,
        z + R() * 5 - 2.5,
        0.09 + R() * 0.2,
        0.009,
        0.15 + R() * 0.2,
        k % 3 ? 2 : 3,
        0x999999,
        null,
        cube,
        0,
        R() * pi,
      );
    for (let k = 0; k < 3; k++)
      wire((i % 2 ? 1 : -1) * (1.24 + 0.19 * k), z - 2.51, k);
    for (let s of [-1, 1]) {
      let n = i * 2 + (s === 1 ? 1 : 0),
        x = s * 5.3,
        extra = [1, 3, 6, 8, 9, 10, 11].includes(i),
        end = extra ? 14.3 : 8.3;
      for (let j = 0; j <= (extra ? 1 : 0); j++) {
        let u = x + s * j * 6;
        obj(u, -0.07, z, 6, 0.14, 6, 1);
        obj(u, 3.56, z, 6, 0.12, 6, 0, 0x887f78);
        if (j && i > 8) {
          wall(10.3 * s, z + 3, 4, 0.16);
          obj(13.3 * s, 2.96, z + 3, 2, 1.08, 0.16);
          obj(13.3 * s, 3.24, z, 0.3, 0.07, 1.8, 5, 0x9dc4b9);
        } else if (!j && [2, 5, 8, 10, 13, 14, 15].includes(i)) {
          wall(4.3 * s, z + 3, 4, 0.16);
          wall(8.06 * s, z + 3, 0.48, 0.16);
          obj(7.05 * s, 2.62, z + 3, 1.59, 1.76, 0.19);
          for (let b = 0; b < 4; b++)
            obj(7.05 * s, 1.67 + b * 0.07, z + 3, 1.58, 0.033, 0.24);
        } else wall(u, z + 3, 6, 0.16);
        if (i === 15 || (extra && j && (i < 8 || i === 11)))
          wall(u, z - 3, 6, 0.16);
        if (j) {
          for (let k of [-1, 1]) wall(8.3 * s, z + k * 1.98, 0.2, 2.04);
          bed(u, z + 1.6);
          for (let a = 0; a < 6; a++)
            obj(
              s * 8.3,
              1.25,
              z - 0.96 + a * 0.064,
              0.022,
              2.5,
              0.022,
              2,
              0xbb8265,
              null,
              cyl,
            );
          block(8.3 * s, z - 0.79, 0.16, 0.36);
          obj(u, 0.46, z - 1.55, 2, 0.92, 0.88);
          block(u, z - 1.55, 2, 0.88);
          text(
            8.15 * s,
            2.75,
            z,
            i >= 8 ? "Обход Б" : n === 13 ? "Ячейки" : "Подсобная",
            (-s * pi) / 2,
          );
        }
      }
      wall(s * end, z, 0.18, 6);
      for (let j of [-1, 1]) {
        wall(s * 2.3, z + j * 1.93, 0.2, 2.14);
        obj(s * 2.16, 1.05, z + j * 1.93, 0.08, 0.11, 2.14);
        obj(s * 2.3, 1.3, z + j * 0.87, 0.34, 2.6, 0.11);
      }
      obj(s * 2.3, 3.05, z, 0.23, 0.9, 1.74, 0);
      text(s * 2.15, 2.95, z, rooms[n], (-s * pi) / 2);
      let g = group(s * 2.3, 0, z);
      obj(0, 1.3, 0, 0.135, 2.6, 1.65, 2, 0xffffff, g);
      for (let j of [-1, 1]) {
        obj(j * 0.075, 1.81, 0, 0.026, 0.66, 0.75, 4, 0x0b1213, g);
        for (let k = -2; k < 3; k++)
          obj(j * 0.096, 1.81, k * 0.134, 0.02, 0.67, 0.02, 2, 0xaaaaaa, g);
        obj(j * 0.12, 1, 0.51, 0.08, 0.055, 0.32, 4, 0xb9a57e, g);
      }
      let door = Object.assign(item("door", s * 2.3, z, n, g), {
        open: false,
        slide: 0,
      });
      doors.push(door);
      block(s * 2.3, z, 0.14, 1.65, door);
      let u = s * 3.16;
      obj(u, 1.18, z - 1.9, 0.86, 2.36, 1.58);
      block(u, z - 1.9, 0.86, 1.58);
      item("hide", u + s * 0.48, z - 1.9, n);
      for (let j of [-1, 1]) {
        obj(
          u + s * 0.44,
          1.19,
          z - 1.9 + j * 0.39,
          0.04,
          2.29,
          0.74,
          2,
          0x9eb3ab,
        );
        for (let k = 0; k < 6; k++)
          obj(
            u + s * 0.47,
            2.08 - k * 0.06,
            z - 1.9 + j * 0.39,
            0.02,
            0.029,
            0.53,
            4,
            0x101617,
          );
        obj(u + s * 0.5, 1, z - 1.9 + j * 0.11, 0.06, 0.21, 0.038);
      }
      if ([3, 6, 11, 13, 15].includes(n)) {
        block(x, z + 2.35, 3.72, 0.96);
        for (let j = 0; j < 4; j++) {
          obj(x, 0.17 + j * 0.66, z + 2.35, 3.72, 0.064, 0.94);
          for (let k = -2; k < 3; k++) {
            let U = x + k * 0.71,
              Y = 0.49 + j * 0.66;
            if (n === 6) {
              obj(
                U,
                Y - 0.11,
                z + 2.35,
                0.123,
                0.39,
                0.123,
                4,
                0x624928,
                null,
                cyl,
              );
              obj(
                U,
                Y + 0.11,
                z + 2.35,
                0.101,
                0.05,
                0.101,
                4,
                0xcccabb,
                null,
                cyl,
              );
            } else {
              obj(
                U,
                Y,
                z + 2.35,
                0.68,
                0.56,
                0.84,
                n === 13 ? 2 : 3,
                n === 13 ? 0xbccbc6 : 0x9d8063,
              );
              obj(U, Y + 0.05, z + 1.91, 0.27, 0.066, 0.053);
            }
          }
        }
      } else bed(x, z + 1.73);
      if (n % 3 === 1) {
        let curtain = obj(
          x + 1.23,
          1.67,
          z + 1.61,
          1,
          1,
          1,
          3,
          0x90a9a0,
          scene,
          new T.PlaneGeometry(2, 2.76, 28, 6),
          0,
          -pi / 2,
        );
        curtain.material.side = T.DoubleSide;
        let a = curtain.geometry.attributes.position;
        for (let k = 0; k < a.count; k++)
          a.setZ(k, 0.085 * Math.sin(a.getX(k) * 23));
        curtain.geometry.computeVertexNormals();
        ticks.push((t) => (curtain.rotation.x = 0.043 * Math.sin(t + n)));
      }
      obj(x, 3.28, z, 1.36, 0.056, 0.4, 5, 0x849696);
      if ([9, 16, 18, 22].includes(n)) {
        obj(x, 2.97, z, 0.042, 1, 0.042);
        obj(x, 2.47, z, 0.54, 0.21, 0.54, 2, 0xffffff, null, cyl);
        obj(x, 2.36, z, 0.46, 0.02, 0.46, 5, 0xcffafa, null, cyl);
      }
      obj(6.32 * s, 0.46, z - 1.61, 2.16, 0.91, 0.93, 2, 0xada49c);
      block(6.32 * s, z - 1.61, 2.16, 0.93);
      obj(6.32 * s, 0.95, z - 1.61, 2.24, 0.08, 1, 3, 0xada399);
      for (let j = 0; j < 4; j++)
        obj(6.32 * s, 0.18 + 0.2 * j, z - 1.13, 0.32, 0.044, 0.06);
      const slot = layout.indexOf(n);
      if (slot < 0) continue;
      if (slot < 15) {
        let key = slot < 5,
          pick = group(s * 5.76, 1.24, z - 1.3);
        item(
          key ? "key" : slot < 10 ? "battery" : "energy",
          pick.position.x,
          pick.position.z,
          n,
          pick,
        );
        if (slot >= 10) {
          pick.position.y = 1.112;
          obj(0, 0, 0, 0.061, 0.24, 0.061, 5, 0x98df73, pick, cyl);
          attachProp(pick, "energy", 0.24);
          obj(0, -0.119, 0, 0.093, 0.003, 0.093, 5, 0x90cd62, pick, cyl);
          continue;
        }
        if (key) {
          obj(0, 0, 0, 0.42, 0.26, 0.023, 5, 0xffdb8c, pick);
          obj(0, 0.07, 0, 0.42, 0.044, 0.029, 5, 0x251914, pick);
          obj(-0.11, -0.04, 0, 0.08, 0.07, 0.03, 5, 0x8b6630, pick);
        } else {
          obj(0, 0, 0, 0.09, 0.32, 0.09, 5, 0x86b8cc, pick, cyl);
          obj(0, 0.1, 0, 0.092, 0.07, 0.092, 5, 0x151819, pick, cyl);
          obj(0, 0.18, 0, 0.047, 0.04, 0.047, 2, 0xffffff, pick, cyl);
        }
        ticks.push((t) => {
          pick.rotation.y = t;
          pick.position.y = 1.25 + Math.sin(2 * t + n) * 0.04;
        });
      } else {
        let X = s * 6.32;
        item("read", X, z - 1.26, [0, 3, 7, 9, 13][slot - 15]);
        obj(X, 1, z - 1.26, 0.47, 0.021, 0.34, 5, 0xf1e7bc);
        for (let k = 0; k < 6; k++)
          obj(
            X,
            1.012,
            z - 1.37 + k * 0.04,
            0.34 - R() * 0.08,
            0.003,
            0.011,
            4,
            0x302923,
          );
      }
    }
  }
  function wheelchair(x, z, angle) {
    let c = Math.cos(angle),
      s = Math.sin(angle);
    const ring = new T.TorusGeometry(1, 0.054, 7, 32);
    function piece(u, y, v, w, h, d, color, g = cube, rotation = 0) {
      obj(
        x + u * c + v * s,
        y,
        z - u * s + v * c,
        w,
        h,
        d,
        4,
        color,
        null,
        g,
        0,
        angle + rotation,
      );
    }
    const metal = 0x777b76,
      rubber = 0x1a1a19;
    for (let side of [-1, 1]) {
      let u = 0.37 * side;
      piece(u, 0.41, 0, 0.4, 0.4, 0.4, rubber, ring, pi / 2);
      piece(u + side * 0.043, 0.41, 0, 0.34, 0.34, 0.34, metal, ring, pi / 2);
      for (let k = 0; k < 12; k++) {
        let a = (k * pi) / 12;
        let spoke = obj(
          x + u * c,
          0.41,
          z - u * s,
          0.006,
          0.78,
          0.006,
          4,
          metal,
        );
        spoke.rotation.set(a, angle, 0, "YXZ");
        spoke.updateMatrix();
      }
      piece(u, 0.83, 0.29, 0.026, 0.89, 0.026, metal, cyl);
      piece(u, 1.26, 0.39, 0.068, 0.061, 0.28, rubber);
      piece(u, 0.81, -0.04, 0.059, 0.064, 0.73, metal);
      piece(u, 0.49, -0.39, 0.02, 0.68, 0.02, metal, cyl);
      piece(u, 0.11, -0.39, 0.11, 0.11, 0.11, rubber, ring, pi / 2);
      piece(u, 0.19, -0.55, 0.24, 0.045, 0.29, metal);
    }
    piece(0, 0.49, 0, 0.73, 0.069, 0.62, 0x443934);
    piece(0, 0.94, 0.29, 0.73, 0.51, 0.062, 0x453b34);
    block(x, z, 1.01, 1.1);
  }
  text(0, 2.82, -45, "Крыло Б • Процедуры", 0, 3.4, 0.46, "#482221");
  text(0, 2.82, -45.02, "Крыло А • Выход", pi, 3.4, 0.46);
  wheelchair(-1.27, -50, 0.63);
  wheelchair(1.33, -78, -0.42);
  bed(-1.08, -69);
  wheelchair(1.38, -3.67, 0.55);
  wheelchair(-1.47, -21.99, -0.34);
  bed(-1.06, -7.3);
  bed(1.04, -31.35);
  wall(0, 3.08, 4.6, 0.22);
  obj(0, 1.3, 2.88, 2.8, 2.6, 0.17);
  for (let j of [-1, 1]) {
    obj(j * 0.68, 1.79, 2.78, 0.77, 0.66, 0.05, 4, 0x101512);
    obj(j * 0.68, 1, 2.73, 1.26, 0.08, 0.09);
  }
  text(0, 2.87, 2.84, "Выход", pi, 1.6, 0.38, "#125434");
  obj(0, 1.26, 2.65, 0.34, 0.29, 0.11, 2, 0xeac591);
  obj(0, 1.29, 2.59, 0.045, 0.078, 0.02, 4, 0x111111);
  obj(
    0,
    1.43,
    2.67,
    1,
    1,
    1,
    2,
    0xeeeae1,
    null,
    new T.TorusGeometry(0.107, 0.025, 8, 24),
  );
  item("exit", 0, 2.71);
  for (let j = 0; j < 16; j++) {
    let z = -93.25 - j * 0.5;
    obj(0, floor(z) - 0.1, z, 4.6, 0.2, 0.51, 1);
    obj(0, floor(z) + 3.58, z, 4.6, 0.19, 0.51);
    for (let s of [-1, 1]) obj(2.32 * s, floor(z) + 1.7, z, 0.2, 3.6, 0.52, 0);
  }
  text(0, 2.6, -93, "Подвал • Щитовая ↓");
  obj(0, -2.65, -104, 10, 0.18, 6, 1);
  obj(0, 1, -104, 10, 0.2, 6);
  obj(0, -0.82, -107, 10, 3.5, 0.22, 0);
  for (let s of [-1, 1]) {
    obj(s * 5, -0.82, -104, 0.2, 3.5, 6, 0);
    obj(s * 3.6, -0.82, -101, 2.8, 3.5, 0.18, 0);
    for (let j of [3, 4]) {
      obj(j * s, -0.82, -105, 0.44, 3.45, 0.44, 2, 0xffffff, null, cyl);
      block(j * s, -105, 0.88, 0.88);
    }
  }
  obj(0, -1.25, -106.61, 1.73, 2, 0.55);
  text(0, -0.57, -106.3, "Питание");
  let lever = group(0, -1.2, -106.29);
  obj(0, 0.23, 0, 0.14, 0.52, 0.14, 5, 0xff3417, lever);
  item("power", 0, -106.2);
  for (let j = 0; j < 10; j++) {
    let z = -4 - 9 * j;
    let vent = group(2.12, 2.48, z);
    for (let k = -3; k <= 3; k++)
      obj(0, k * 0.075, 0, 0.083, 0.041, 0.85, 2, 0xffffff, vent);
    ticks.push(
      (t) =>
        (vent.rotation.z =
          0.22 * Math.max(0, Math.sin(t + j) - 0.8) * Math.sin(t * 22)),
    );
    obj(2.06, 2, z, 0.13, 0.23, 0.17, 5, 0xff3017);
  }
  for (let batch of groups.values()) {
    let [{ geometry, material }] = batch[0],
      o = new T.InstancedMesh(geometry, material, batch.length);
    batch.forEach(([v, c], i) => {
      o.setMatrixAt(i, v.matrix);
      o.setColorAt(i, c);
    });
    o.castShadow = material !== mats[5];
    o.receiveShadow = true;
    scene.add(o);
  }
  groups.clear();
  function light(c, v, d) {
    let o = new T.PointLight(c, v, d);
    scene.add(o);
    return o;
  }
  let red = light(0xff190b, 9, 6),
    cold = light(0xc4eeff, 13, 9),
    next = light(0x98c8d9, 14, 10),
    fill = light(0xf9e0c4, 0.3, 5),
    ambient = new T.HemisphereLight(0x9ab6c4, 0x858687, 0.13);
  scene.add(ambient);
  let torch = new T.SpotLight(0xffefd8, 54, 23, 0.36, 0.62, 1.62);
  torch.position.set(0.055, -0.028, -0.17);
  torch.target.position.set(0, 0, -6);
  cam.add(torch, torch.target);
  const beam = shaft(cam);
  torch.shadow.mapSize.set(2048, 2048);
  torch.shadow.radius = 3;
  torch.shadow.camera.near = 0.16;
  torch.shadow.normalBias = 0.027;
  torch.shadow.bias = -0.0006;
  let hand = group(0.29, -0.21, -0.51, cam);
  obj(0, 0, 0, 0.047, 0.38, 0.047, 2, 0x525455, hand, cyl, pi / 2);
  for (let j = 0; j < 6; j++)
    obj(
      0,
      0,
      -0.175 + j * 0.011,
      0.069,
      0.007,
      0.069,
      2,
      0x888888,
      hand,
      cyl,
      pi / 2,
    );
  attachProp(hand, "flashlight", 0.38, -1);
  obj(0, -0.071, 0.045, 0.058, 0.072, 0.18, 4, 0x2b2420, hand, sphere, -0.47);
  for (let j = 0; j < 4; j++)
    obj(
      -0.035,
      -0.016,
      -0.05 + j * 0.028,
      0.024,
      0.044,
      0.016,
      4,
      0x322923,
      hand,
      sphere,
      0.13,
    );
  hand.traverse((o) => {
    o.castShadow = false;
  });
  let particles = new T.BufferGeometry();
  particles.setAttribute(
    "position",
    new T.Float32BufferAttribute(
      Array.from({ length: 3000 }, (_, i) =>
        i % 3 === 0 ? R() * 4 - 2 : i % 3 === 1 ? R() * 3.4 : -R() * 44,
      ),
      3,
    ),
  );
  let dust = new T.Points(
    particles,
    new T.PointsMaterial({
      size: 0.012,
      transparent: true,
      opacity: 0.32,
      depthWrite: false,
    }),
  );
  scene.add(dust);
  let steam = group(-1.52, 2, -5),
    sparks = group(1.55, 3, -5);
  let cv = document.createElement("canvas");
  cv.width = cv.height = 64;
  let cx = cv.getContext("2d"),
    grad = cx.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, "#fff");
  grad.addColorStop(1, "transparent");
  cx.fillStyle = grad;
  cx.fillRect(0, 0, 64, 64);
  let halo = new T.CanvasTexture(cv);
  const motes = [];
  for (let i = 0; i < 160; i++) {
    const z = 0.65 + R() * 5,
      angle = R() * 2 * pi,
      radius = 0.24 * z * Math.sqrt(R());
    motes.push(Math.cos(angle) * radius, Math.sin(angle) * radius, -z);
  }
  const grit = new T.Points(
    new T.BufferGeometry().setAttribute(
      "position",
      new T.Float32BufferAttribute(motes, 3),
    ),
    new T.PointsMaterial({
      map: halo,
      transparent: true,
      depthWrite: false,
      size: 0.015,
      opacity: 0.54,
      color: 0xffe3bc,
    }),
  );
  beam.add(grit);
  let lagYaw, lagPitch;
  dust.material.map = halo;
  dust.material.size = 0.032;
  for (let i = 0; i < 15; i++) {
    const cloud = new T.Sprite(
      new T.SpriteMaterial({
        map: halo,
        color: 0x779aa6,
        transparent: true,
        opacity: 0.12,
        depthWrite: false,
      }),
    );
    cloud.scale.set(5, 0.75 + (i % 3) * 0.4, 1);
    scene.add(cloud);
    ticks.push((t) => {
      cloud.position.set(
        Math.sin(i * 4 + t * 0.22),
        0.26 + 0.2 * Math.sin(i + t * 0.4),
        -i * 3,
      );
    });
  }
  for (let j = 0; j < 16; j++) {
    let cloud = new T.Sprite(
      new T.SpriteMaterial({
        map: halo,
        opacity: 0.064,
        transparent: true,
        depthWrite: false,
      }),
    );
    steam.add(cloud);
    let spark = obj(0, 0, 0, 0.007, 0.061, 0.007, 5, 0xffb64c, sparks),
      drop = obj(0, 0, 0, 0.005, 0.078, 0.005, 5, 0x9eafb5, scene);
    ticks.push((t) => {
      let a = (t * 0.49 + j / 16) % 1;
      cloud.position.set(0.28 * Math.sin(a * 4), a * 1.35, 0);
      cloud.scale.setScalar(a * 1.42);
      cloud.material.opacity = 0.12 * (1 - a);
      let b = (t + j * 0.036) % 6;
      spark.visible = b < 0.73;
      spark.position.set(-b * (j % 6) * 0.49, -4.91 * b * b, Math.sin(j) * b);
      drop.position.set(
        -1.4,
        3.34 - 4.9 * ((t + j * 0.34) % 0.82) ** 2,
        -j * 2.76,
      );
    });
  }
  let can = obj(0, 0, 0, 0.12, 0.37, 0.12, 2, 0xffffff, scene, cyl),
    vy = 0;
  can.visible = false;
  const spans = [];
  for (let o of scene.children) {
    if (o.isInstancedMesh) {
      o.computeBoundingBox();
      spans.push([o, o.boundingBox.min.z, o.boundingBox.max.z]);
    } else if ((o.isGroup || o.isMesh) && o !== can)
      spans.push([o, o.position.z - 2, o.position.z + 2]);
  }
  function tick(t, dt, p, mob, event, lit, reach, blink) {
    for (let [o, a, b] of spans) {
      if (o.userData.taken) continue;
      let dz = Math.abs(o.position.z - p.z);
      o.visible =
        b > p.z - 24 &&
        a < p.z + 24 &&
        (o.isInstancedMesh ||
          Math.abs(o.position.x) < 2.5 ||
          (dz < 5 && Math.abs(o.position.x - p.x) < 9));
    }
    let f = blink ? 0.045 : 0.93 + 0.07 * Math.sin(13 * t);
    intensity.value = f;
    for (let fn of ticks) fn(t);
    for (let l of lights) l.material.color.setRGB(0.77 * f, f, f);
    dust.position.x = 0.21 * Math.sin(t * 0.3);
    dust.position.y = 0.11 * Math.cos(0.36 * t);
    let z = Math.min(-2, Math.max(-92, Math.round((p.z + 2) / 6) * 6 - 2));
    cold.position.set(Math.abs(p.x) > 3 ? p.x : 0, floor(z) + 2.98, z);
    cold.intensity = f * 6.2;
    next.position.set(0, floor(z - 7) + 2.88, z - 7);
    next.intensity = f * 6.8;
    red.position.set(1.86, 2, Math.min(-4, Math.round((p.z + 4) / 9) * 9 - 4));
    red.intensity = 6 + 2 * Math.sin(t * 2);
    fill.position.copy(cam.position);
    ambient.intensity = p.power ? 0.307 : 0.13;
    lever.rotation.z = p.power ? 0 : pi;
    torch.visible = lit;
    beam.visible = lit && torch.castShadow;
    grit.rotation.z = 0.09 * t;
    grit.position.y = 0.075 * Math.sin(t * 0.49);
    const yaw = cam.rotation.y,
      pitch = cam.rotation.x;
    lagYaw = T.MathUtils.damp(lagYaw ?? yaw, yaw, 12, dt);
    lagPitch = T.MathUtils.damp(lagPitch ?? pitch, pitch, 13, dt);
    const dx = T.MathUtils.clamp(yaw - lagYaw, -0.16, 0.16);
    const dy = T.MathUtils.clamp(lagPitch - pitch, -0.12, 0.12);
    torch.target.position.set(6 * dx, 6 * dy, -6);
    beam.rotation.set(dy, -dx, 0);
    hand.position.x = Math.min(0.29, cam.aspect * 0.28) + 0.23 * dx;
    hand.rotation.z = dx * 0.26;
    hand.position.y = T.MathUtils.damp(
      hand.position.y,
      (lit ? -0.217 : -0.46) +
        0.08 * reach +
        0.005 * (p.speed || 0) * Math.sin(t * 10),
      12,
      dt,
    );
    hand.position.z = -0.51 - reach * 0.22;
    hand.quaternion.setFromUnitVectors(
      new T.Vector3(0, 0, -1),
      torch.target.position.clone().sub(hand.position).normalize(),
    );
    if (event) {
      can.rotation.z = 0;
      can.position.set(
        p.x - Math.sin(p.yaw) * 1.3,
        floor(p.z) + 2,
        p.z - Math.cos(p.yaw) * 1.3,
      );
      vy = 0;
      can.visible = true;
    }
    if (can.visible) {
      vy -= 9.81 * dt;
      can.position.y += vy * dt;
      let y = floor(can.position.z) + 0.12;
      can.rotation.z = Math.min(pi / 2, can.rotation.z + 3 * dt);
      if (can.position.y < y) {
        can.position.y = y;
        vy = -vy * 0.36;
      }
    }
    for (let d of doors) {
      if (
        [p, mob].some(
          (a) => Math.abs(a.x - d.x) < 0.4 && Math.abs(a.z - d.z) < 1.1,
        )
      )
        d.open = true;
      d.slide = T.MathUtils.damp(d.slide, +d.open, 5, dt);
      d.g.position.z = d.z - 1.74 * T.MathUtils.smoothstep(d.slide, 0, 1);
    }
  }
  return {
    doors,
    items,
    torch,
    beam,
    fill,
    hand,
    cloth: mats[3],
    tick,
    ...navigation(blocks),
  };
}
export function navigation(blocks) {
  let rows = new Map();
  for (let b of blocks)
    for (
      let k = Math.floor(b.z - b.d - 2.2);
      k <= Math.ceil(b.z + b.d + 0.5);
      k++
    ) {
      if (!rows.has(k)) rows.set(k, []);
      rows.get(k).push(b);
    }
  function blocked(x, z, r = 0.24, pass = false) {
    if (
      z > 2.49 ||
      z < -106 ||
      Math.abs(x) > 14 ||
      (z < -92.7 && Math.abs(x) > (z > -101.35 ? 1.94 : 4.61))
    )
      return true;
    for (let b of rows.get(Math.floor(z)) || []) {
      if (pass && b.door) continue;
      let dx = Math.max(0, Math.abs(x - b.x) - b.w),
        dz = Math.max(0, Math.abs(z - b.z + 1.74 * (b.door?.slide || 0)) - b.d);
      if (dx * dx + dz * dz < r * r) return true;
    }
    return false;
  }
  const move = (p, x, z, r = 0.24) => {
    if (!blocked(p.x + x, p.z, r)) p.x += x;
    if (!blocked(p.x, p.z + z, r)) p.z += z;
  };
  function sight(a, b, r = 0.035) {
    let n = Math.ceil(dist(a, b) * 9);
    for (let i = 1; i < n; i++)
      if (blocked(a.x + ((b.x - a.x) * i) / n, a.z + ((b.z - a.z) * i) / n, r))
        return false;
    return true;
  }
  const W = 121,
    N = 437 * W,
    grid = new Uint8Array(N),
    prev = new Int32Array(N),
    q = new Int32Array(N),
    coord = (i) => ({ x: (i % W) / 4 - 15, z: 2.5 - Math.floor(i / W) / 4 });
  for (let i = 0; i < N; i++) {
    let p = coord(i);
    grid[i] = +!blocked(p.x, p.z, 0.225, true);
  }
  function route(a, b) {
    let start = Math.round((2.5 - a.z) * 4) * W + Math.round((a.x + 15) * 4),
      end = 1,
      best = start,
      min = Infinity;
    prev.fill(-1);
    q[0] = prev[start] = start;
    for (let i = 0; i < end; i++) {
      let j = q[i],
        d = dist(coord(j), b);
      if (d < min) {
        min = d;
        best = j;
      }
      if (d < 0.2) break;
      for (let k of [j - 1, j + 1, j - W, j + W])
        if (grid[k] && prev[k] === -1) {
          prev[k] = j;
          q[end++] = k;
        }
    }
    let path = [];
    while (best !== start) {
      path.push(coord(best));
      best = prev[best];
    }
    return path.reverse();
  }
  return { move, sight, route, blocked };
}
