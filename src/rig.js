import * as T from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

const loader = new GLTFLoader();
const props = new Map();
export function attachProp(parent, name, length, forward = 1) {
  const fallback = parent.children.slice();
  if (!props.has(name))
    props.set(
      name,
      loader
        .loadAsync(`/models/${name}.glb`)
        .then(({ scene }) => {
          const pivot = new T.Group();
          pivot.add(scene);
          pivot.updateMatrixWorld(true);
          const parts = [];
          scene.traverse((o) => {
            if (o.isMesh) parts.push(o);
          });
          if (name === "flashlight") {
            // The export has a rotated Sketchfab root. Align the tail-to-lens vector.
            const center = (i) =>
              new T.Box3()
                .setFromObject(parts[i], true)
                .getCenter(new T.Vector3());
            const axis = center(4).sub(center(1)).normalize();
            pivot.quaternion.setFromUnitVectors(axis, new T.Vector3(0, 0, 1));
          }
          pivot.updateMatrixWorld(true);
          const bounds = new T.Box3().setFromObject(pivot, true);
          const size = bounds.getSize(new T.Vector3())[
            name === "energy" ? "y" : "z"
          ];
          if (!(size > 0)) throw Error("Empty prop");
          pivot.position.copy(bounds.getCenter(new T.Vector3())).negate();
          const base = new T.Group();
          base.add(pivot);
          base.scale.setScalar(1 / size);
          return base;
        })
        .catch((err) => {
          props.delete(name);
          throw err;
        }),
    );
  props
    .get(name)
    .then((base) => {
      const obj = base.clone();
      obj.scale.multiplyScalar(length);
      if (forward < 0) obj.rotation.y = Math.PI;
      obj.traverse((o) => {
        if (o.isMesh) {
          o.castShadow = name === "energy";
          o.receiveShadow = true;
        }
      });
      parent.add(obj);
      fallback.forEach((o) => (o.visible = false));
    })
    .catch((err) => console.warn(name, err));
}
const { sin, cos } = Math;
const { damp, smoothstep } = T.MathUtils;

// Bake the two rigid exports in metres. Relative morphs also affect the shadow pass.
function morph(mesh, enemy) {
  const g = mesh.geometry,
    pos = g.attributes.position;
  const step = new Float32Array(pos.count * 3),
    reach = step.slice();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      y = pos.getY(i),
      side = Math.sign(x);
    const limb = smoothstep(Math.abs(x), 0.155, 0.265);
    if (enemy) {
      const arm = limb * (1 - smoothstep(y, 1.36, 1.55));
      step[i * 3 + 2] =
        side * (arm * 0.09 + 0.055 * (1 - smoothstep(y, 0, 1.1)));
      reach[i * 3] = -x * arm * 0.22;
      reach[i * 3 + 1] = arm * 0.39;
      reach[i * 3 + 2] = arm * 0.39;
    } else {
      const leg =
        (1 - smoothstep(y, 0.04, 0.88)) * T.MathUtils.clamp(x * 22, -1, 1);
      const arm =
        (mesh.material.name.includes("Maraarm")
          ? 1
          : smoothstep(Math.abs(x), 0.165, 0.207)) *
        (1 - smoothstep(y, 0.83, 1.28));
      step[i * 3 + 2] = leg * 0.34 - (side > 0 ? arm * 0.21 : 0);
      reach[i * 3 + 1] = Math.abs(leg) * 0.066;
      if (side < 0) {
        pos.setY(i, y + arm * 0.17);
        pos.setZ(i, pos.getZ(i) + arm * 0.18);
      }
    }
  }
  pos.needsUpdate = true;
  g.morphTargetsRelative = true;
  g.morphAttributes.position = [step, reach].map(
    (v) => new T.BufferAttribute(v, 3),
  );
  mesh.updateMorphTargets();
}

