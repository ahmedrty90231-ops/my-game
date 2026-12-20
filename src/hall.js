import * as T from "three";
import { actor } from "./rig";
import { sound } from "./services";

export function hall(canvas, clock, quality) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: quality > 0.8 }),
    scene = new T.Scene(),
    camera = new T.PerspectiveCamera(53.13, 1, 0.04, 40);
  const plate = new T.TextureLoader().load("/hall.jpg");
  plate.colorSpace = T.SRGBColorSpace;
  const light = { value: 1 },
    time = { value: 0 };
  // Project from a fixed reference camera, not the moving viewer.
  const plaster = new T.ShaderMaterial({
    side: T.DoubleSide,
    uniforms: { plate: { value: plate }, light, time },
    vertexShader: `varying vec3 pos;
 void main(){pos=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(pos,1.);}`,
    fragmentShader: `uniform sampler2D plate;uniform float light,time;varying vec3 pos;
 void main(){vec2 uv=pos.xy/(-pos.z)*vec2(.745,1.)+vec2(.5,.48);
 vec3 c=texture2D(plate,clamp(uv,.001,.999)).rgb;
 float edge=smoothstep(-.01,.13,uv.x);
 float shimmer=sin(pos.z*36.+sin(pos.x*22.+time)*3.+time)*.06;
 float beam=exp(-pow(abs(pos.x+.6+.18*sin(time)),2.)*1.7-abs(pos.z+6.)*.35);
 if(pos.y< -1.59){
 float shadow=exp(-pow(abs(pos.x-.08)*3.,2.)-abs(pos.z+11.)*.68);
 c*=1.-.92*shadow;
 }
 c*=edge*(1.1+(.65+beam)*(light-1.)+step(pos.y,-1.59)*shimmer);
 c+=edge*beam*vec3(.013,.028,.032)*light;
 gl_FragColor=vec4(c,1.);
 #include <colorspace_fragment>
 }`,
  });
  function mesh(parent, g, m, x, y, z) {
    const a = new T.Mesh(g, m);
    parent.add(a);
    a.position.set(x, y, z);
    return a;
  }
  mesh(scene, new T.BoxGeometry(4.8, 3.6, 19), plaster, 0, 0.2, -9.52);
  const dark = new T.MeshStandardMaterial({ color: 0x0b1618 }),
    bulb = new T.MeshBasicMaterial({ color: 0xdffffd });
  const fixture = new T.Group();
  scene.add(fixture);
  fixture.position.set(-0.62, 2.95, -5.4);
  mesh(fixture, new T.CylinderGeometry(0.009, 0.009, 0.68), dark, 0, -0.34, 0);
  mesh(fixture, new T.CylinderGeometry(0.052, 0.07, 0.14), dark, 0, -0.65, 0);
  mesh(
    fixture,
    new T.CylinderGeometry(0.08, 0.225, 0.11, 32),
    dark,
    0,
    -0.74,
    0,
  );
  mesh(
    fixture,
    new T.CylinderGeometry(0.215, 0.205, 0.018, 32),
    bulb,
    0,
    -0.8,
    0,
  );
  mesh(fixture, new T.SphereGeometry(0.047), bulb, 0, -0.8, 0);
  fixture.children.forEach((o) => (o.position.y -= 0.95));
  fixture.children[0].scale.y = 2.5;
  fixture.children[0].position.y = -0.81;
  fixture.children[0].material = dark.clone();
  fixture.children[0].material.depthTest = false;
  fixture.children[0].renderOrder = 1;
  const glow = new T.PointLight(0xa1ecff, 2, 4);
  fixture.add(glow);
  glow.position.y = -1.86;
  scene.add(new T.HemisphereLight(0x91cde2, 0x3c6274, 0.7));
  const ghost = actor(scene, dark);
  ghost.root.position.set(0.08, -1.64, -11.4);
  ghost.root.traverse((o) => {
    if (o.material) {
      o.material.color?.setHex(0x1b353d);
      o.material.emissive?.setHex(0);
    }
  });
  const cv = document.createElement("canvas");
  cv.width = cv.height = 128;
  const ctx = cv.getContext("2d"),
    grad = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (const [at, c] of [
    [0, "#fff"],
    [0.22, "#ffffff77"],
    [1, "#ffffff00"],
  ])
    grad.addColorStop(at, c);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const fogMap = new T.CanvasTexture(cv);
  function haze(parent, x, y, z, w, h, opacity, color = 0x83d9ee) {
    const s = new T.Sprite(
      new T.SpriteMaterial({
        map: fogMap,
        transparent: true,
        opacity,
        depthWrite: false,
        color,
        blending: T.AdditiveBlending,
      }),
    );
    parent.add(s);
    s.position.set(x, y, z);
    s.scale.set(w, h, 1);
    return s;
  }
  const flare = haze(fixture, 0, -1.77, 0.19, 2.2, 1.4, 0.45),
    pool = haze(scene, -0.65, -1.57, -5.7, 1.1, 0.44, 0.2);
  haze(scene, 0.06, -1.52, -10.9, 1.7, 0.85, 0.21);
  const contact = haze(scene, 0.08, -1.57, -11.25, 1.1, 0.26, 0.95, 0x020809);
  contact.material.blending = T.NormalBlending;
  const mist = Array.from({ length: 24 }, (_, i) =>
    haze(
      scene,
      0,
      i < 16 ? -1.36 + Math.random() * 0.48 : 0,
      -5 - i * 0.5,
      3 + Math.random() * 3,
      i < 16 ? 0.83 : 4,
      0.045,
    ),
  );
  const geo = new T.BufferGeometry();
  geo.setAttribute(
    "position",
    new T.Float32BufferAttribute(
      Array.from({ length: 2100 }, (_, i) =>
        i % 3 === 2 ? -1 - Math.random() * 8 : (Math.random() - 0.5) * 4.6,
      ),
      3,
    ),
  );
  const dust = new T.Points(
    geo,
    new T.PointsMaterial({
      map: fogMap,
      size: 0.024,
      opacity: 0.55,
      transparent: true,
      depthWrite: false,
      color: 0xd3eeee,
    }),
  );
  scene.add(dust);
  let x = 0,
    y = 0,
    raf,
    baseline,
    previous = 0,
    second = -1;
  function resize() {
    const a = innerWidth / innerHeight,
      h = Math.min(0.97, 2.23 / a),
      w = h * a;
    fixture.position.y = a > 0.85 ? 2.95 : 3.82;
    fixture.position.x = a > 0.85 ? -0.62 : -0.68;
    camera.setViewOffset(
      1,
      1,
      0.5 - w * (a < 1 ? 0.8 : 0.638),
      0.5 - h * 0.52,
      w,
      h,
    );
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.6) * quality);
    renderer.setSize(innerWidth, innerHeight, false);
  }
  function pointer(e) {
    x = e.clientX / innerWidth - 0.5;
    y = e.clientY / innerHeight - 0.5;
  }
  function tilt(e) {
    if (e.beta == null) return;
    baseline ??= e.beta;
    x = T.MathUtils.clamp(e.gamma / 40, -0.5, 0.5);
    y = T.MathUtils.clamp((e.beta - baseline) / 45, -0.5, 0.5);
  }
  const start = performance.now();
  function draw(now) {
    raf = requestAnimationFrame(draw);
    if (now - previous < 30) return;
    const dt = Math.min(0.1, (now - previous) / 1000);
    previous = now;
    const t = (time.value = (now - start) * 0.001),
      flash = t % 12.7 > 12.38 && Math.sin(t * 53) > 0.25;
    if (second !== Math.floor(t)) {
      second = Math.floor(t);
      clock.textContent = new Date(second * 1000).toISOString().slice(11, 19);
      if (second % 9 === 4) sound(618, 186, 2.8, 0.048, "noise", 0.65);
    }
    camera.position.x = T.MathUtils.damp(
      camera.position.x,
      x * 0.14 + 0.022 * Math.sin(t * 0.42),
      3,
      dt,
    );
    camera.position.y = T.MathUtils.damp(
      camera.position.y,
      -y * 0.07 + 0.009 * Math.cos(t * 0.56),
      3,
      dt,
    );
    camera.position.z = -0.07 - 0.065 * Math.sin(t * 0.26);
    fixture.rotation.z = 0.065 * Math.sin(t * 1.27);
    light.value = flash
      ? 2.6
      : 1 + 0.055 * Math.sin(18 * t) + 0.075 * Math.sin(t * 1.27);
    glow.intensity = light.value;
    flare.material.opacity = 0.78 * light.value;
    pool.material.opacity = 0.2 * light.value;
    pool.position.x = fixture.position.x + fixture.rotation.z * 4;
    ghost.root.rotation.z = flash
      ? 0.15 * Math.sin(t * 93)
      : 0.025 * Math.sin(t);
    ghost.update(dt, 0, false, flash);
    contact.position.x = 0.08 + fixture.rotation.z * 0.88;
    contact.scale.x = 1.05 + Math.abs(fixture.rotation.z) * 4;
    dust.position.set(
      0.21 * Math.sin(0.35 * t),
      0.23 * Math.cos(0.29 * t),
      0.24 * Math.sin(t * 0.2),
    );
    mist.forEach((s, i) => (s.position.x = 1.4 * Math.sin(i * 5 + t * 0.21)));
    renderer.render(scene, camera);
  }
  resize();
  raf = requestAnimationFrame(draw);
  addEventListener("resize", resize);
  addEventListener("pointermove", pointer);
  addEventListener("deviceorientation", tilt);
  return () => {
    cancelAnimationFrame(raf);
    removeEventListener("resize", resize);
    removeEventListener("pointermove", pointer);
    removeEventListener("deviceorientation", tilt);
    scene.traverse((o) => {
      o.geometry?.dispose();
      o.material?.dispose();
    });
    ghost.dispose();
    ghost.root.traverse((o) => {
      o.material?.map?.dispose();
      o.material?.normalMap?.dispose();
      o.material?.aoMap?.dispose();
    });
    plate.dispose();
    fogMap.dispose();
    renderer.dispose();
  };
}
