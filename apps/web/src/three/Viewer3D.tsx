import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef, type RefObject } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Html, OrbitControls } from "@react-three/drei";
import { BufferAttribute, BufferGeometry, Color, DoubleSide, Group, ShaderMaterial, Shape, ShapeGeometry, Vector2, Vector3 } from "three";
import { lineId, type ContentPack, type Locale } from "@dunialab/content";
import { Listen } from "../components/Listen.js";
import { voice } from "../lib/voice.js";
import { t } from "../lib/packs.js";
import { device3d } from "../lib/device3d.js";
import { chooseTier, distanceFor } from "./plan.js";
import { loadScene, type LoadedScene } from "./load.js";
import { localFrame, lonToTileX, latToTileY, tileXToLon, tileYToLat, type LonLat } from "./geo.js";
import { journeyOf, stageAt, type RiverStage } from "./river-journey.js";
import { readSoundOn, saveSoundOn, WaterSound } from "./water-sound.js";
import { StopQuestion } from "./StopQuestion.js";
import type { KeyValueStorage } from "../lib/queue.js";
import { buildGrid, buildRibbon, lakeShapePoints, sampleGrid, smoothLine } from "./terrain.js";
import "./viewer.css";

interface Props {
  pack: ContentPack;
  featureId: string | null;
  locale: Locale;
  storage: KeyValueStorage;
  onClose(): void;
  onSelect(featureId: string | null): void;
}

const vertexShader = `
#include <common>
#include <logdepthbuf_pars_vertex>
attribute float aHeight; attribute float aSkirt;
uniform float uExag; uniform float uBase;
varying vec2 vUv; varying float vSkirt; varying float vDist;
void main() {
  vec3 p = position;
  p.y = mix(aHeight * uExag, uBase, aSkirt);
  vUv = uv; vSkirt = aSkirt;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  vDist = -mv.z;
  gl_Position = projectionMatrix * mv;
  #include <logdepthbuf_vertex>
}`;
const fragmentShader = `
#include <logdepthbuf_pars_fragment>
uniform sampler2D uAlbedo; uniform sampler2D uShade;
uniform vec3 uFog; uniform float uFogNear; uniform float uFogFar;
varying vec2 vUv; varying float vSkirt; varying float vDist;
void main() {
  #include <logdepthbuf_fragment>
  vec3 c = texture2D(uAlbedo, vUv).rgb * texture2D(uShade, vUv).r * 1.18;
  c = mix(c, c * 0.45 + vec3(0.18, 0.13, 0.09), vSkirt);
  float f = smoothstep(uFogNear, uFogFar, vDist) * 0.55;
  gl_FragColor = vec4(mix(c, uFog, f), 1.0);
}`;

/** Water with arrows on it, pointing downstream. In front of `uFront` there is no water yet. All distances in km. */
const riverVertex = `
#include <common>
#include <logdepthbuf_pars_vertex>
attribute float aHeight; attribute float aAlong; attribute float aSide; attribute vec3 aMiddle;
uniform float uWide; uniform float uExag; uniform float uNearer;
varying float vAlong; varying float vSide;
void main() {
  vAlong = aAlong; vSide = aSide;
  vec3 p = mix(aMiddle, position, uWide); p.y = aHeight * uExag;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  // The land is drawn coarser than the river. A little nearer to the eye, the water looks the same size and is not buried by it.
  mv.xyz *= 1.0 - min(0.5, uNearer / length(mv.xyz));
  gl_Position = projectionMatrix * mv;
  #include <logdepthbuf_vertex>
}`;
const riverFragment = `
#include <logdepthbuf_pars_fragment>
uniform float uFront; uniform float uFoam; uniform float uTime; uniform float uStep;
varying float vAlong; varying float vSide;
void main() {
  if (vAlong > uFront) discard;
  #include <logdepthbuf_fragment>
  float side = abs(vSide);
  float wave = fract((vAlong + side * uStep * 0.3) / uStep - uTime);
  float arrow = smoothstep(0.55, 0.9, wave) * (1.0 - smoothstep(0.94, 1.0, wave));
  vec3 c = mix(vec3(0.13, 0.44, 0.78), vec3(0.20, 0.56, 0.88), 1.0 - side);
  c = mix(c, vec3(0.80, 0.93, 1.0), arrow * 0.6);
  c = mix(c, vec3(1.0), uFoam * smoothstep(uFront - uStep * 0.5, uFront, vAlong));
  gl_FragColor = vec4(c, 1.0);
}`;
/** Arrows passing one spot in a second. */
const FLOW = 0.7;