function flashlight(parent) {
  const lamp = new T.Group();
  parent.add(lamp);
  const lens = new T.MeshBasicMaterial();
  for (const [radius, length, z, material] of [
    [0.033, 0.23, 0, 0x29292a],
    [0.052, 0.075, 0.096, 0x35393c],
    [0.044, 0.005, 0.136, lens],
  ]) {
    const part = new T.Mesh(
      new T.CylinderGeometry(radius, radius, length, 16),
      material === lens
        ? lens
        : new T.MeshStandardMaterial({ color: material, metalness: 0.5 }),
    );
    part.rotation.x = Math.PI / 2;
    part.position.z = z;
    lamp.add(part);
  }
  attachProp(lamp, "flashlight", 0.26);
  const spot = new T.SpotLight(0xffebc4, 0, 13, 0.37, 0.67, 1.6);
  spot.position.z = 0.14;
  spot.target.position.z = 5;
  lamp.add(spot, spot.target);
  return (x, y, z, on, pitch) => {
    lamp.rotation.x = -pitch;
    lamp.position.set(x, y, z);
    spot.intensity = on ? 24 : 0;
    lens.color.setHex(on ? 0xfff8de : 0x343536);
  };
}

export function actor(parent, cloth, enemy = true, hero = "male") {
  const name = enemy ? "monster" : hero === "female" ? "female" : "male";
  const root = new T.Group(),
    body = new T.Group();
  parent.add(root);
  root.add(body);
  const lamp = enemy ? null : flashlight(body);
  const meshes = [],
    bones = {},
    actions = {};
  let mixer,
    current,
    model,
    t = 0,
    phase = 0,
    weight = 0,
    attack = 0,
    disposed = false;
  const placeholder = new T.Group();
  for (const [y, r, h] of [
    [1.65, 0.14, 0.34],
    [0.79, 0.24, 1.48],
  ]) {
    const piece = new T.Mesh(
      new T.CapsuleGeometry(r, h - 2 * r),
      new T.MeshStandardMaterial({ color: enemy ? 0x242328 : 0x676853 }),
    );
    piece.position.y = y;
    piece.castShadow = true;
    placeholder.add(piece);
  }
  body.add(placeholder);
  const ready = loader
    .loadAsync(`/models/${name}.glb`)
    .then(({ scene, animations }) => {
      if (disposed) return;
      scene.updateMatrixWorld(true);
      const bounds = new T.Box3();
      scene.traverse((o) => {
        if (o.isBone) bones[o.name.split("_")[0]] = o;
        if (!o.isMesh) return;
        const box = new T.Box3().setFromObject(o, true);
        // The female export includes five detached, millimetre-sized accessories.
        if (name === "female" && box.min.x > 1) {
          o.visible = false;
          return;
        }
        bounds.union(box);
        meshes.push(o);
        o.castShadow = o.receiveShadow = true;
        if (o.isSkinnedMesh) o.frustumCulled = false;
        if (enemy && cloth?.color?.getHex() === 0x0b1618)
          o.material.color.setHex(0x13242a);
      });
      const center = bounds.getCenter(new T.Vector3());
      center.y = bounds.min.y;
      const scale =
        (enemy ? 1.85 : name === "male" ? 1.81 : 1.72) /
        (bounds.max.y - bounds.min.y);
      if (
        !animations.length &&
        !bones.Hips &&
        !meshes.some((m) => m.isSkinnedMesh)
      ) {
        for (const m of meshes) {
          m.geometry
            .applyMatrix4(m.matrixWorld)
            .translate(-center.x, -center.y, -center.z)
            .scale(scale, scale, scale);
          m.position.setScalar(0);
          m.quaternion.identity();
          m.scale.setScalar(1);
          m.updateMatrix();
          morph(m, enemy);
          body.add(m);
        }
      } else {
        const fit = new T.Group();
        fit.scale.setScalar(scale);
        fit.position.copy(center).multiplyScalar(-scale);
        fit.add(scene);
        body.add(fit);
      }
      placeholder.visible = false;
      mixer = new T.AnimationMixer(body);
      if (
        enemy &&
        !animations.length &&
        meshes.every((m) => m.morphTargetInfluences)
      ) {
        for (const [state, duration, stride, lunge] of [
          ["idle", 2.8, 0.04, 0.025],
          ["walk", 0.91, 0.54, 0.05],
          ["run", 0.52, 1, 0.22],
          ["attack", 0.54, 0.23, 1],
        ]) {
          const times = [0, 0.25, 0.5, 0.75, 1].map((v) => v * duration);
          const tracks = meshes.flatMap((m) => [
            new T.NumberKeyframeTrack(
              `${m.uuid}.morphTargetInfluences[0]`,
              times,
              [0, stride, 0, -stride, 0],
            ),
            new T.NumberKeyframeTrack(
              `${m.uuid}.morphTargetInfluences[1]`,
              times,
              [0, lunge, lunge * 0.95, lunge * 0.73, 0],
            ),
          ]);
          animations.push(new T.AnimationClip(state, duration, tracks));
        }
      }
      for (const [key, re] of Object.entries({
        idle: /idle|stand/i,
        walk: /walk|patrol/i,
        run: /run|chase|sprint/i,
        attack: /attack|grab|hit/i,
      })) {
        const clip = animations.find((c) => re.test(c.name));
        if (clip) actions[key] = mixer.clipAction(clip);
      }
      for (const b of Object.values(bones))
        b.userData.rest = b.quaternion.clone();
      model = scene;
    })
    .catch((e) => console.error("GLB", name, e));
  const wrist = new T.Vector3();
  const axis = new T.Vector3(),
    inverse = new T.Quaternion(),
    rotation = new T.Quaternion();
  function bend(b, x, z = 0) {
    if (!b) return;
    b.parent
      .getWorldQuaternion(inverse)
      .invert()
      .multiply(body.getWorldQuaternion(rotation));
    b.quaternion.copy(b.userData.rest);
    for (const [a, v] of [
      [x, [1, 0, 0]],
      [z, [0, 0, 1]],
    ])
      if (a) {
        axis.set(...v).applyQuaternion(inverse);
        b.quaternion.premultiply(rotation.setFromAxisAngle(axis, a));
      }
  }
  function update(
    dt,
    speed = 0,
    crouch = false,
    strike = false,
    lit = false,
    pitch = 0,
    gait,
  ) {
    if (!model) {
      lamp?.(-0.22, 1, 0.25, lit, pitch);
      return;
    }
    const state = strike
      ? "attack"
      : speed > 2.6
        ? "run"
        : speed > 0.1
          ? "walk"
          : "idle";
    const next = actions[state] || (state === "run" ? actions.walk : null);
    if (current !== next) {
      current?.fadeOut(0.14);
      next?.reset().fadeIn(0.14).play();
      current = next;
    }
    mixer.update(dt);
    t += dt;
    phase = gait ?? phase + dt * (speed > 3 ? 12 : 7);
    weight = damp(
      weight,
      Math.min(1, speed / 3 + (speed > 0.1 ? 0.26 : 0)),
      11,
      dt,
    );
    attack = damp(attack, +strike, 14, dt);
    const stride = sin(phase) * weight,
      jerk = enemy
        ? attack * 0.65 + 0.18 * Math.pow(Math.max(0, sin(3.2 * t)), 12)
        : 0;
    body.scale.y = damp(body.scale.y, crouch ? 0.69 : 1, 10, dt);
    body.position.y = 0.032 * Math.abs(stride) + 0.006 * sin(2 * t);
    body.rotation.set(
      0.035 * weight + 0.012 * sin(2 * t),
      0.045 * stride + jerk * 0.11 * sin(t * 37),
      0.022 * stride + jerk * 0.065 * cos(t * 54),
    );
    if (!current) {
      for (const m of meshes)
        if (m.morphTargetInfluences) {
          m.morphTargetInfluences[0] = stride;
          m.morphTargetInfluences[1] = enemy
            ? attack * (0.91 + 0.09 * sin(32 * t))
            : Math.abs(stride);
        }
      for (const side of ["Right", "Left"]) {
        const sign = side === "Right" ? -1 : 1;
        bend(bones[side + "UpLeg"], -sign * 0.48 * stride);
        bend(bones[side + "Leg"], Math.max(0, sign * stride) * 0.58);
        bend(
          bones[side + "Arm"],
          sign < 0 ? -0.24 : 0.37 * stride,
          -sign * 0.39,
        );
        bend(bones[side + "ForeArm"], sign < 0 ? -1.04 : -0.12);
      }
    }
    if (lamp) {
      if (bones.RightHand)
        body.worldToLocal(bones.RightHand.getWorldPosition(wrist));
      else wrist.set(-0.203, 0.969, 0.23);
      lamp(wrist.x, wrist.y, wrist.z + 0.045, lit, pitch);
    }
  }
  return {
    root,
    update,
    ready,
    dispose() {
      disposed = true;
      mixer?.stopAllAction();
      for (const m of meshes) m.skeleton?.dispose();
    },
  };
}
