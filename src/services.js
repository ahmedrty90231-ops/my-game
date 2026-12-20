import { shuffleSites, validLayout } from "./layout";
const samples = new Map(),
  loops = new Map();
function loadSamples() {
  for (const key of [
    "ambient",
    "crying",
    "door",
    "screamer",
    "heartbeat",
    "footsteps",
    "drink",
  ]) {
    fetch(`/sounds/${key}.mp3`)
      .then((res) => {
        if (!res.ok) throw Error(res.status);
        return res.arrayBuffer();
      })
      .then((data) => ctx.decodeAudioData(data))
      .then((buffer) => {
        samples.set(key, buffer);
        if (key === "ambient") sample(key, 0.42, true);
      })
      .catch((e) => console.warn("Using synthesized sound:", key, e));
  }
}
export function sample(key, volume = 1, loop = false) {
  if (!samples.has(key)) return false;
  if (loops.has(key)) return loops.get(key);
  const source = ctx.createBufferSource(),
    gain = ctx.createGain();
  source.buffer = samples.get(key);
  source.loop = loop;
  gain.gain.value = volume;
  source.connect(gain);
  let spatial;
  if (key === "crying") {
    spatial = ctx.createPanner();
    spatial.panningModel = "HRTF";
    spatial.refDistance = 2.5;
    spatial.rolloffFactor = 1.35;
    gain.connect(spatial).connect(master);
  } else gain.connect(master);
  source.start();
  const node = { source, gain, spatial };
  if (loop) loops.set(key, node);
  return node;
}
export function stopEffects() {
  for (const [key, node] of loops)
    if (key !== "ambient") {
      node.source.stop();
      loops.delete(key);
    }
}
export function proximity(p, mob, dy, d) {
  const cry = sample("crying", 0.74, true),
    beat = sample("heartbeat", 0, true);
  if (cry) {
    const x = mob.x - p.x,
      z = mob.z - p.z,
      c = Math.cos(p.yaw),
      s = Math.sin(p.yaw);
    cry.spatial.setPosition(x * c - z * s, dy, x * s + z * c);
  }
  if (beat) {
    const danger = Math.max(0, 1 - d / 16);
    beat.gain.gain.setTargetAtTime(0.6 * danger, ctx.currentTime, 0.08);
    beat.source.playbackRate.value = 0.92 + 0.65 * danger;
  }
  return { cry, beat };
}
let ctx, master, noise;
export function audio(o) {
  if (!window.AudioContext) return;
  if (!ctx) {
    ctx = new AudioContext();
    master = ctx.createGain();
    master.connect(ctx.destination);
    loadSamples();
    noise = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
    let d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    for (let f of [37, 38.1, 55.7, 76.3]) {
      let n = ctx.createOscillator(),
        g = ctx.createGain();
      n.frequency.value = f;
      g.gain.value = 0.024;
      n.connect(g).connect(master);
      n.start();
    }
  }
  ctx.resume();
  master.gain.value = o.muted ? 0 : o.volume / 100;
}
export function sound(f, end, len, v, type = "sine", pan = 0, delay = 0) {
  if (!ctx) return;
  let t = ctx.currentTime + delay,
    source =
      type === "noise" ? ctx.createBufferSource() : ctx.createOscillator(),
    filter = source,
    g = ctx.createGain(),
    s = ctx.createStereoPanner();
  if (type === "noise") {
    source.buffer = noise;
    filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    source.connect(filter);
  } else source.type = type;
  filter.frequency.setValueAtTime(f, t);
  filter.frequency.exponentialRampToValueAtTime(end, t + len);
  g.gain.setValueAtTime(0.00001, t);
  g.gain.linearRampToValueAtTime(v, t + 0.025);
  g.gain.exponentialRampToValueAtTime(0.00001, t + len);
  s.pan.value = Math.max(-1, Math.min(1, pan));
  filter.connect(g).connect(s).connect(master);
  source.start(t);
  source.stop(t + len);
}

