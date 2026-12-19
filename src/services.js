import { Peer } from "peerjs";
let ctx, master, noise;
export function audio(o) {
  if (!window.AudioContext) return;
  if (!ctx) {
    ctx = new AudioContext();
    master = ctx.createGain();
    master.connect(ctx.destination);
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
export function network(host, id, lobby, begin, error) {
  const code = host ? Math.random().toString(36).slice(2, 8).toUpperCase() : id,
    key = "crying3-" + code,
    peer = host ? new Peer(key) : new Peer(),
    links = new Map();
  let closed = false,
    started = false,
    timer = setTimeout(() => fail("Нет ответа от сервера или комнаты."), 16000);
  const net = {
    host,
    players: [],
    me: "",
    ondata: null,
    close() {
      closed = true;
      clearTimeout(timer);
      peer.destroy();
    },
    send(msg) {
      for (let c of links.values()) if (c.open) c.send(msg);
    },
    start() {
      if (!host || !links.size || started) return;
      started = true;
      net.send({ start: true });
      begin();
    },
  };
  function fail(text) {
    if (closed) return;
    net.close();
    error(text);
  }
  function roster(players = [peer.id, ...links.keys()]) {
    clearTimeout(timer);
    net.players = players;
    lobby({ host, players, code, me: peer.id });
    if (host) net.send({ players });
  }
  function bind(c) {
    c.on("open", () => {
      if (closed) return;
      if (host && (started || links.size >= 3)) {
        c.send({ reject: true });
        setTimeout(() => c.close(), 500);
        return;
      }
      links.set(c.peer, c);
      if (host) roster();
    });
    c.on("data", (m) => {
      if (!m || !links.has(c.peer)) return;
      if (!host) {
        if (m.reject) return fail("Игра уже началась или комната заполнена");
        if (m.players) return roster(m.players);
        if (m.start && !started) {
          started = true;
          begin();
          return;
        }
      }
      if (started) net.ondata?.(m, c.peer);
    });
    const drop = () => {
      if (closed) return;
      if (!host) return fail("Соединение с хостом потеряно");
      if (links.delete(c.peer)) roster();
    };
    c.on("close", drop);
    c.on("error", drop);
  }
  peer.on("open", (name) => {
    net.me = name;
    if (host) roster();
    else bind(peer.connect(key, { reliable: true, serialization: "json" }));
  });
  peer.on("connection", (c) => {
    if (host) bind(c);
    else c.close();
  });
  peer.on("error", (e) => {
    if (!started || !links.size)
      fail(
        e.type === "peer-unavailable"
          ? "Комната не найдена. Проверьте код."
          : "Не удалось подключиться к PeerServer. Проверьте сеть.",
      );
  });
  return net;
}