function makeScene(data: LoadedScene) {
  const { plan, manifest } = data;
  const { toLocal } = localFrame(plan.focus);
  const uExag = { value: plan.exaggeration.from };
  const uTime = { value: 0 };
  const sources = plan.patch
    ? [{
        dir: plan.patch.dir,
        size: plan.patch.heightSize,
        at: (u: number, v: number): LonLat => {
          const [[w, s], [e, n]] = plan.patch!.bounds;
          return [w + u * (e - w), n - v * (n - s)];
        },
        uv: ([lon, lat]: LonLat): [number, number] => {
          const [[w, s], [e, n]] = plan.patch!.bounds;
          return [(lon - w) / (e - w), (n - lat) / (n - s)];
        },
      }]
    : plan.tiles.map(({ x, y, z }) => ({
        dir: `tiles/${z}/${x}/${y}`,
        size: plan.mode === "overview" ? manifest.overview.heightSize : manifest.regional.heightSize,
        at: (u: number, v: number): LonLat => [tileXToLon(x + u, z), tileYToLat(y + v, z)],
        uv: ([lon, lat]: LonLat): [number, number] => [lonToTileX(lon, z) - x, latToTileY(lat, z) - y],
      }));
  const terrains = sources.map((source) => {
    const grid = data.grids.get(`${source.dir}/h.webp`)!;
    if (grid.size !== source.size) throw new Error("Height grid does not match the manifest");
    const arrays = buildGrid({ ...grid, stride: plan.meshStride, lonLatAt: source.at, toLocal, withSkirt: !!plan.patch });
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new BufferAttribute(arrays.positions, 3));
    geometry.setAttribute("aHeight", new BufferAttribute(arrays.heightsKm, 1));
    geometry.setAttribute("aSkirt", new BufferAttribute(arrays.skirt, 1));
    geometry.setAttribute("uv", new BufferAttribute(arrays.uvs, 2));
    geometry.setIndex(new BufferAttribute(arrays.indices, 1));
    const base = { value: 0 };
    const material = new ShaderMaterial({
      vertexShader, fragmentShader,
      uniforms: {
        uExag, uBase: base,
        uAlbedo: { value: data.textures.get(`${source.dir}/albedo.webp`)! },
        uShade: { value: data.textures.get(`${source.dir}/shade.webp`)! },
        uFog: { value: new Color().setRGB(207 / 255, 224 / 255, 234 / 255) },
        uFogNear: { value: plan.camera.distanceKm * 0.9 },
        uFogFar: { value: plan.camera.distanceKm * 3.5 },
      },
    });
    const minimum = grid.heights.reduce((min, h) => Math.min(min, h), Infinity) / 1000;
    return { geometry, material, base, minimum };
  });
  const heightAt = (point: LonLat) => {
    for (const source of sources) {
      const [u, v] = source.uv(point);
      if (u >= 0 && u <= 1 && v >= 0 && v <= 1) {
        const grid = data.grids.get(`${source.dir}/h.webp`)!;
        return sampleGrid(grid.heights, grid.size, u, v) / 1000;
      }
    }
    // Missing tiles are open sea, and overview labels can be outside an HD patch.
    return 0;
  };
  const lakes = data.lakes.lakes.filter((lake) => plan.lakeIds.includes(lake.featureId)).map((lake) => ({
    ...lake,
    geometry: new ShapeGeometry(new Shape(lakeShapePoints(lake.outline, toLocal).map(([x, y]) => new Vector2(x, y)))).rotateX(-Math.PI / 2),
    group: new Group(),
  }));
  const rivers = data.rivers.rivers.filter((river) => plan.riverIds.includes(river.featureId)).map((river) => {
    const width = (w: number) => plan.mode === "overview" ? 2.5 + 4 * w : plan.mode === "region" ? 0.4 + 1.2 * w : 0.15 + 0.5 * w;
    const line = plan.mode === "overview" ? smoothLine(river.points, 4) : river.points;
    const arrays = buildRibbon(line, toLocal, width, 6);
    const middle = buildRibbon(line, toLocal, () => 0);
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new BufferAttribute(arrays.positions, 3));
    geometry.setAttribute("aHeight", new BufferAttribute(arrays.heightsKm, 1));
    geometry.setAttribute("aMiddle", new BufferAttribute(middle.positions, 3));
    geometry.setAttribute("aAlong", new BufferAttribute(arrays.along, 1));
    geometry.setAttribute("aSide", new BufferAttribute(arrays.side, 1));
    geometry.setIndex(new BufferAttribute(arrays.indices, 1));
    const front = { value: 1e9 };
    const foam = { value: 0 };
    const wide = { value: 1 };
    const step = { value: plan.mode === "overview" ? 16 : plan.mode === "region" ? 5 : 2 };
    const material = new ShaderMaterial({
      uniforms: { uExag, uTime, uFront: front, uFoam: foam, uWide: wide, uStep: step, uNearer: { value: plan.mode === "overview" ? 8 : plan.mode === "region" ? 2 : 0.5 } }, side: DoubleSide, vertexShader: riverVertex, fragmentShader: riverFragment,
    });
    return { featureId: river.featureId, points: line, geometry, material, front, foam, wide };
  });
  const labels = plan.labels.map((label) => {
    const group = new Group();
    const [x, z] = toLocal(label.anchor);
    group.position.set(x, 0, z);
    return { ...label, group, height: heightAt(label.anchor) };
  });
  const followed = plan.journey && rivers.find((r) => r.featureId === plan.journey!.featureId);
  // The water waits at the source while the land rises.
  if (followed) followed.front.value = 0;
  const trip = followed ? { ...journeyOf(followed.points, toLocal), front: followed.front, foam: followed.foam, wide: followed.wide } : null;
  return {
    terrains, lakes, rivers, labels, uExag, uTime, trip, focusHeight: heightAt(plan.focus),
    dispose() {
      for (const mesh of [...terrains, ...rivers]) { mesh.geometry.dispose(); mesh.material.dispose(); }
      for (const lake of lakes) lake.geometry.dispose();
    },
  };
}

