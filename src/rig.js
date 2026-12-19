import * as T from "three";
const pi = Math.PI;
export function actor(parent, cloth, enemy = true) {
  const root = new T.Group();
  parent.add(root);
  function joint(p, x, y, z) {
    let b = new T.Bone();
    b.position.set(x, y, z);
    p.add(b);
    return b;
  }
  const pelvis = joint(root, 0, 0.94, 0),
    spine = joint(pelvis, 0, 0, 0),
    head = joint(spine, 0, 0.76, 0.068),
    arms = [],
    legs = [],
    digits = [],
    hair = [];
  const skin = new T.MeshStandardMaterial({
      color: enemy ? 0xb2a297 : 0x9d7662,
    }),
    black = new T.MeshStandardMaterial({ color: 0x100c0b }),
    lip = new T.MeshStandardMaterial({ color: 0x451719 }),
    dress = cloth.clone();
  if (!enemy) dress.color.set(0x344349);
  function part(p, g, m, x = 0, y = 0, z = 0) {
    let obj = new T.Mesh(g, m);
    obj.position.set(x, y, z);
    p.add(obj);
    obj.castShadow = true;
    return obj;
  }
  const sphere = new T.SphereGeometry(1, 16, 14);
  function oval(p, m, x, y, z, w, h, d) {
    let o = part(p, sphere, m, x, y, z);
    o.scale.set(w, h, d);
    return o;
  }
  function form(p, m, profile, d, fold = 0) {
    let g = new T.LatheGeometry(
        profile.map(([r, y]) => new T.Vector2(r, y)),
        40,
      ),
      a = g.attributes.position;
    for (let i = 0; i < a.count; i++) {
      let x = a.getX(i),
        z = a.getZ(i),
        y = a.getY(i),
        k = 1 + fold * Math.sin(12 * Math.atan2(x, z) + y * 3);
      a.setXYZ(i, x * k, y, z * d * k);
    }
    g.computeVertexNormals();
    return part(p, g, m);
  }
  form(
    spine,
    dress,
    [
      [0.19, -0.08],
      [0.177, 0.07],
      [0.144, 0.22],
      [0.2, 0.39],
      [0.23, 0.5],
      [0.24, 0.54],
      [0.19, 0.57],
      [0.08, 0.6],
    ],
    0.77,
    0.048,
  );
  const skirt = form(
    pelvis,
    dress,
    enemy
      ? [
          [0.315, -0.63],
          [0.29, -0.46],
          [0.24, -0.3],
          [0.186, 0],
          [0.16, 0.13],
        ]
      : [
          [0.19, -0.08],
          [0.185, 0.03],
          [0.156, 0.12],
        ],
    0.79,
    0.105,
  );
  oval(spine, skin, 0, 0.64, 0.03, 0.066, 0.14, 0.072);
  form(
    head,
    skin,
    [
      [0, -0.164],
      [0.066, -0.143],
      [0.098, -0.08],
      [0.12, -0.013],
      [0.126, 0.067],
      [0.113, 0.12],
      [0.072, 0.154],
      [0, 0.165],
    ],
    1.08,
  );
  oval(head, skin, 0, -0.016, 0.13, 0.018, 0.037, 0.022);
  const jaw = oval(
    head,
    enemy ? lip : black,
    0,
    -0.091,
    0.105,
    0.047,
    0.025,
    0.016,
  );
  oval(jaw, black, 0, 0, 0.48, 0.85, 0.86, 0.76);
  oval(head, black, 0, 0.09, -0.026, 0.145, 0.107, 0.155);
  for (let s of [-1, 1]) {
    oval(head, black, s * 0.052, 0.01, 0.118, 0.042, 0.025, 0.016).rotation.z =
      s * 0.21;
    if (enemy)
      for (let k = 0; k < 3; k++)
        oval(
          head,
          lip,
          s * (0.045 + k * 0.012),
          -0.035,
          0.115 - k * 0.006,
          0.004,
          0.056 - k * 0.006,
          0.005,
        ).rotation.z = -s * 0.2;
    let thigh = joint(pelvis, 0.095 * s, 0, 0),
      shin = joint(thigh, 0, -0.44, 0),
      arm = joint(spine, 0.219 * s, 0.512, 0),
      fore = joint(arm, 0, -0.332, 0),
      hand = joint(fore, 0, -0.31, 0);
    legs.push([thigh, shin]);
    arms.push([arm, fore, hand]);
    form(
      thigh,
      enemy ? skin : black,
      [
        [0.065, -0.48],
        [0.068, -0.36],
        [0.095, -0.18],
        [0.1, 0.025],
      ],
      0.97,
    );
    form(
      shin,
      enemy ? skin : black,
      [
        [0.041, -0.44],
        [0.045, -0.32],
        [0.074, -0.14],
        [0.067, 0.02],
      ],
      1.12,
    );
    oval(shin, black, 0, -0.44, 0.047, 0.063, 0.061, 0.134);
    form(
      arm,
      dress,
      [
        [0.064, -0.36],
        [0.074, -0.28],
        [0.073, -0.12],
        [0.079, -0.03],
        [0.058, 0.038],
        [0, 0.054],
      ],
      1,
      0.07,
    );
    form(
      fore,
      skin,
      [
        [0.037, -0.32],
        [0.045, -0.19],
        [0.061, -0.06],
        [0.055, 0.02],
      ],
      1.08,
    );
    oval(hand, skin, 0, -0.05, 0, 0.032, 0.076, 0.052);
    for (let k = -2; k <= 2; k++) {
      let finger = joint(hand, 0, -0.091, k * 0.019);
      digits.push(finger);
      finger.rotation.x = k * 0.12;
      oval(
        finger,
        skin,
        0,
        -0.05,
        0,
        0.01,
        (enemy ? 0.105 : 0.064) - Math.abs(k) * 0.012,
        0.011,
      );
    }
  }
  if (enemy)
    for (let i = 0; i < 34; i++) {
      let a = i * 2.4,
        x = Math.sin(a),
        z = Math.cos(a),
        len = 0.36 + (i % 7) * 0.052;
      let curve = new T.CatmullRomCurve3(
        [
          [0, 0.175, 0],
          [x * 0.13, 0.134, z * 0.13],
          [x * 0.153, -0.044, z * 0.168],
          [x * 0.184, -0.21, z * 0.18 + 0.04],
          [x * 0.19, -len, z * 0.14 + 0.075],
        ].map((v) => new T.Vector3(...v)),
      );
      let lock = part(
        head,
        new T.TubeGeometry(curve, 12, 0.012 + (i % 4) * 0.004, 5),
        black,
      );
      lock.scale.z = 0.97;
      hair.push(lock);
    }
  let mixer = new T.AnimationMixer(root),
    tracks = [];
  legs.forEach(([thigh, shin], i) => {
    thigh.name = "hip" + i;
    shin.name = "knee" + i;
    const times = [0, 0.25, 0.5, 0.75, 1];
    tracks.push(
      new T.NumberKeyframeTrack(
        thigh.name + ".rotation[x]",
        times,
        [0, -0.54, 0, 0.54, 0].map((v) => (i ? v : -v)),
      ),
      new T.NumberKeyframeTrack(
        shin.name + ".rotation[x]",
        times,
        i ? [0.8, 0.19, 0.05, 0.1, 0.8] : [0.05, 0.1, 0.8, 0.19, 0.05],
      ),
    );
  });
  let stride = mixer
      .clipAction(new T.AnimationClip("stride", 1, tracks))
      .play(),
    t = 0,
    weight = 0,
    bend = 0,
    lunge = 0;
  return {
    root,
    update(dt, speed, crawl, attack) {
      t += dt;
      weight = T.MathUtils.damp(weight, Math.min(1, speed), 10, dt);
      bend = T.MathUtils.damp(bend, +crawl, 6, dt);
      lunge = T.MathUtils.damp(lunge, +attack, 13, dt);
      stride.setEffectiveWeight(weight);
      mixer.update(dt * (0.35 + speed * 0.54));
      let phase = stride.time * 2 * pi;
      pelvis.position.y =
        0.94 +
        Math.sin(t * 2) * 0.01 +
        Math.cos(phase * 2) * 0.031 * weight -
        bend * 0.49;
      spine.rotation.set(
        0.12 * bend + 0.96 * bend + lunge * 0.41 + 0.08 * weight,
        0.19 * weight * Math.sin(phase),
        0.04 * Math.sin(phase),
      );
      skirt.rotation.x = 0.12 * weight * Math.sin(phase) + bend * 0.65;
      head.rotation.set(
        -bend * 0.98 - 0.22 * lunge + 0.085 * Math.sin(3 * t),
        0.21 * Math.sin(2 * t),
        enemy ? 0.28 + 0.17 * Math.sin(t) + 0.14 * Math.sin(t * 32) * lunge : 0,
      );
      jaw.scale.y =
        0.014 + (enemy ? 0.024 + 0.018 * Math.sin(4 * t) + lunge * 0.044 : 0);
      hair.forEach(
        (o, i) =>
          (o.rotation.x =
            0.08 * Math.sin(t * 4 + i) - 0.28 * lunge - 0.68 * bend),
      );
      arms.forEach(([a, b, c], i) => {
        let s = i ? 1 : -1;
        a.rotation.set(
          s * weight * Math.sin(phase) * 0.56 - bend * 1.54 - lunge * 1.55,
          0,
          s * (0.15 + 0.1 * Math.sin(t * 3) + lunge * 0.22),
        );
        b.rotation.x = -0.22 - 0.19 * weight - 0.34 * bend;
        c.rotation.z = 0.24 * s * Math.sin(t * 4);
      });
      digits.forEach(
        (o, i) =>
          (o.rotation.z =
            (i < 5 ? -1 : 1) * (0.24 + 0.28 * Math.sin(t * 5 + i))),
      );
      root.scale.z = 1;
    },
  };
}