// Keep single-player independent of WebRTC and secure-context APIs.
let leaving = Promise.resolve();
export function network(host, id, lobby, begin, error, hero = "male") {
  const heroes = Object.create(null);
  const valid = (value) => (value === "female" ? "female" : "male");
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const code = host
    ? Array.from(
        crypto.getRandomValues(new Uint8Array(6)),
        (n) => alphabet[n % 32],
      ).join("")
    : id.trim().toUpperCase();
  const guests = new Set();
  let room, channel, hostId, timer, poll;
  let closed = false,
    started = false,
    relayReady = false;
  const net = {
    hero,
    heroes,
    selectHero(value) {
      if (started || closed) return;
      net.hero = valid(value);
      if (!net.me) return;
      heroes[net.me] = net.hero;
      if (host) roster();
      else if (hostId) {
        send({ type: "hero", hero: net.hero });
        if (net.players.length) roster(net.players);
      }
    },
    host,
    players: [],
    me: "",
    ondata: null,
    close() {
      if (closed) return;
      closed = true;
      clearTimeout(timer);
      clearInterval(poll);
      net.ondata = null;
      if (room) leaving = room.leave().catch(console.warn);
    },
    send(data) {
      if (started) send({ type: "game", data });
    },
    start() {
      if (closed || !host || !guests.size || started) return;
      started = true;
      net.layout = shuffleSites();
      send({ type: "start", layout: net.layout });
      begin();
    },
  };
  function fail(message) {
    if (closed) return;
    net.close();
    error(message);
  }
  function send(message, target = host ? [...guests] : hostId) {
    if (closed || !target?.length) return;
    channel.send(message, { target }).catch((err) => {
      if (!closed) console.warn("WebRTC", err);
    });
  }
  function roster(players = [net.me, ...guests]) {
    net.players = players;
    lobby({
      heroes: { ...heroes },
      host,
      players,
      code,
      me: net.me,
      connecting: !relayReady,
    });
    if (host && guests.size)
      send({ type: "roster", players, heroes: { ...heroes } });
  }
  function ready() {
    clearTimeout(timer);
    clearInterval(poll);
    relayReady = true;
  }
  function receive(m, { peerId }) {
    if (closed || !m) return;
    if (host) {
      if (m.type === "guest") {
        if (guests.has(peerId)) return;
        if (started || guests.size >= 5)
          return send({ type: "reject" }, peerId);
        guests.add(peerId);
        heroes[peerId] = valid(m.hero);
        ready();
        return roster();
      }
      if (!guests.has(peerId)) return;
      if (!started && m.type === "hero") {
        heroes[peerId] = valid(m.hero);
        return roster();
      }
    } else {
      if (m.type === "host" && !hostId) {
        hostId = peerId;
        return send({ type: "guest", hero: net.hero });
      }
      if (peerId !== hostId) return;
      if (m.type === "reject")
        return fail("Игра уже началась или комната заполнена.");
      if (
        m.type === "roster" &&
        Array.isArray(m.players) &&
        m.players[0] === hostId &&
        m.players.includes(net.me) &&
        m.players.length <= 6
      ) {
        ready();
        for (const id of m.players)
          heroes[id] = id === net.me ? net.hero : valid(m.heroes?.[id]);
        return roster(m.players);
      }
      if (m.type === "start" && !started && net.players.includes(net.me)) {
        if (!validLayout(m.layout))
          return fail("Обновите игру: версия хоста отличается.");
        net.layout = m.layout;
        started = true;
        return begin();
      }
    }
    if (started && m.type === "game" && m.data) net.ondata?.(m.data, peerId);
  }
  async function connect() {
    if (!globalThis.RTCPeerConnection || !crypto.subtle)
      return fail(
        "Для сетевой игры откройте сайт по HTTPS в браузере с WebRTC.",
      );
    const { joinRoom, selfId, getRelaySockets } =
      await import("@trystero-p2p/mqtt");
    await leaving;
    if (closed) return;
    net.me = selfId;
    heroes[selfId] = net.hero;
    room = joinRoom(
      {
        appId: "ahmedrty90231-ops/the-crying-one/v1",
        password: code,
        rtcConfig: {
          iceServers: [
            { urls: "stun:stun.l.google.com:19302" },
            { urls: "stun:stun.cloudflare.com:3478" },
          ],
        },
      },
      code,
    );
    channel = room.makeAction("crying");
    channel.onMessage = receive;
    room.onPeerJoin = (peerId) => {
      if (host) send({ type: "host" }, peerId);
    };
    room.onPeerLeave = (peerId) => {
      if (closed) return;
      if (!host && hostId === peerId)
        return fail("Соединение с хостом потеряно.");
      if (host && guests.delete(peerId)) {
        delete heroes[peerId];
        roster();
      }
    };
    const hasRelay = () =>
      Object.values(getRelaySockets()).some(
        (s) => s.readyState === WebSocket.OPEN,
      );
    if (host) {
      roster();
      poll = setInterval(() => {
        if (!closed && hasRelay()) {
          ready();
          roster();
        }
      }, 300);
    }
    timer = setTimeout(
      () =>
        fail(
          hasRelay()
            ? "Хост не ответил. Проверьте код комнаты или попробуйте другую сеть."
            : "Нет связи с MQTT-брокерами. Проверьте сеть и доступ к WebSocket.",
        ),
      30000,
    );
  }
  connect().catch((err) => {
    console.error(err);
    fail(
      "Не удалось запустить сетевую игру. Обновите страницу и попробуйте снова.",
    );
  });
  return net;
}