/** Following the river's water, looking at its mouth, or seeing all of it. */
type Trip = { view: "follow" | "whole"; start: number; /** Stop on the way to ask. */ asks: boolean };
/** Gliding between the whole river and the water, in ms. */
const GLIDE = 2500;
/** Looking at all of a river sounds and reads like the middle of it. */
const WHOLE = 0.55;
const FOLLOW = { distanceKm: 110, pitchDeg: 38 };

function Scene({ data, locale, trip, stopAt, still, onFlow, onSelect, container, labelPortal, onError }: {
  data: LoadedScene; locale: Locale; trip: Trip; /** The water waits here, 0 to 1. */ stopAt: number; still: boolean; onFlow(progress: number): void; onSelect: Props["onSelect"];
  container: RefObject<HTMLDivElement | null>; labelPortal: RefObject<HTMLDivElement | null>; onError(): void;
}) {
  const { plan } = data;
  const scene = useMemo(() => makeScene(data), [data]);
  const { camera, gl, size } = useThree();
  const wholeKm = distanceFor(plan, size.width / size.height);
  const controls = useRef<ComponentRef<typeof OrbitControls>>(null);
  const elapsed = useRef(0);
  const frames = useRef(0);
  const finished = useRef(false);
  const going = useRef<{ trip: Trip; ms: number; from: Vector3; fromTarget: Vector3; done: boolean } | null>(null);
  useEffect(() => {
    for (const texture of data.textures.values()) {
      texture.anisotropy = gl.capabilities.getMaxAnisotropy();
      texture.needsUpdate = true;
    }
    const lost = (event: Event) => { event.preventDefault(); onError(); };
    gl.domElement.addEventListener("webglcontextlost", lost);
    return () => { gl.domElement.removeEventListener("webglcontextlost", lost); scene.dispose(); };
  }, [data, gl, scene, onError]);

  useFrame((_, delta) => {
    if (!finished.current) {
      // Start from flat on the first frame, even when shader compilation took a while.
      if (frames.current > 0) elapsed.current += delta * 1000;
      const progress = plan.exaggeration.durationMs === 0 ? 1 : Math.min(1, elapsed.current / plan.exaggeration.durationMs);
      const eased = 1 - (1 - progress) ** 3;
      const exag = plan.exaggeration.from + (plan.exaggeration.to - plan.exaggeration.from) * eased;
      scene.uExag.value = exag;
      for (const terrain of scene.terrains) terrain.base.value = terrain.minimum * exag - 0.6;
      for (const lake of scene.lakes) lake.group.position.y = (lake.surfaceMetres + 4) / 1000 * exag;
      for (const label of scene.labels) label.group.position.y = label.height * exag + (plan.mode === "overview" ? 15 : plan.mode === "region" ? 3 : 0.8);
      const distance = wholeKm * (1 + 0.8 * (1 - eased));
      const pitch = (plan.camera.pitchDeg + 20 * (1 - eased)) * Math.PI / 180;
      const heading = plan.camera.headingDeg * Math.PI / 180;
      const height = scene.focusHeight * exag;
      camera.position.set(Math.sin(heading) * Math.cos(pitch) * distance, height + Math.sin(pitch) * distance, Math.cos(heading) * Math.cos(pitch) * distance);
      camera.lookAt(0, height, 0);
      if (controls.current) {
        controls.current.target.set(0, height, 0);
        controls.current.enabled = progress === 1;
        controls.current.update();
      }
      if (container.current) container.current.dataset.exaggeration = exag.toFixed(2);
      finished.current = progress === 1;
    } else if (scene.trip && controls.current) {
      const journey = scene.trip;
      const now = controls.current;
      if (going.current?.trip !== trip) going.current = { trip, ms: 0, from: camera.position.clone(), fromTarget: now.target.clone(), done: false };
      const go = going.current!;
      if (!go.done) {
        const asks = trip.view === "follow" && stopAt < 1;
        go.ms += Math.min(delta, 0.1) * 1000; // a slow phone sees all of it, only later
        if (asks) go.ms = Math.min(go.ms, stopAt * plan.journey!.durationMs);
        const follow = trip.view === "follow";
        const progress = follow ? Math.min(1, go.ms / plan.journey!.durationMs) : 1;
        const at = journey.at(progress);
        const target = follow ? new Vector3(at.x, at.heightKm * scene.uExag.value, at.z) : new Vector3(0, scene.focusHeight * scene.uExag.value, 0);
        const view = follow ? FOLLOW : { ...plan.camera, distanceKm: wholeKm };
        const pitch = view.pitchDeg * Math.PI / 180;
        const heading = follow ? at.heading : -plan.camera.headingDeg * Math.PI / 180;
        const place = new Vector3(-Math.sin(heading) * Math.cos(pitch), Math.sin(pitch), Math.cos(heading) * Math.cos(pitch)).multiplyScalar(view.distanceKm).add(target);
        const t = Math.min(1, go.ms / GLIDE);
        const glide = t * t * (3 - 2 * t);
        now.minDistance = FOLLOW.distanceKm * 0.25;
        now.target.lerpVectors(go.fromTarget, target, glide);
        camera.position.lerpVectors(go.from, place, glide);
        camera.lookAt(now.target);
        // Close up, a river drawn as wide as on the whole map would look like a lake.
        journey.wide.value += ((follow ? 0.55 : 1) - journey.wide.value) * glide;
        journey.front.value = progress === 1 ? 1e9 : at.km;
        journey.foam.value = progress === 1 ? 0 : 1;
        go.done = progress === 1 && t === 1;
        now.enabled = go.done;
        if (container.current) Object.assign(container.current.dataset, { flowProgress: progress.toFixed(3), trip: go.done ? "arrived" : "moving" });
        onFlow(follow ? progress : WHOLE);
      }
    }
    if (!still) scene.uTime.value = (scene.uTime.value + delta * FLOW) % 1;
    // The previous frame has been rendered by Fiber before readiness is advertised.
    if (frames.current++ > 0 && container.current) container.current.dataset.sceneReady = "true";
  });

  return <>
    <OrbitControls ref={controls} makeDefault enabled={plan.exaggeration.durationMs === 0} enablePan={false}
      minDistance={plan.camera.distanceKm * 0.25} maxDistance={wholeKm * 2.5} maxPolarAngle={Math.PI * 80 / 180} />
    {scene.terrains.map((mesh, i) => <mesh key={i} geometry={mesh.geometry} material={mesh.material} frustumCulled={false} dispose={null} />)}
    {/* Painted first and never in front: so large a sheet is not exact enough in depth, and hid land a few metres high. */}
    {plan.mode !== "patch" && <mesh renderOrder={-1} rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.005, 0]}>
      <planeGeometry args={[12000, 12000]} /><meshBasicMaterial depthWrite={false} color={new Color().setRGB(52 / 255, 104 / 255, 152 / 255)} />
    </mesh>}
    {scene.lakes.map((lake) => <primitive object={lake.group} key={lake.featureId}>
      <mesh geometry={lake.geometry} frustumCulled={false}><meshBasicMaterial color={new Color().setRGB(61 / 255, 132 / 255, 198 / 255)} opacity={0.85} transparent /></mesh>
    </primitive>)}
    {scene.rivers.map((river, i) => <mesh key={i} geometry={river.geometry} material={river.material} frustumCulled={false} dispose={null} />)}
    {scene.labels.map((label) => <primitive object={label.group} key={label.featureId}>
      <Html center {...(labelPortal.current ? { portal: { current: labelPortal.current } } : {})} zIndexRange={[20, 0]}>
        <button className="viewer3d-label" onClick={() => onSelect(label.featureId)}>{t(label.text, locale)}</button>
      </Html>
    </primitive>)}
  </>;
}

