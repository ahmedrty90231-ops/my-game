import * as T from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

export function cinema(renderer, scene, camera) {
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  let composer,
    environment,
    grade,
    active = false;
  function init(high) {
    if (high) {
      const pmrem = new T.PMREMGenerator(renderer),
        room = new RoomEnvironment();
      environment = pmrem.fromScene(room, 0.025, 0.1, 50, { size: 128 });
      room.dispose();
      pmrem.dispose();
      scene.environmentIntensity = 0.032;
    }
    composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));
    if (high)
      composer.addPass(
        new UnrealBloomPass(new T.Vector2(256, 144), 0.29, 0.52, 0.86),
      );
    composer.addPass(new OutputPass());
    grade = new ShaderPass({
      uniforms: {
        tDiffuse: { value: null },
        clock: { value: 0 },
        danger: { value: 0 },
      },
      vertexShader: `varying vec2 vUv; void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec2 vUv;uniform sampler2D tDiffuse;uniform float clock,danger;
   void main(){vec2 p=vUv-.5;float r=dot(p,p);vec2 split=p*(r*.042+.012*max(0.,danger-1.))*danger;
   vec3 c=texture2D(tDiffuse,vUv).rgb;
   c.r=texture2D(tDiffuse,vUv+split).r;c.b=texture2D(tDiffuse,vUv-split).b;
   float l=dot(c,vec3(.2126,.7152,.0722));
   c=mix(vec3(l),c,.87)*vec3(.955,1.01,1.04);
   c*=1.-smoothstep(.045,.57,r)*(.59+.16*danger);
   float grain=fract(52.982*fract(dot(gl_FragCoord.xy+fract(clock)*477.,vec2(.06711,.005837))));
   gl_FragColor=vec4(c+(grain-.5)*(.033+.055*danger),1.);}`,
    });
    composer.addPass(grade);
  }
  return {
    resize(enabled) {
      active = enabled;
      if (active && !composer) init(true);
      scene.environment = active ? environment.texture : null;
      if (active)
        composer.setSize(renderer.domElement.width, renderer.domElement.height);
    },
    draw(t, distance, fatal = false) {
      if (!active && !fatal) return renderer.render(scene, camera);
      if (!composer) init(false);
      if (!active && fatal) {
        if (
          composer.renderTarget1.width !== renderer.domElement.width ||
          composer.renderTarget1.height !== renderer.domElement.height
        )
          composer.setSize(
            renderer.domElement.width,
            renderer.domElement.height,
          );
        for (const pass of composer.passes)
          if (pass instanceof UnrealBloomPass) pass.enabled = false;
      }
      grade.uniforms.clock.value = t;
      grade.uniforms.danger.value = fatal
        ? 2.1 + 0.45 * Math.sin(t * 39)
        : 1 - T.MathUtils.smoothstep(distance, 1, 10);
      composer.render();
    },
    dispose() {
      environment?.dispose();
      composer?.passes.forEach((pass) => pass.dispose());
      composer?.dispose();
    },
  };
}

// Translucent layers of illuminated air in front of the torch.
export function shaft(camera) {
  const beam = new T.Group();
  camera.add(beam);
  const mat = new T.ShaderMaterial({
    blending: T.AdditiveBlending,
    transparent: true,
    depthWrite: false,
    vertexShader: `varying vec2 st;void main(){st=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec2 st;void main(){float fade=1.-smoothstep(.03,1.,length(st));gl_FragColor=vec4(.94,.91,.8,fade*.005);}`,
  });
  const geo = new T.PlaneGeometry();
  for (let i = 0; i < 12; i++) {
    const z = 0.85 + i * 0.47,
      s = new T.Mesh(geo, mat);
    s.position.set(0.28 / (z * 1.3), -0.19 / (z * 1.3), -z);
    s.scale.setScalar(z * 0.78);
    beam.add(s);
  }
  return beam;
}
