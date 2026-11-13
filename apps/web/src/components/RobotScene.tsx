import { useEffect, useRef, useState } from 'react';
import { MarkerBot } from './MarkerBot.tsx';
import { ROBOT_CUE_EVENT as CUE, type RobotCue } from '../lib/robotCue.ts';

// 3D model: "NEXBOT - robot character concept" by bhavya.suri2004 (Spline Community),
// exported as GLB and shown with three.js. The file has no materials, so we add our own.
const MODEL = '/models/nexbot.glb';

function wants3d(): boolean {
  if (typeof window === 'undefined') return false;
  const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const wide = window.matchMedia?.('(min-width: 861px)').matches;
  return !still && !!wide;
}

/** The 3D robot, with our drawn robot as the fallback. */
export function RobotScene() {
  const [show3d] = useState(wants3d);
  const [ready, setReady] = useState(false);
  const host = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = host.current;
    if (!show3d || !el) return;
    let stopped = false;
    let teardown = () => {};

    // three.js is loaded only here, so the rest of the app does not carry it
    void (async () => {
      const THREE = await import('three');
      const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js');
      const { RoomEnvironment } = await import('three/examples/jsm/environments/RoomEnvironment.js');
      if (stopped) return;

      const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      el.appendChild(renderer.domElement);

      const scene = new THREE.Scene();
      const pmrem = new THREE.PMREMGenerator(renderer);
      scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      scene.environmentIntensity = 0.4;

      // studio lighting: soft key from the front left, two cool rim lights from behind
      const key = new THREE.DirectionalLight(0xffffff, 2.2);
      key.position.set(-3, 4, 6);
      const rimL = new THREE.DirectionalLight(0xbfcaff, 3.2);
      rimL.position.set(-6, 3, -5);
      const rimR = new THREE.DirectionalLight(0xffffff, 2.6);
      rimR.position.set(6, 4, -4);
      const fill = new THREE.DirectionalLight(0xffffff, 1.2);
      fill.position.set(0, 10, 1);
      scene.add(key, rimL, rimR, fill);

      const gltf = await new GLTFLoader().loadAsync(MODEL);
      if (stopped) {
        renderer.dispose();
        return;
      }

      // drop the camera and light that came with the export
      const extras: InstanceType<typeof THREE.Object3D>[] = [];
      gltf.scene.traverse((o) => {
        if ((o as { isCamera?: boolean }).isCamera || (o as { isLight?: boolean }).isLight) extras.push(o);
      });
      extras.forEach((o) => o.removeFromParent());

      // glossy black shell, slightly lighter joints
      const shell = new THREE.MeshPhysicalMaterial({
        color: 0x050506,
        metalness: 0.4,
        roughness: 0.3,
        clearcoat: 1,
        clearcoatRoughness: 0.12,
      });
      const joint = new THREE.MeshPhysicalMaterial({ color: 0x1a1c20, metalness: 0.9, roughness: 0.3 });
      const visor = new THREE.MeshPhysicalMaterial({
        color: 0x111216,
        metalness: 1,
        roughness: 0.06,
        clearcoat: 1,
        clearcoatRoughness: 0.02,
      });
      const isJoint = (o: { name: string; parent: { name: string } | null }) =>
        /cylinder|ellipse|neck|elbow|pelvic|rectangle|group/i.test(`${o.name} ${o.parent?.name ?? ''}`);
      gltf.scene.traverse((o) => {
        const mesh = o as InstanceType<typeof THREE.Mesh>;
        if (!mesh.isMesh) return;
        if (mesh.name === 'Head_2') mesh.material = visor;
        else mesh.material = isJoint(mesh) ? joint : shell;
      });

      // face: silver at the front, black cap on top (painted per vertex, no texture needed)
      visor.color.set(0xffffff);
      visor.vertexColors = true;
      const headMesh = gltf.scene.getObjectByName('Head_2') as InstanceType<typeof THREE.Mesh> | undefined;
      const eyeMats: InstanceType<typeof THREE.Material>[] = [];
      const eyes: InstanceType<typeof THREE.Mesh>[] = [];
      if (headMesh) {
        const g = headMesh.geometry;
        const pos = g.attributes.position;
        const nor = g.attributes.normal;
        g.computeBoundingBox();
        const bb = g.boundingBox!;
        const colors = new Float32Array(pos.count * 3);
        for (let i = 0; i < pos.count; i++) {
          const h = (pos.getY(i) - bb.min.y) / (bb.max.y - bb.min.y);
          const front = THREE.MathUtils.smoothstep(nor.getZ(i), 0.1, 0.7);
          const lower = 1 - THREE.MathUtils.smoothstep(h, 0.42, 0.62);
          const c = 0.03 + front * lower * 0.85;
          colors.set([c, c, c * 1.03], i * 3);
        }
        g.setAttribute('color', new THREE.BufferAttribute(colors, 3));

        // two dotted LED eyes, stuck to the face where a ray from the front hits it
        const dots = document.createElement('canvas');
        dots.width = 96;
        dots.height = 48;
        const ctx = dots.getContext('2d')!;
        ctx.fillStyle = '#ffffff';
        for (let r = 0; r < 4; r++)
          for (let c = 0; c < 8; c++) {
            ctx.beginPath();
            ctx.arc(6 + c * 12, 6 + r * 12, 3.8, 0, Math.PI * 2);
            ctx.fill();
          }
        const tex = new THREE.CanvasTexture(dots);
        tex.colorSpace = THREE.SRGBColorSpace;
        const probe = new THREE.Mesh(g);
        probe.updateMatrixWorld(true);
        const ray = new THREE.Raycaster();
        const w = bb.max.x - bb.min.x;
        const eyeY = bb.min.y + (bb.max.y - bb.min.y) * 0.52;
        for (const side of [-1, 1]) {
          ray.set(new THREE.Vector3(side * w * 0.19, eyeY, bb.max.z + 50), new THREE.Vector3(0, 0, -1));
          const hit = ray.intersectObject(probe)[0];
          if (!hit?.face) continue;
          const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, toneMapped: false, color: 0xffffff, depthWrite: false });
          eyeMats.push(mat);
          const eye = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.26, w * 0.13), mat);
          eye.position.copy(hit.point).addScaledVector(hit.face.normal, 1.2);
          eye.lookAt(eye.position.clone().add(hit.face.normal));
          headMesh.add(eye);
          eyes.push(eye);
        }
      }

      const bot = gltf.scene.getObjectByName('Bot') ?? gltf.scene;
      const head = gltf.scene.getObjectByName('Head');
      const headRest = head ? head.rotation.clone() : null;

      // both arms are named the same (the right one is a mirrored copy), so collect them
      type Joint = { node: InstanceType<typeof THREE.Object3D>; rest: InstanceType<typeof THREE.Quaternion> };
      const joints = (name: string): Joint[] => {
        const out: Joint[] = [];
        gltf.scene.traverse((o) => {
          if (o.name === name || o.name.startsWith(`${name}_`)) out.push({ node: o, rest: o.quaternion.clone() });
        });
        return out;
      };
      const shoulders = joints('arm');
      const elbows = joints('elbow');
      const wrists = joints('forearm');
      const q = new THREE.Quaternion();
      const turn = new THREE.Euler();
      // bend a joint away from its resting pose, in its own frame (x: forward, z: outward)
      const pose = (j: Joint, x: number, z: number) => {
        j.node.quaternion.copy(j.rest).multiply(q.setFromEuler(turn.set(x, 0, z)));
      };

      // centre the robot and point the camera at it
      const pivot = new THREE.Group();
      pivot.add(gltf.scene);
      scene.add(pivot);
      scene.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(bot);
      const size = box.getSize(new THREE.Vector3());
      const centre = box.getCenter(new THREE.Vector3());
      gltf.scene.position.sub(centre);

      // frame from the head to the hips, like a portrait
      const camera = new THREE.PerspectiveCamera(26, 1, 1, size.y * 20);
      const shown = size.y * 0.66;
      const aimY = size.y * 0.5 - shown * 0.5 + size.y * 0.02;
      const fit = (shown * 0.5) / Math.tan(THREE.MathUtils.degToRad(26 / 2));
      // intro: start close on the face, then pull back to the full pose
      const endPos = new THREE.Vector3(0, aimY + size.y * 0.04, fit * 1.2);
      const endLook = new THREE.Vector3(0, aimY, 0);
      scene.updateMatrixWorld(true);
      const faceBox = head ? new THREE.Box3().setFromObject(head) : null;
      const faceY = faceBox ? faceBox.getCenter(new THREE.Vector3()).y : aimY + size.y * 0.3;
      const startPos = new THREE.Vector3(0, faceY, fit * 0.32);
      const startLook = new THREE.Vector3(0, faceY, 0);
      const look = new THREE.Vector3();
      camera.position.copy(startPos);
      camera.lookAt(startLook);

      const resize = () => {
        const w = el.clientWidth;
        const h = el.clientHeight;
        if (!w || !h) return;
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
      };
      const ro = new ResizeObserver(resize);
      ro.observe(el);
      resize();

      // the robot turns a little toward the pointer and floats gently
      // where the pointer is, measured from the robot itself, so it looks at the cursor
      const target = { x: 0, y: 0 };
      const smooth = { x: 0, y: 0 };
      const onMove = (e: PointerEvent) => {
        const r = el.getBoundingClientRect();
        const cx = r.left + r.width / 2;
        const cy = r.top + r.height * 0.3;
        target.x = THREE.MathUtils.clamp((e.clientX - cx) / (window.innerWidth * 0.5), -1, 1);
        target.y = THREE.MathUtils.clamp((e.clientY - cy) / (window.innerHeight * 0.6), -1, 1);
      };
      // drift back to the middle when the pointer leaves the window
      const onLeave = () => {
        target.x = 0;
        target.y = 0;
      };
      // cues from the page: hold a gaze, or play a short head gesture
      let gaze: { x: number; y: number } | null = null;
      let gesture: { kind: 'shake' | 'nod'; start: number } | null = null;
      const onCue = (e: Event) => {
        const cue = (e as CustomEvent<RobotCue>).detail;
        if (cue.type === 'look') gaze = { x: cue.x, y: cue.y };
        else if (cue.type === 'reset') gaze = null;
        else gesture = { kind: cue.type, start: clock.elapsedTime };
      };
      window.addEventListener(CUE, onCue);
      window.addEventListener('pointermove', onMove, { passive: true });
      document.addEventListener('pointerleave', onLeave);

      // blink every few seconds, sometimes twice in a row
      let nextBlink = 2.5;
      let blinkStart = -1;
      let doubleBlink = false;
      const blinkLength = 0.16;

      const clock = new THREE.Clock();
      let frame = 0;
      const tick = () => {
        const dt = Math.min(clock.getDelta(), 0.05);
        const t = clock.elapsedTime;
        // ease toward the pointer the same way at any frame rate
        const aim = gaze ?? target;
        smooth.x = THREE.MathUtils.damp(smooth.x, aim.x, 3.2, dt);
        smooth.y = THREE.MathUtils.damp(smooth.y, aim.y, 3.2, dt);
        // a head shake or nod fades out over 0.9 seconds
        let shakeY = 0;
        let nodX = 0;
        if (gesture) {
          const g = t - gesture.start;
          if (g > 0.9) gesture = null;
          else {
            const swing = Math.sin(g * Math.PI * 4) * (1 - g / 0.9);
            if (gesture.kind === 'shake') shakeY = swing * 0.35;
            else nodX = Math.abs(swing) * 0.25;
          }
        }
        // hold on the face for a moment, then ease out over about two and a half seconds
        const k = THREE.MathUtils.clamp((t - 0.6) / 2.4, 0, 1);
        const e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
        camera.position.lerpVectors(startPos, endPos, e);
        camera.lookAt(look.lerpVectors(startLook, endLook, e));
        pivot.rotation.y = THREE.MathUtils.damp(pivot.rotation.y, smooth.x * 0.32, 2.5, dt);
        pivot.rotation.x = THREE.MathUtils.damp(pivot.rotation.x, smooth.y * 0.05, 2.5, dt);
        pivot.position.y = Math.sin(t * 1.2) * size.y * 0.012;
        // arms move between open and hands-forward, like the original Spline scene
        const wave = (Math.sin(t * 0.9) + 1) / 2;
        const ease = wave * wave * (3 - 2 * wave);
        const mix = (a: number, b: number) => a + (b - a) * ease;
        shoulders.forEach((j) => pose(j, mix(-0.1, -0.45), mix(0.42, 0.3)));
        elbows.forEach((j) => pose(j, mix(-0.35, -1.15), mix(0.45, 0.2)));
        wrists.forEach((j) => pose(j, mix(0, -0.5), 0));
        if (blinkStart < 0 && t >= nextBlink) {
          blinkStart = t;
          doubleBlink = Math.random() < 0.25;
        }
        let open = 1;
        if (blinkStart >= 0) {
          const b = t - blinkStart;
          const span = doubleBlink ? blinkLength * 2.4 : blinkLength;
          if (b >= span) {
            blinkStart = -1;
            nextBlink = t + 2.5 + Math.random() * 3;
          } else {
            const local = doubleBlink && b > blinkLength * 1.4 ? b - blinkLength * 1.4 : b;
            const phase = Math.min(local / blinkLength, 1);
            open = Math.abs(Math.cos(phase * Math.PI));
          }
        }
        eyes.forEach((eye) => eye.scale.set(1, Math.max(open, 0.08), 1));
        if (head && headRest) {
          // the head leads a little ahead of the body
          head.rotation.y = THREE.MathUtils.damp(head.rotation.y, headRest.y + smooth.x * 0.35 + shakeY, 9, dt);
          head.rotation.x = THREE.MathUtils.damp(head.rotation.x, headRest.x + smooth.y * 0.18 + nodX, 9, dt);
        }
        renderer.render(scene, camera);
        frame = requestAnimationFrame(tick);
      };
      tick();
      setReady(true);

      teardown = () => {
        cancelAnimationFrame(frame);
        window.removeEventListener('pointermove', onMove);
        document.removeEventListener('pointerleave', onLeave);
        window.removeEventListener(CUE, onCue);
        ro.disconnect();
        gltf.scene.traverse((o) => {
          const mesh = o as InstanceType<typeof THREE.Mesh>;
          if (mesh.isMesh) mesh.geometry.dispose();
        });
        shell.dispose();
        joint.dispose();
        visor.dispose();
        eyeMats.forEach((m) => m.dispose());
        pmrem.dispose();
        renderer.dispose();
        renderer.domElement.remove();
      };
    })();

    return () => {
      stopped = true;
      teardown();
    };
  }, [show3d]);

  if (!show3d) return <MarkerBot className="lp-bot" />;
  return <div ref={host} className={`lp-robot ${ready ? 'is-ready' : ''}`} aria-hidden="true" />;
}