const STAGES: Record<RiverStage, (endsIn: "sea" | "lake", sw: boolean) => string> = {
  source: (_, sw) => (sw ? "Hapa ndipo mto unaanzia: chanzo chake." : "This is where the river starts: its source."),
  flowing: (_, sw) => (sw ? "Maji hutiririka kuelekea chini kila wakati." : "Water always flows downhill."),
  mouth: (endsIn, sw) => endsIn === "sea"
    ? (sw ? "Huu ndio mlango wa mto: hapa unaingia baharini." : "This is the river's mouth: here it meets the sea.")
    : (sw ? "Huu ndio mlango wa mto: hapa unaingia ziwani." : "This is the river's mouth: here it meets the lake."),
};

export default function Viewer3D({ pack, featureId, locale, storage, onClose, onSelect }: Props) {
  const sw = locale === "sw";
  const [trip, setTrip] = useState<Trip>({ view: "follow", start: 0, asks: false });
  /** Questions answered on this journey, and whether the water has reached the next one. */
  const [answered, setAnswered] = useState(0);
  const [waiting, setWaiting] = useState(false);
  const [stage, setStage] = useState<RiverStage>("source");
  const [soundOn, setSoundOn] = useState(() => readSoundOn(storage));
  const [voiceOn, setVoiceOn] = useState(false);
  const sound = useRef<WaterSound | null>(null);
  const still = useMemo(() => matchMedia("(prefers-reduced-motion: reduce)").matches, []);
  const stopAt = useRef(Infinity);
  const onFlow = useCallback((progress: number) => {
    sound.current?.flow(progress);
    setStage(stageAt(progress));
    setWaiting(progress >= stopAt.current - 1e-6);
  }, []);
  const [data, setData] = useState<LoadedScene | null>(null);
  const [error, setError] = useState(false);
  const [notices, setNotices] = useState(false);
  const container = useRef<HTMLDivElement>(null);
  const labelPortal = useRef<HTMLDivElement>(null);
  const tier = chooseTier(device3d());
  const onError = useMemo(() => () => setError(true), []);
  useEffect(() => {
    const controller = new AbortController();
    let loaded: LoadedScene | undefined;
    void loadScene(pack, featureId, tier, matchMedia("(prefers-reduced-motion: reduce)").matches, controller.signal).then((value) => {
      if (controller.signal.aborted) { value.dispose(); return; }
      loaded = value;
      setData(value);
    }, (cause: unknown) => {
      if (!controller.signal.aborted) { console.error(cause); setError(true); }
    });
    return () => { controller.abort(); loaded?.dispose(); };
  }, [pack, featureId, tier]);

  const kind = error ? null : data?.plan.sound ?? null;
  const journey = error ? null : data?.plan.journey ?? null;
  const stops = error || !featureId ? undefined : data?.plan.feature?.stops;
  const stopProgress = useMemo(() => {
    const line = journey && data!.rivers.rivers.find((r) => r.featureId === journey.featureId);
    if (!stops || !line) return [];
    const course = journeyOf(line.points, localFrame(data!.plan.focus).toLocal);
    // Not before the view has glided to the water.
    return stops.map((s) => Math.max(GLIDE / journey.durationMs, course.progressTo(s.at)));
  }, [stops, journey, data]);
  const asking = trip.asks ? stops?.[answered] : undefined;
  stopAt.current = asking && journey ? stopProgress[answered]! : Infinity;
  const begin = (asks: boolean) => { setStage("source"); setAnswered(0); setWaiting(false); setTrip({ view: "follow", start: trip.start + 1, asks }); };
  useEffect(() => {
    if (!kind) return;
    try { sound.current = new WaterSound(kind); } catch (cause) { console.warn("No water sound on this phone", cause); return; }
    if (!journey) sound.current.flow(WHOLE);
    return () => { sound.current?.close(); sound.current = null; };
  }, [kind, journey]);
  useEffect(() => {
    // A voice reading is never talked over, and a page out of sight is silent.
    const update = () => sound.current?.play(soundOn && !voiceOn && document.visibilityState === "visible");
    update();
    document.addEventListener("visibilitychange", update);
    return () => document.removeEventListener("visibilitychange", update);
  }, [kind, journey, soundOn, voiceOn]);

  return <div ref={container} className="viewer3d" data-mode={data?.plan.mode} data-exaggeration={data?.plan.exaggeration.from.toFixed(2)}>
    <div className="viewer3d-actions">
      <button onClick={onClose}>{locale === "sw" ? "Rudi kwenye ramani" : "Back to map"}</button>
      {featureId && <button onClick={() => onSelect(null)}>{locale === "sw" ? "Ramani nzima" : "Whole map"}</button>}
      {kind && <button aria-pressed={soundOn} onClick={() => { saveSoundOn(storage, !soundOn); setSoundOn(!soundOn); }}>
        {soundOn ? (sw ? "🔊 Sauti ya maji: imewashwa" : "🔊 Water sound: on") : (sw ? "🔇 Sauti ya maji: imezimwa" : "🔇 Water sound: off")}</button>}
    </div>
    {error ? <p className="viewer3d-status" role="alert">{locale === "sw" ? "3D haipatikani kwa ramani hii kwa sasa" : "3D is not available for this map yet"}</p>
      : data ? <div className="viewer3d-canvas"><div className="viewer3d-labels" ref={labelPortal} /><Canvas flat linear dpr={[1, tier === "high" ? 2 : 1.5]}
          gl={{ antialias: tier !== "low", alpha: true, logarithmicDepthBuffer: true }} camera={{ fov: 45, near: 0.1, far: 6000 }}>
          <Scene data={data} locale={locale} trip={trip} stopAt={stopAt.current} still={still} onFlow={onFlow} onSelect={onSelect} container={container} labelPortal={labelPortal} onError={onError} />
        </Canvas></div>
      : <p className="viewer3d-status" role="status">{locale === "sw" ? "Inapakia 3D..." : "Loading 3D..."}</p>}
    {data && <section className="viewer3d-card">
      <strong>{t(data.plan.title, locale)}</strong>
      {journey && <div className="viewer3d-trip">
        <p role="status">{STAGES[stage](journey.endsIn, sw)}</p>
        {trip.view === "follow" && <button onClick={() => setTrip({ view: "whole", start: trip.start + 1, asks: false })}>{sw ? "Ona mto wote" : "See the whole river"}</button>}
        {(trip.view === "whole" || stage === "mouth") && <button className="primary" onClick={() => begin(false)}>{sw ? "▶ Fuata mto" : "▶ Follow the river"}</button>}
      </div>}
      {stops && (!trip.asks
        ? <button className="primary" onClick={() => begin(true)}>{sw ? "❓ Safiri na maswali" : "❓ Travel with questions"}</button>
        : asking
          ? (waiting || !journey) && <StopQuestion key={asking.id} stop={asking} locale={locale} count={sw ? `Swali la ${answered + 1} kati ya ${stops.length}` : `Question ${answered + 1} of ${stops.length}`}
              onGo={() => { setWaiting(false); setAnswered(answered + 1); }} />
          : (!journey || stage === "mouth") && <p role="status"><strong>{sw ? "Umefika mwisho wa maswali. Hongera!" : "You answered every question on the way. Well done!"}</strong> <button onClick={() => begin(true)}>{sw ? "Tena" : "Again"}</button></p>)}
      {data.plan.facts.map((fact, i) => <p key={i}>{t(fact, locale)}</p>)}
      {featureId && <Listen key={`${featureId}.${locale}`} src={voice(pack.id, lineId.place(featureId), locale)} locale={locale} onVoice={setVoiceOn} />}
      <p className="muted">{t(data.plan.exaggerationNote, locale)}</p>
      <button className="chip" aria-expanded={notices} onClick={() => setNotices(!notices)}>{locale === "sw" ? "Data ya ramani" : "Map data"}</button>
      {notices && <ul>{data.manifest.sources.flatMap((source) => source.notices).map((notice, i) => <li key={i}>{notice}</li>)}</ul>}
    </section>}
  </div>;
}
