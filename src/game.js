import { capture } from "./fatal";
import { prologue } from "./intro";
import { cinema } from "./cinema";
import * as T from "three";
import { world, notes, rooms, cardIds, dist, floor } from "./world";
import { actor } from "./rig";
import { shuffleSites, validLayout, sites } from "./layout";
import {
  audio,
  sound,
  network,
  sample,
  proximity,
  stopEffects,
} from "./services";
export { audio, network, notes, rooms, cardIds };
const { sin, cos, atan2, random: R } = Math,
  { clamp, damp } = T.MathUtils;
const labels = {
  key: "Взять карту",
  energy: "Выпить энергетик",
  battery: "Заменить батарею",
  power: "Включить питание",
  read: "Прочитать записку",
  hide: "Спрятаться",
  exit: "Панель выхода",
};
export function game(canvas, opt, data, net, ui) {
  canvas.style.opacity = "1";
  const renderer = new T.WebGLRenderer({
    canvas,
    powerPreference: "high-performance",
    antialias: false,
  });
  renderer.shadowMap.enabled = true;
  // r186+ folds PCFSoftShadowMap into PCFShadowMap with radius filtering.
  renderer.shadowMap.type =
    +T.REVISION >= 186 ? T.PCFShadowMap : T.PCFSoftShadowMap;
  const scene = new T.Scene(),
    cam = new T.PerspectiveCamera(70, 1, 0.042, 47);
  scene.add(cam);
  scene.background = new T.Color(0x070c0e);
  scene.fog = new T.FogExp2(0x070e12, 0.103);
  const layout =
    net?.layout ??
    (validLayout(data?.layout)
      ? data.layout
      : data
        ? [...cardIds, ...sites.filter((n) => !cardIds.includes(n))]
        : shuffleSites());
  const w = world(scene, cam, layout),
    { items, doors, move, sight, route } = w,
    beast = actor(scene, w.cloth),
    authority = !net || net.host,
    me = net?.me || "solo",
    others = new Map(),
    actors = new Map(),
    controller = new AbortController();
  const p = {
      x: net
        ? (net.players.indexOf(me) - (net.players.length - 1) * 0.5) * 0.57
        : 0,
      z: 1.54,
      hp: 100,
      bat: 100,
      cards: [],
      notes: [],
      taken: [],
      power: false,
      yaw: 0,
      boostUntil: 0,
      ...data,
      layout,
      ...(data && !data.layout
        ? { taken: data.cards || [], opened: data.opened?.slice(0, 16) }
        : {}),
    },
    mob = {
      x: 0,
      z: p.z < -22 ? -5 : -28,
      yaw: 0,
      speed: 0,
      crawl: false,
      attack: false,
    },
    keys = new Set();
  for (let d of doors) {
    d.open = !!p.opened?.[d.n];
    d.slide = +d.open;
  }
  let t = data?.time || 0,
    last = performance.now(),
    raf,
    paused = true,
    done = false,
    dead = false,
    hit = 0,
    duck = false,
    run = false,
    light = true,
    hidden = null,
    near = null,
    reach = 0,
    velocityX = 0,
    velocityZ = 0,
    pitch = 0,
    tx = 0,
    ty = 0,
    jx = 0,
    jy = 0,
    drag = null,
    step = 0,
    phase = 0,
    gait = 0,
    msg = "",
    until = 0,
    saveAt = t + 5,
    nextNet = 0,
    nextHud = 0,
    previous = "",
    nextEvent = t + 14,
    blink = 0,
    scare = 0,
    beat = 0,
    sob = 0,
    deathScene,
    goal = { x: 0, z: -18 },
    path = [],
    replan = 0,
    alert = 0,
    attackAt = t + 4,
    retreat = 0,
    remoteMob,
    canEvent = false,
    monsterStep = 0,
    chasing = false,
    activity = 0;
  const fx = cinema(renderer, scene, cam);
  let intro = data ? null : prologue(cam, w, beast, ui.subtitle),
    introStart = null,
    waiting = false;
  function play() {
    if (!intro) return;
    intro.end();
    intro = null;
    if (net?.host) net.send({ introEnded: true });
    last = performance.now();
    resume();
  }
  function skip() {
    if (!intro) return;
    if (authority) play();
    else {
      waiting = true;
      ui.subtitle("Ожидание напарника…");
    }
  }
  let adaptive = 1,
    slow = 0;
  function settings(o) {
    if (opt.quality !== o.quality) adaptive = 1;
    opt = o;
    let x = canvas.clientWidth || innerWidth,
      y = canvas.clientHeight || innerHeight;
    if (x < 2 || y < 2) {
      x = innerWidth;
      y = innerHeight;
    }
    renderer.setSize(
      Math.round(
        x *
          Math.min(devicePixelRatio, 1.5, Math.sqrt(2000000 / (x * y))) *
          opt.quality *
          adaptive,
      ),
      Math.round(
        y *
          Math.min(devicePixelRatio, 1.5, Math.sqrt(2000000 / (x * y))) *
          opt.quality *
          adaptive,
      ),
      false,
    );
    cam.aspect = x / y;
    cam.updateProjectionMatrix();
    w.torch.castShadow = opt.quality > 0.8 && adaptive > 0.76;
    fx.resize(opt.quality > 0.8 && adaptive > 0.65);
  }
  settings(opt);
  function say(text) {
    msg = text;
    until = t + 3.4;
  }
  function persist() {
    if (net || dead || done) return;
    ui.save({
      ...p,
      hp: Math.max(45, p.hp),
      time: t,
      opened: doors.map((d) => d.open),
    });
  }
  function updateHud() {
    let h = {
      cards: p.cards,
      boost: Math.max(0, Math.ceil(p.boostUntil - t)),
      notes: p.notes,
      hp: Math.max(0, p.hp),
      bat: Math.ceil(p.bat),
      power: p.power,
      hit: Math.round((hit + (100 - p.hp) * 0.003) * 20) / 20,
      light,
      duck,
      run,
      hidden: !!hidden,
      dead,
      time: Math.floor(t),
      msg: t < until ? msg : "",
      prompt: hidden
        ? "Выйти из шкафа"
        : near?.type === "door"
          ? near.open
            ? "Закрыть дверь"
            : "Открыть дверь"
          : labels[near?.type],
    };
    let key = JSON.stringify(h);
    if (key !== previous) {
      ui.status(h);
      previous = key;
    }
  }
  function finish(win) {
    if (done) return;
    done = true;
    stopEffects();
    updateHud();
    ui.finish(win);
  }
  function win() {
    if (authority) {
      net?.send({ won: true });
      finish(true);
    } else net.send({ escape: true });
  }
  function pause() {
    paused = true;
    if (!net) stopEffects();
    keys.clear();
    drag = null;
    tx = ty = jx = jy = 0;
    stick(null);
    persist();
  }
  function resume() {
    if (done) return;
    paused = false;
    audio(opt);
    settings(opt);
    if (!intro && !navigator.maxTouchPoints)
      try {
        canvas.requestPointerLock?.()?.catch(() => {});
      } catch {}
  }
  function stick(e) {
    let knob = document.querySelector("#knob");
    if (!knob) return;
    if (!e) {
      jx = jy = 0;
      knob.style.transform = "";
      return;
    }
    let r = e.currentTarget.getBoundingClientRect(),
      x = e.clientX - r.left - r.width / 2,
      y = e.clientY - r.top - r.width / 2,
      k = Math.max(r.width * 0.35, Math.hypot(x, y));
    jx = x / k;
    jy = y / k;
    knob.style.transform = `translate(${jx * r.width * 0.35}px,${jy * r.width * 0.35}px)`;
  }
  function spatial(a, f, end, duration, gain, type = "noise") {
    let d = dist(p, a);
    sound(
      f,
      end,
      duration,
      gain / (1 + d * 0.38),
      type,
      ((a.x - p.x) * cos(p.yaw) - (a.z - p.z) * sin(p.yaw)) / Math.max(1, d),
    );
  }
  function syncItems() {
    for (let o of items)
      if (["key", "battery", "energy"].includes(o.type)) {
        o.g.userData.taken = p.taken.includes(o.n);
        o.g.visible = !o.g.userData.taken;
      }
  }
  function apply(o, id) {
    let a = id === me ? p : others.get(id);
    if (!a || !o || dist(o, a) > 2.22) return;
    switch (o.type) {
      case "door":
        if (
          o.open &&
          [p, mob, ...others.values()].some(
            (v) => Math.abs(v.x - o.x) < 0.46 && Math.abs(v.z - o.z) < 1.12,
          )
        ) {
          if (id === me) say("Отойдите от двери");
          return;
        }
        o.open = !o.open;

        if (dist(mob, o) < 12) {
          goal = { x: o.x, z: o.z };
          alert = t + 4;
        }
        break;
      case "key":
      case "energy":
      case "battery":
        if (p.taken.includes(o.n)) return;
        p.taken.push(o.n);
        if (o.type === "key") {
          p.cards.push(o.n);
          say("Карта доступа · " + p.cards.length + " / 5");
          sound(530, 920, 0.52, 0.13);
        } else if (o.type === "energy") {
          if (id === me) drink();
          else net?.send({ drink: id });
        } else if (id === me) heal();
        else net?.send({ heal: id });
        syncItems();
        break;
      case "power":
        if (p.cards.length === 5) {
          p.power = true;
          say("Питание восстановлено");
          sound(420, 43, 1, 0.23, "triangle");
        } else say("Требуется 5 карт");
        break;
      case "read":
        if (!p.notes.includes(o.n)) p.notes.push(o.n);
        break;
    }
  }
  function drink() {
    p.boostUntil = t + 12;
    say("Адреналин · бег +35%");
    if (!sample("drink", 0.7))
      for (let i = 0; i < 3; i++)
        sound(450, 110, 0.23, 0.12, "sine", 0, i * 0.24);
  }
  function heal() {
    p.hp = Math.min(100, p.hp + 15);
    p.bat = 100;
    say("Батарея заменена · +15 здоровья");
    sound(476, 620, 0.33, 0.085);
  }
  function hide(o) {
    if (hidden) {
      hidden = null;
      return;
    }
    if (!o) {
      say("Подойдите к шкафу");
      return;
    }
    if (dist(mob, p) < 6 && sight(mob, p)) {
      say("Она видит вас!");
      return;
    }
    hidden = o;
    light = run = false;
    p.yaw = (-Math.sign(o.x) * Math.PI) / 2;
    pitch = 0;
    sound(230, 90, 0.6, 0.07, "sawtooth");
  }
  function action(k) {
    if (paused || done || dead) return;
    if (k === "KeyF" && !hidden) {
      light = !light;
      reach = 0.6;
      sound(1400, 200, 0.14, 0.08, "noise");
      if (!p.bat) say("Фонарь разряжен");
    }
    if (k === "KeyC") {
      duck = !duck;
      run = false;
    }
    if (k === "ShiftLeft") {
      run = !run;
      duck = false;
    }
    if (k === "KeyH")
      hide(
        items.find(
          (o) =>
            o.type === "hide" &&
            dist(o, p) < 1.55 &&
            (p.x - o.x) * Math.sign(o.x) > 0,
        ),
      );
    if (k !== "KeyE") return;
    if (hidden) return hide();
    if (!near) return;
    let o = near;
    reach = 1;
    if (o.type === "hide") return hide(o);
    if (o.type === "exit") {
      if (!p.power) say("Нет питания");
      else if (![7, 13].every((i) => p.notes.includes(i)))
        say("Найдите карту пациента и бирку");
      else ui.keypad();
      return;
    }
    if (authority) apply(o, me);
    else net.send({ use: items.indexOf(o) });
    if (o.type === "read") {
      updateHud();
      ui.read(o.n);
    }
    near = null;
    persist();
  }
  function on(obj, event, fn) {
    obj.addEventListener(event, fn, { signal: controller.signal });
  }
  on(window, "resize", () => settings(opt));
  on(window, "keydown", (e) => {
    if (paused || dead || done || e.repeat) return;
    if (intro) {
      if (e.code === "Space") {
        e.preventDefault();
        skip();
      }
      return;
    }
    keys.add(e.code);
    if (e.code === "Escape" || e.code === "KeyP") ui.pause();
    else if (!e.code.startsWith("Shift")) action(e.code);
  });
  on(window, "keyup", (e) => keys.delete(e.code));
  on(window, "blur", () => {
    if (!intro && !paused && !done && !dead) ui.pause();
  });
  on(document, "pointerlockchange", () => {
    if (!intro && !document.pointerLockElement && !paused && !done && !dead)
      ui.pause();
  });
  on(canvas, "pointerdown", (e) => {
    if (dead || paused || intro) return;
    if (!navigator.maxTouchPoints && !document.pointerLockElement)
      canvas.requestPointerLock?.()?.catch(() => {});
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
    canvas.setPointerCapture(e.pointerId);
  });
  on(window, "pointermove", (e) => {
    if (dead || paused || hidden || intro) return;
    let locked = document.pointerLockElement === canvas;
    if (!locked && drag?.id !== e.pointerId) return;
    let k =
      opt.sensitivity *
      0.01 *
      (e.pointerType === "touch" ? 3 / Math.min(innerWidth, 850) : 0.00255);
    tx -= (locked ? e.movementX : e.clientX - drag.x) * k;
    ty -= (locked ? e.movementY : e.clientY - drag.y) * k;
    if (drag && drag.id === e.pointerId) {
      drag.x = e.clientX;
      drag.y = e.clientY;
    }
  });
  for (let type of ["pointerup", "pointercancel"])
    on(window, type, (e) => {
      if (drag?.id === e.pointerId) drag = null;
    });
  function focus() {
    near = null;
    let best = 3.7;
    for (let o of items) {
      let d = dist(o, p);
      if (
        d > 1.94 ||
        (o.g && !o.g.visible) ||
        (o.type === "power" && p.power) ||
        (o.type === "hide" && (p.x - o.x) * Math.sign(o.x) < 0) ||
        (o.type === "door" && Math.abs(o.z - p.z) > 1.38)
      )
        continue;
      let dot =
          (-(o.x - p.x) * sin(p.yaw) - (o.z - p.z) * cos(p.yaw)) /
          Math.max(0.01, d),
        score = d + 1.73 * (1 - dot);
      if (score < best && (dot > 0.44 || d < 0.5)) {
        near = o;
        best = score;
      }
    }
  }
  function player(dt) {
    let f = 1 - Math.exp(-34 * dt);
    p.yaw += f * tx;
    pitch = clamp(pitch + ty * f, -1.35, 1.35);
    tx *= 1 - f;
    ty *= 1 - f;
    let s = sin(p.yaw),
      c = cos(p.yaw),
      has = (a, b) => +(keys.has(a) || keys.has(b)),
      x = has("KeyD", "ArrowRight") - has("KeyA", "ArrowLeft") + jx,
      z = has("KeyS", "ArrowDown") - has("KeyW", "ArrowUp") + jy,
      l = Math.hypot(x, z),
      fast = (run || keys.has("ShiftLeft") || keys.has("ShiftRight")) && !duck,
      scale =
        (fast ? 4.78 * (p.boostUntil > t ? 1.35 : 1) : duck ? 1.22 : 2.44) /
        Math.max(1, l);
    const fov = t < p.boostUntil ? 77 : 70;
    if (cam.fov !== fov) {
      cam.fov =
        Math.abs(cam.fov - fov) < 0.01 ? fov : damp(cam.fov, fov, 5, dt);
      cam.updateProjectionMatrix();
    }
    velocityX = damp(velocityX, (x * c + z * s) * scale, 11, dt);
    velocityZ = damp(velocityZ, (z * c - x * s) * scale, 11, dt);
    let a = { x: p.x, z: p.z };
    if (!hidden && !paused) move(p, velocityX * dt, velocityZ * dt);
    let delta = dist(a, p);
    activity = delta / Math.max(0.001, dt);
    step += delta;
    gait = (gait + delta * (fast ? 2.52 : 2.87)) % (2 * Math.PI);
    phase += delta * (fast ? 4.5 : 5.9);
    const steps = sample("footsteps", 0, true);
    if (steps) {
      steps.gain.gain.setTargetAtTime(
        activity < 0.18 ? 0 : duck ? 0.08 : fast ? 0.48 : 0.29,
        steps.source.context.currentTime,
        0.045,
      );
      steps.source.playbackRate.value = fast ? 1.42 : duck ? 0.8 : 1;
    }
    if (step > (fast ? 1.26 : 0.88)) {
      step = 0;
      if (!steps) sound(104, 39, 0.32, duck ? 0.042 : fast ? 0.28 : 0.155);
      if (!steps) sound(700, 145, 0.28, 0.06, "noise");
    }
    if (light && !hidden) p.bat = Math.max(0, p.bat - dt * 0.35);
    p.beam = light && p.bat > 0 && !hidden && t > blink;
    p.hidden = !!hidden;
    p.duck = duck;
    p.speed = activity;
    let breath = sin(t * (fast && activity > 1 ? 4 : 1.88)),
      sway = sin(phase * 0.5) * activity * 0.008;
    cam.position.x = hidden
      ? hidden.x + Math.sign(hidden.x) * 0.18
      : p.x + c * sway;
    cam.position.z = hidden ? hidden.z : p.z - s * sway;
    cam.position.y = damp(
      cam.position.y,
      floor(p.z) +
        (duck ? 1.01 : 1.64) +
        breath * 0.012 +
        sin(phase) * activity * 0.014,
      15,
      dt,
    );
    cam.rotation.set(
      pitch + breath * 0.003 + hit * (R() - 0.5) * 0.123,
      p.yaw + 0.13 * sway,
      sway * 0.47 + hit * 0.13,
      "YXZ",
    );
    hit = Math.max(0, hit - dt * 1.7);
    reach = Math.max(0, reach - dt * 2.3);
    focus();
  }
  function shock() {
    scare = t + 0.37;
    hit = 0.82;
    for (let j = 0; j < 4; j++)
      sound(350 + R() * 630, 90 + R() * 230, 1.21, 0.061, "sawtooth");
    sound(3400, 90, 1.3, 0.36, "noise");
  }
  function fatal() {
    if (dead || done) return;
    dead = true;
    stopEffects();
    sample("screamer", 0.68);
    paused = false;
    keys.clear();
    drag = null;
    ui.capture();
    updateHud();
    for (const a of actors.values()) a.root.visible = false;
    deathScene = capture(cam, beast, w, p, mob, fx, canvas);
  }
  function hurt() {
    p.hp -= 34;
    hit = 1;
    sound(850, 51, 0.67, 0.38, "noise");
    if (p.hp <= 0) {
      fatal();
      net?.send({ lost: true });
    }
  }
  function hunt(dt) {
    let target = null,
      min = Infinity,
      victim = null;
    for (let [id, a] of [[me, p], ...others]) {
      if (a.hidden) continue;
      let d = dist(a, mob);
      if (d >= min || d > 18) continue;
      let clear = sight(mob, a);
      if (
        (clear && d < (a.beam ? 15 : a.duck ? 3 : 8)) ||
        (a.speed > 3 && d < 13) ||
        (clear && alert > t && d < 12)
      ) {
        target = a;
        victim = id;
        min = d;
      }
    }
    if (t > retreat) {
      if (target) {
        goal = { x: target.x, z: target.z };
        alert = t + 3.6;
      } else if (dist(goal, mob) < 0.63 || (!path.length && t > replan + 0.6)) {
        let n = Math.floor(R() * 16);
        goal =
          R() < 0.53
            ? { x: 0, z: clamp(p.z + R() * 20 - 10, -103, 1) }
            : { x: R() < 0.5 ? -5 : 5, z: -6 * n };
        replan = 0;
      }
    }
    chasing = t < alert && t > retreat;
    mob.crawl = !chasing && sin(t * 0.33) > 0.54;
    mob.attack = min < 1.31 && t > attackAt - 0.36 && t > retreat;
    if (min < 1.03 && t > attackAt && sight(mob, target)) {
      if (victim === me) hurt();
      else net.send({ hurt: victim });
      attackAt = t + 4;
      alert = 0;
      retreat = t + 3;
      goal = { x: 0, z: clamp(mob.z + (mob.z > target.z ? 8 : -8), -104, 1) };
      replan = 0;
    }
    let dest;
    if (sight(mob, goal, 0.21)) dest = goal;
    else {
      if (t > replan) {
        path = route(mob, goal);
        replan = t + (chasing ? 0.37 : 1.1);
      }
      while (path.length && dist(path[0], mob) < 0.09) path.shift();
      dest = path[0];
    }
    mob.speed = 0;
    if (!dest) return;
    for (let d of doors)
      if (!d.open && dist(d, mob) < 1 && Math.abs(dest.z - d.z) < 0.88) {
        d.open = true;
      }
    let len = dist(dest, mob);
    if (len < 0.04) return;
    let rate = chasing
        ? 2.83 + 0.11 * p.cards.length + (sin(t * 2.1) > 0.93 ? 1.28 : 0)
        : t < retreat
          ? 2.6
          : 1.05,
      ratio = Math.min(1, (dt * rate) / len),
      angle = atan2(dest.x - mob.x, dest.z - mob.z) - mob.yaw;
    mob.yaw += atan2(sin(angle), cos(angle)) * Math.min(1, dt * 10);
    let old = { ...mob };
    move(mob, (dest.x - mob.x) * ratio, (dest.z - mob.z) * ratio, 0.19);
    mob.speed = dist(old, mob) / Math.max(dt, 0.001);
  }
  function event(n) {
    if (n === 0) {
      blink = t + 1.66;
      sound(1200, 52, 0.49, 0.21, "noise");
    } else if (n === 1) {
      canEvent = true;
      sound(1320, 790, 1.13, 0.16, "triangle", 0.36, 0.58);
    } else if (n === 2 && t > 65) shock();
    else
      for (let j = 0; j < 4; j++)
        sound(145, 49, 0.43, 0.18, "sine", -0.76, 0.38 * j);
  }
  function smooth(a, b, dt) {
    if (!b) return;
    for (let k of ["x", "z", "yaw"]) a[k] = damp(a[k], b[k], 15, dt);
    for (let k of ["speed", "crawl", "attack"]) a[k] = b[k];
  }
  if (net)
    net.ondata = (m, id) => {
      if (done || dead) return;
      if (!authority && intro && (m.introEnded || m.state)) play();
      if (m.lost && !dead) {
        fatal();
        if (authority) net.send({ lost: true });
        return;
      }
      if (authority) {
        if (
          m.pose &&
          Number.isFinite(m.pose.x + m.pose.z + m.pose.yaw) &&
          Math.abs(m.pose.x) < 15 &&
          m.pose.z >= -106 &&
          m.pose.z <= 2.5
        )
          others.set(id, m.pose);
        if (Number.isInteger(m.use)) apply(items[m.use], id);
        if (
          m.escape &&
          p.power &&
          p.notes.includes(7) &&
          p.notes.includes(13) &&
          others.get(id)?.z > 1
        )
          win();
      } else {
        if (m.won) finish(true);
        if (m.hurt === me) hurt();
        if (m.drink === me) drink();
        if (m.heal === me) heal();
        if (m.event !== undefined) event(m.event);
        if (m.state) {
          let { players, opened, mob: goalMob, ...shared } = m.state;
          Object.assign(p, shared);
          syncItems();
          remoteMob = goalMob;
          doors.forEach((d, i) => (d.open = opened[i]));
          for (let [name, pose] of players)
            if (name !== me) others.set(name, pose);
        }
      }
    };
  function multiplayer(dt) {
    if (!net) return;
    for (let id of others.keys())
      if (!net.players.includes(id)) {
        others.delete(id);
        if (actors.has(id)) actors.get(id).root.visible = false;
      }
    if (t > nextNet) {
      nextNet = t + 0.064;
      let pose = {
        hero: ui.hero,
        gait,
        pitch,
        x: p.x,
        z: p.z,
        yaw: p.yaw,
        speed: p.speed,
        beam: p.beam,
        hidden: p.hidden,
        duck,
      };
      if (authority)
        net.send({
          state: {
            mob,
            opened: doors.map((d) => d.open),
            cards: p.cards,
            notes: p.notes,
            taken: p.taken,
            power: p.power,
            players: [[me, pose], ...others],
          },
        });
      else net.send({ pose });
    }
    for (let [id, a] of others) {
      if (!actors.has(id))
        actors.set(id, {
          ...a,
          ...actor(scene, w.cloth, false, a.hero ?? net.heroes[id]),
        });
      let o = actors.get(id);
      smooth(o, a, dt);
      o.root.visible = !a.hidden;
      o.root.position.set(o.x, floor(o.z), o.z);
      o.root.rotation.y = o.yaw + Math.PI;
      o.pitch = damp(o.pitch || 0, a.pitch || 0, 15, dt);
      const diff = (a.gait || 0) - (o.gait || 0);
      o.gait =
        (o.gait || 0) + atan2(sin(diff), cos(diff)) * (1 - Math.exp(-15 * dt));
      o.update(dt, a.speed, a.duck, false, a.beam, o.pitch, o.gait);
    }
  }
  function frame(now) {
    if (done) return;
    raf = requestAnimationFrame(frame);
    let elapsed = now - last,
      dt = Math.min(0.06, elapsed / 1000);
    last = now;
    if (!paused && opt.quality > 0.6 && adaptive > 0.62) {
      slow = Math.max(0, slow + (elapsed > 220 ? 4 : elapsed > 47 ? 1 : -0.35));
      if (slow >= 12) {
        adaptive *= 0.78;
        slow = 0;
        settings(opt);
      }
    }
    if (intro) {
      introStart ??= now;
      const seconds = (now - introStart) / 1000;
      if (seconds >= 14 && authority) play();
      else {
        if (seconds >= 14 && !waiting) skip();
        if (!waiting) {
          intro.frame(seconds, dt);
          fx.draw(seconds, seconds > 12 ? 4 : 30);
        }
        return;
      }
    }
    if ((paused && !net) || dt <= 0) return;
    t += dt;
    if (dead) {
      if (deathScene(now, dt)) finish(false);
      return;
    }
    player(dt);
    if (authority) {
      hunt(dt);
      if (dead) return;
      if (t > nextEvent) {
        let n = Math.floor(R() * 4);
        event(n);
        net?.send({ event: n });
        nextEvent = t + 16 + R() * 21;
      }
    } else smooth(mob, remoteMob, dt);
    multiplayer(dt);
    for (const door of doors) {
      if (
        door.wasOpen !== undefined &&
        door.wasOpen !== door.open &&
        dist(door, p) < 10
      ) {
        if (!sample("door", 0.66 / (1 + dist(door, p) * 0.35))) {
          spatial(
            door,
            door.open ? 335 : 134,
            door.open ? 78 : 390,
            0.94,
            0.088,
            "sawtooth",
          );
          spatial(door, 750, 145, 0.78, 0.13, "noise");
        }
      }
      door.wasOpen = door.open;
    }
    let d = dist(mob, p);
    beast.root.visible = d < 25;
    beast.root.position.set(mob.x, floor(mob.z), mob.z);
    beast.root.rotation.y = mob.yaw;
    beast.update(dt, mob.speed, mob.crawl, mob.attack);
    if (t > monsterStep && mob.speed > 0.25 && d < 17) {
      monsterStep = t + 0.81 / mob.speed;
      spatial(mob, 121, 41, 0.38, 0.57, "sine");
    }
    const effects = proximity(p, mob, floor(mob.z) - floor(p.z), d);
    if (!effects.cry && t > sob) {
      sob = t + 5 + R() * 6;
      for (let i = 0; i < 3; i++)
        sound(
          376 + i * 42,
          245,
          1.38,
          0.21 / (1 + d * 0.38),
          "sine",
          sin(atan2(mob.x - p.x, p.z - mob.z) + p.yaw),
          i * 1.1,
        );
      sound(590, 1400, 1.6, 0.048, "noise");
    }
    if (!effects.beat && t > beat && d < 16) {
      beat = t + 0.36 + d * 0.045;
      sound(83, 38, 0.36, 0.31 / (1 + d * 0.12));
      sound(94, 41, 0.22, 0.09, "sine", 0, 0.16);
      if (mob.speed > 2) sound(57, 39, 0.48, 0.048, "sawtooth");
    }
    w.tick(
      t,
      dt,
      p,
      mob,
      canEvent,
      p.beam,
      Math.sin(Math.PI * reach),
      t < blink || (sin(t * 3.6) > 0.953 && R() < 0.41),
    );
    canEvent = false;
    if (t > saveAt) {
      persist();
      saveAt = t + 7;
    }
    if (t > nextHud || dead) {
      updateHud();
      nextHud = t + 0.085;
    }
    fx.draw(t, t < scare ? 0 : d);
  }
  function dispose() {
    cancelAnimationFrame(raf);
    done = true;
    stopEffects();
    controller.abort();
    if (net) net.ondata = null;
    let resources = new Set();
    scene.traverse((o) => {
      if (o.isInstancedMesh) o.dispose();
      if (o.geometry) resources.add(o.geometry);
      if (o.material) {
        resources.add(o.material);
        for (const tex of [
          o.material.map,
          o.material.normalMap,
          o.material.roughnessMap,
        ])
          if (tex) resources.add(tex);
      }
    });
    for (let resource of resources) resource.dispose();
    beast.dispose();
    actors.forEach((a) => a.dispose());
    w.torch.shadow.dispose();
    fx.dispose();
    renderer.dispose();
  }
  syncItems();
  cam.position.y = floor(p.z) + 1.64;
  say(data ? "Прогресс восстановлен" : "Найдите пять карт доступа");
  persist();
  updateHud();
  raf = requestAnimationFrame(frame);
  return { skip, pause, resume, settings, stick, action, win, dispose };
}
