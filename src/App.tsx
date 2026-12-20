import { useState, useRef, useEffect } from "react";
import {
  Play,
  Check,
  Users,
  Settings,
  Gamepad2,
  Headphones,
  Volume2,
  VolumeX,
  Maximize,
  Minimize,
  ChevronRight,
  X,
  Pause,
  HeartPulse,
  BatteryMedium,
  IdCard,
  Hand,
  Flashlight,
  Footprints,
  PersonStanding,
  DoorClosed,
  RotateCcw,
  Wifi,
} from "lucide-react";
import "@fontsource/anton/latin-400.css";
import "@fontsource/oswald/cyrillic-500.css";
import "@fontsource/oswald/latin-500.css";
// @ts-ignore Browser simulation module
import { game, notes, rooms, cardIds, audio, network } from "./game.js";
// @ts-ignore Three.js menu
import { hall } from "./hall.js";
const touch =
  matchMedia("(pointer:coarse)").matches || navigator.maxTouchPoints > 0;
const load = (k: string) => {
  try {
    return JSON.parse(localStorage.getItem(k) || "null");
  } catch {
    return null;
  }
};
const save = (k: string, v: any) => {
  try {
    localStorage.setItem(k, JSON.stringify(v));
  } catch {}
};
const sk = "cry.3";
try {
  if (localStorage.getItem(sk) === null) {
    const old = load("crying.ward.v2");
    if (old?.journal && old?.taken)
      save(sk, {
        x: old.x,
        z: old.z,
        yaw: old.yaw,
        hp: old.hp,
        bat: old.bat,
        notes: old.journal,
        taken: old.taken,
        cards: old.taken.filter((i: number) => cardIds.includes(i)),
        opened: old.opened,
        power: old.power,
      });
  }
} catch {}
function grain() {
  let c = document.createElement("canvas");
  c.width = 800;
  c.height = 260;
  let g = c.getContext("2d")!,
    r = Math.random;
  g.fillRect(0, 0, 800, 260);
  for (let i = 0; i < 20500; i++) {
    g.globalAlpha = r();
    g.globalCompositeOperation = "destination-out";
    g.fillRect(r() * 800, r() * 260, r() ** 5 * 5 + 1, r() * 3);
  }
  for (let i = 0; i < 240; i++)
    g.clearRect(r() * 800, r() * 260, r() * 2, r() * 18);
  return `url(${c.toDataURL()})`;
}
const mask = grain();
export default function App() {
  const canvas = useRef<HTMLCanvasElement>(null),
    engine = useRef<any>(null),
    net = useRef<any>(null);
  const [hero, choose] = useState(
    load("cry.hero") === "female" ? "female" : "male",
  );
  const [screen, set] = useState("home"),
    [modal, show] = useState(""),
    [opt, update] = useState(
      load("cry.settings") || {
        volume: 65,
        sensitivity: 100,
        quality: touch ? 0.72 : 1,
        muted: false,
      },
    ),
    [full, expand] = useState(false),
    [hud, status] = useState<any>({}),
    [note, read] = useState(0),
    [code, pin] = useState(""),
    [room, lobby] = useState<any>({}),
    [id, input] = useState(""),
    [error, fail] = useState("");
  const backdrop = useRef<HTMLCanvasElement>(null),
    clock = useRef<HTMLSpanElement>(null);
  const [intro, subtitle] = useState("");
  const saved = load(sk),
    home = screen === "home",
    playing = screen === "play",
    online = !!net.current;
  useEffect(() => {
    if (!home) return;
    try {
      return hall(backdrop.current, clock.current, opt.quality);
    } catch (e) {
      console.error(e);
    }
  }, [home, opt.quality]);
  useEffect(() => {
    if (!home) return;
    const unlock = () => {
      audio(opt);
      const orientation = (window as any).DeviceOrientationEvent;
      orientation?.requestPermission?.().catch(() => {});
    };
    window.addEventListener("pointerdown", unlock, { once: true });
    return () => window.removeEventListener("pointerdown", unlock);
  }, [home]);
  function change(obj: any) {
    let next = { ...opt, ...obj };
    update(next);
    save("cry.settings", next);
    audio(next);
    engine.current?.settings(next);
  }
  function leave() {
    subtitle("");
    net.current?.close();
    net.current = null;
    lobby({});
    engine.current?.dispose();
    engine.current = null;
    set("home");
    show("");
    document.exitPointerLock?.();
  }
  function pause(m = "pause") {
    engine.current?.pause();
    show(m);
    document.exitPointerLock?.();
  }
  function resume() {
    show("");
    engine.current?.resume();
  }
  function start(data: any = null) {
    audio(opt);
    engine.current?.dispose();
    try {
      engine.current = game(canvas.current, opt, data, net.current, {
        hero: net.current?.hero ?? hero,
        capture: () => {
          show("");
          subtitle("");
        },
        subtitle,
        status,
        save: (d: any) => save(sk, d),
        pause,
        read: (n: number) => {
          read(n);
          pause("read");
        },
        keypad: () => {
          pin("");
          pause("pin");
        },
        finish: (win: boolean) => {
          document.exitPointerLock?.();
          if (win && !net.current) save(sk, null);
          set(win ? "win" : "loss");
          show("");
        },
      });
      set("play");
      resume();
    } catch (e) {
      console.error(e);
      fail("Не удалось запустить 3D. Проверьте поддержку WebGL 2.");
      show("error");
    }
  }
  function connect(host: boolean) {
    net.current?.close();
    lobby({ pending: true });
    try {
      net.current = network(
        host,
        id,
        lobby,
        () => start(),
        (text: string) => {
          leave();
          fail(text);
          show("error");
        },
        hero,
      );
    } catch {
      leave();
      fail("WebRTC недоступен в этом браузере");
      show("error");
    }
  }
  useEffect(() => {
    const fs = () => expand(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", fs);
    return () => {
      document.removeEventListener("fullscreenchange", fs);
      engine.current?.dispose();
      net.current?.close();
    };
  }, []);
  function back() {
    if (modal === "online" || modal === "error") leave();
    else if (home) show("");
    else if (["read", "pause", "pin"].includes(modal)) resume();
    else if (modal === "entry") show("journal");
    else show("pause");
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (e.code === "Escape" && modal) back();
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  const menu = (text: string, Icon: any, fn: () => void, main = false) => (
    <button
      className={"row " + (main ? "red" : "")}
      onClick={() => {
        audio(opt);
        fn();
      }}
    >
      <Icon fill={Icon === Play ? "currentColor" : "none"} />
      {text}
      <ChevronRight />
    </button>
  );
  const btn = (text: string, fn: () => void, main = false) => (
    <button className={"row center " + (main ? "red" : "")} onClick={fn}>
      {text}
    </button>
  );
  const title: any = {
    settings: "Настройки",
    controls: "Управление",
    online: "Сетевая игра",
    error: "Ошибка",
    new: "Новая игра",
    pause: online ? "Меню отряда" : "Пауза",
    journal: "Записки",
    read: notes[note][0],
    entry: notes[note][0],
    pin: "Аварийный выход",
  };
  const h = hud,
    mission =
      h.cards?.length < 5
        ? "Карты: " +
          cardIds
            .filter((i: number) => !h.cards?.includes(i))
            .map((i: number) => rooms[i].toLowerCase())
            .join(" · ")
        : !h.power
          ? "Включите питание в подвале"
          : !h.notes?.includes(7)
            ? "Найдите карту пациента у врача"
            : !h.notes?.includes(13)
              ? "Найдите бирку в морге"
              : "Вернитесь к выходу · Код в записках";
  return (
    <main>
      <canvas ref={canvas} hidden={home} />
      {home && (
        <>
          <canvas ref={backdrop} className="hall" />
          <div className="shade" />
          <div className="rec">
            <b /> REC <span ref={clock}>00:00:00</span>
          </div>
          <div className="tools">
            <button
              aria-label="Звук"
              onClick={() =>
                change({ muted: !opt.muted, volume: opt.volume || 65 })
              }
            >
              {opt.muted || !opt.volume ? <VolumeX /> : <Volume2 />}
            </button>
            <button
              aria-label="На весь экран"
              onClick={async () => {
                try {
                  if (full) await document.exitFullscreen();
                  else await document.documentElement.requestFullscreen();
                } catch {
                  fail(
                    "Полный экран недоступен. Откройте игру с домашнего экрана устройства.",
                  );
                  show("error");
                }
              }}
            >
              {full ? <Minimize /> : <Maximize />}
            </button>
          </div>
          <div className="menu">
            <div className="the">THE</div>
            <h1 style={{ maskImage: mask }}>
              CRYING <em>ONE</em>
            </h1>
            <nav>
              {saved && menu("Продолжить", Play, () => start(saved), true)}
              {menu(
                "Новая игра",
                saved ? RotateCcw : Play,
                () => show("new"),
                !saved,
              )}
              {menu("Сетевая игра", Users, () => show("online"))}
              {menu("Настройки", Settings, () => show("settings"))}
              {menu("Управление", Gamepad2, () => show("controls"))}
            </nav>
          </div>
          <footer>
            <Headphones />
            Рекомендуем играть в наушниках
          </footer>
          <aside>V 3.1</aside>
        </>
      )}
      {playing && intro && (
        <div className="film">
          <p key={intro}>{intro}</p>
          <button onClick={() => engine.current?.skip()}>
            Пропустить <small>(Пробел / Нажать)</small>
            <ChevronRight />
          </button>
        </div>
      )}
      {playing && !intro && !h.dead && (
        <div className="hud">
          <div className="damage" style={{ opacity: h.hit || 0 }} />

          {h.hidden && <div className="slits" />}
          <div className="stats">
            <HeartPulse color="#ef5349" />
            {h.hp}
            <BatteryMedium />
            {h.bat}%<IdCard color="#edc078" />
            {h.cards?.length}/5{" "}
            {online && (
              <>
                <Wifi />
                {room.players?.length}
              </>
            )}
          </div>
          <div className="mission">{mission}</div>
          <div className="tools">
            <button aria-label="Пауза" onClick={() => pause()}>
              <Pause />
            </button>
          </div>
          <i />
          {h.prompt && (
            <div className="prompt">
              {!touch && "[E] "}
              {h.prompt}
            </div>
          )}
          {h.msg && (
            <div className="notice" key={h.msg}>
              {h.msg}
            </div>
          )}
          {touch && (
            <>
              <div
                className="stick"
                onPointerDown={(e) => {
                  e.currentTarget.setPointerCapture(e.pointerId);
                  engine.current.stick(e);
                }}
                onPointerMove={(e) => {
                  if (e.currentTarget.hasPointerCapture(e.pointerId))
                    engine.current.stick(e);
                }}
                onLostPointerCapture={() => engine.current?.stick(null)}
              >
                <b id="knob" />
              </div>
              {[Hand, Flashlight, Footprints, PersonStanding, DoorClosed].map(
                (Icon, i) => (
                  <button
                    key={i}
                    aria-label={
                      ["Действие", "Свет", "Бег", "Присесть", "Шкаф"][i]
                    }
                    className={
                      "round r" +
                      i +
                      ([false, h.light, h.run, h.duck, h.hidden][i]
                        ? " on"
                        : "")
                    }
                    onPointerDown={() =>
                      engine.current.action(
                        ["KeyE", "KeyF", "ShiftLeft", "KeyC", "KeyH"][i],
                      )
                    }
                  >
                    <Icon />
                  </button>
                ),
              )}
            </>
          )}
        </div>
      )}
      {(modal || (!home && !playing)) && (
        <div className="veil">
          <article>
            <header>
              <h2>
                {title[modal] ||
                  (screen === "win" ? "Вы выбрались" : "Вы погибли")}
              </h2>
              {modal && (
                <button aria-label="Закрыть" onClick={back}>
                  <X />
                </button>
              )}
            </header>
            {modal === "settings" && (
              <>
                {[
                  ["volume", "Громкость"],
                  ["sensitivity", "Чувствительность"],
                ].map(([k, t]) => (
                  <label key={k}>
                    {t}
                    <input
                      aria-label={t}
                      type="range"
                      min={k === "volume" ? 0 : 20}
                      max={k === "volume" ? 100 : 220}
                      value={opt[k]}
                      onChange={(e) =>
                        change({
                          [k]: +e.target.value,
                          ...(k === "volume" ? { muted: false } : {}),
                        })
                      }
                    />
                    {opt[k]}%
                  </label>
                ))}
                <label>
                  Графика
                  <select
                    value={opt.quality > 0.8 ? 1 : 0.72}
                    onChange={(e) => change({ quality: +e.target.value })}
                  >
                    <option value="1">Ультра (AAA)</option>
                    <option value="0.72">
                      Производительность (для телефона)
                    </option>
                  </select>
                </label>
                {btn("Готово", back, true)}
              </>
            )}
            {modal === "controls" && (
              <>
                <p>
                  {touch
                    ? "Джойстик слева — идти. Проведите справа для обзора. Ладонь — действие. Следы — бег. Фигура — присесть. Дверь — укрытие."
                    : "WASD / стрелки — движение. Мышь или перетаскивание — обзор. Shift — бег. C — присесть. F — фонарь. E — действие. H — укрытие. P / Esc — пауза."}
                </p>
                <p>
                  Соберите 5 карт доступа. Читайте записки на столах и ищите
                  батареи. Щиток в подвале в конце коридора, выход — у начала.
                </p>
                <p>
                  Существо замечает свет и шум. Прячьтесь в шкафах, когда оно не
                  видит вас.
                </p>
                {btn("Назад", back, true)}
              </>
            )}
            {(modal === "new" || modal === "online") && (
              <fieldset className="heroes">
                <legend>Выбор персонажа</legend>
                {(["male", "female"] as const).map((value) => {
                  return (
                    <button
                      key={value}
                      aria-pressed={hero === value}
                      onClick={() => {
                        choose(value);
                        save("cry.hero", value);
                        net.current?.selectHero(value);
                      }}
                    >
                      <img src={`/${value}.png`} alt="" />
                      {value === "male" ? "Мужчина" : "Женщина"}
                      {hero === value && <Check className="selected" />}
                    </button>
                  );
                })}
              </fieldset>
            )}
            {modal === "new" && (
              <>
                {saved && <p>Текущее сохранение будет заменено.</p>}
                {btn(
                  saved ? "Начать заново" : "Начать игру",
                  () => start(),
                  true,
                )}
                {btn("Назад", back)}
              </>
            )}
            {modal === "online" &&
              (room.pending ? (
                <p>Подключение…</p>
              ) : room.players ? (
                <>
                  <p className="flex items-center gap-3">
                    <Wifi color={room.connecting ? "#edc078" : "#80c894"} />
                    {room.connecting ? "Подключение…" : "Комната"} · Код:{" "}
                    {room.code}
                  </p>
                  <p>Игроки · {room.players.length} / 4</p>
                  {room.players.map((n: string, i: number) => (
                    <div key={n}>
                      Игрок {i + 1}
                      {i === 0 ? " · Хост" : ""}
                      {room.me === n ? " · Вы" : ""} ·{" "}
                      {room.heroes?.[n] === "female" ? "Женщина" : "Мужчина"}
                    </div>
                  ))}
                  {room.host && room.players.length > 1 ? (
                    btn("Начать игру", () => net.current.start(), true)
                  ) : (
                    <p>
                      {room.host
                        ? "Передайте код друзьям. Ожидание игроков…"
                        : "Ожидание запуска игры…"}
                    </p>
                  )}
                </>
              ) : (
                <>
                  <p>Кооператив для 2–4 игроков</p>
                  {btn("Создать комнату", () => connect(true), true)}
                  <input
                    className="code"
                    placeholder="Код комнаты"
                    value={id}
                    maxLength={6}
                    onChange={(e) =>
                      input(
                        e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""),
                      )
                    }
                  />
                  <button
                    disabled={id.length !== 6}
                    className="row center"
                    onClick={() => connect(false)}
                  >
                    Присоединиться
                  </button>
                </>
              ))}
            {modal === "error" && (
              <>
                {error}
                {btn("Назад", back)}
              </>
            )}
            {modal === "pause" && (
              <>
                {online && (
                  <p>Игра продолжается · Игроков: {room.players.length}</p>
                )}
                {btn("Продолжить", resume, true)}
                {btn("Записки · " + h.notes?.length + " / 5", () =>
                  show("journal"),
                )}
                {btn("Настройки", () => show("settings"))}
                {btn("Управление", () => show("controls"))}
                {btn("Главное меню", leave)}
              </>
            )}
            {modal === "journal" && (
              <>
                <p>{mission}</p>
                {h.notes?.map((i: number) => (
                  <div key={i}>
                    {btn(notes[i][0], () => {
                      read(i);
                      show("entry");
                    })}
                  </div>
                ))}
                {btn("Назад", back)}
              </>
            )}
            {["entry", "read"].includes(modal) && (
              <>
                <p>{notes[note][1]}</p>
                {btn("Закрыть", back, true)}
              </>
            )}
            {modal === "pin" && (
              <>
                <p>Пациент → ячейка</p>
                <h2 className="text-center">{code.padEnd(4, "_")}</h2>
                <div className="grid grid-cols-3 gap-1">
                  {Array.from("123456789←0✓").map((k) => (
                    <button
                      key={k}
                      onClick={() => {
                        if (k === "✓") {
                          if (code === "4716") engine.current.win();
                          else pin("НЕТ");
                        } else
                          pin(
                            k === "←"
                              ? code.slice(0, -1)
                              : ((code === "НЕТ" ? "" : code) + k).slice(0, 4),
                          );
                      }}
                    >
                      {k}
                    </button>
                  ))}
                </div>
              </>
            )}
            {!modal && (
              <>
                <p>
                  Карт найдено: {h.cards?.length} / 5 · Время: {h.time} с
                </p>
                {!online &&
                  screen === "loss" &&
                  saved &&
                  btn("С автосохранения", () => start(saved), true)}
                {!online &&
                  btn("Новая игра", () => {
                    leave();
                    show("new");
                  })}
                {btn("Главное меню", leave)}
              </>
            )}
          </article>
        </div>
      )}
    </main>
  );
}
