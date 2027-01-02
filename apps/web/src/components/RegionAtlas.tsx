/**
 * A map of a country's regions: tap one and learn about it, or play "find it" (docs/briefs/region-atlas.md).
 * Everything it says about a place comes from the atlas. Practice only: nothing here counts as an answer in a report.
 */
import type { GeoPermissibleObjects } from "d3-geo";
import { createPortal } from "react-dom";
import { useEffect, useMemo, useRef, useState, type PointerEvent as Pointer } from "react";
import { allFigures, cluesOf, figureValue, type Locale, type LocalizedText, type RegionAtlas as Atlas, type RegionShapes } from "@dunialab/content";
import { chooseRound, chooseTrip, compassBetween, FindIt, recordFound, RegionTrip, type Compass, type Neighbours, type TapResult, type TripTap } from "@dunialab/mission";
import basemap from "../assets/basemap.json";
import { boundsOf, centresOf, drawRegions, fiveSteps, namesThatFit } from "../lib/atlas-layout.js";
import { readFound, saveFound } from "../lib/bookmarks.js";
import { dragged, focusOn, WHOLE, zoomed, type View } from "../lib/map-zoom.js";
import { createMapProjection } from "../lib/projection.js";
import type { KeyValueStorage } from "../lib/queue.js";
import { figureText, RegionPage } from "./RegionPage.js";
import "./region-atlas.css";

const WIDTH = 640;
const PAD = 14;
/** Movement beyond this is a drag, not a tap. In pixels. */
const DRAG = 8;
const CLUE_ROUND = 5;
/** Clues a child starts with; each wrong tap brings one more. */
const FIRST_CLUES = 2;
const countries = (basemap as unknown as { features: GeoPermissibleObjects[] }).features;

const COMPASS_SW: Record<Compass, string> = {
  north: "kaskazini", "north-east": "kaskazini-mashariki", east: "mashariki", "south-east": "kusini-mashariki",
  south: "kusini", "south-west": "kusini-magharibi", west: "magharibi", "north-west": "kaskazini-magharibi",
};

interface Data {
  atlas: Atlas;
  shapes: RegionShapes;
  water: { lakes: [number, number][][]; rivers: [number, number][][] };
}
interface Props {
  load(): Promise<Data>;
  locale: Locale;
  learnerId: string;
  storage: KeyValueStorage;
  /** Where the words about a region go: beside the map, or under it on a phone. */
  side: HTMLElement | null;
  onClose(): void;
}

export default function RegionAtlas({ load, ...rest }: Props) {
  const [data, setData] = useState<Data | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let here = true;
    load().then((d) => here && setData(d), (e: unknown) => { console.error(e); if (here) setFailed(true); });
    return () => { here = false; };
  }, [load]);
  if (data) return <AtlasMap {...data} {...rest} />;
  const sw = rest.locale === "sw";
  return (
    <section className="panel">
      {failed ? <p role="alert">{sw ? "Ramani hii haikufunguka. Jaribu tena ukiwa na mtandao." : "This map did not open. Try again when you have a connection."}</p>
        : <p role="status">{sw ? "Inafungua ramani..." : "Opening the map..."}</p>}
      <button onClick={rest.onClose}>{sw ? "Rudi kwenye ramani" : "Back to map"}</button>
    </section>
  );
}

function AtlasMap({ atlas, shapes, water, locale, learnerId, storage, side, onClose }: Omit<Props, "load"> & Data) {
  const sw = locale === "sw";
  const t = (text: LocalizedText) => text[locale];
  const regions = useMemo(() => new Map(atlas.regions.map((r) => [r.id, r])), [atlas]);
  const byName = useMemo(() => [...atlas.regions].sort((a, b) => a.name[locale].localeCompare(b.name[locale], locale)), [atlas, locale]);
  const { drawn, path, project, size, lakes, rivers } = useMemo(() => {
    const bounds = boundsOf(shapes);
    // As tall as these regions need at this width.
    const flat = createMapProjection(bounds, [[PAD, 0], [WIDTH - PAD, 1e6]]).project;
    const height = Math.round(flat(bounds[0])[1] - flat(bounds[1])[1] + 2 * PAD);
    const { path, project } = createMapProjection(bounds, [[PAD, PAD], [WIDTH - PAD, height - PAD]]);
    const line = (points: [number, number][]) => `M${points.map((p) => project(p).map((v) => v.toFixed(1)).join(",")).join("L")}`;
    return { drawn: drawRegions(shapes, project), path, project, size: { width: WIDTH, height }, lakes: water.lakes.map(line), rivers: water.rivers.map(line) };
  }, [shapes, water]);
  const centres = useMemo(() => centresOf(shapes), [shapes]);

  const [record, setRecord] = useState(() => readFound(storage, learnerId, atlas.id));
  const [kept, setKept] = useState(true);
  const [selected, setSelected] = useState<string | null>(null);
  const [game, setGame] = useState<FindIt | null>(null);
  const [result, setResult] = useState<TapResult | null>(null);
  /** The game gives clues instead of a name. */
  const [guessing, setGuessing] = useState(false);
  const [trip, setTrip] = useState<RegionTrip | null>(null);
  const [tripTap, setTripTap] = useState<TripTap | null>(null);
  /** The figure the map is coloured by. */
  const [layer, setLayer] = useState<string | null>(null);
  const playing = game !== null || trip !== null;
  const neighbours = useMemo<Neighbours>(() => Object.fromEntries(Object.entries(shapes.regions).map(([id, r]) => [id, r.neighbours])), [shapes]);
  const clues = useMemo(() => atlas.topics?.some((x) => x.clue) ? new Map(atlas.regions.map((r) => [r.id, cluesOf(atlas, r.id)])) : null, [atlas]);
  const canTravel = useMemo(() => chooseTrip(neighbours, () => 0) !== null, [neighbours]);
  const shades = useMemo(() => layer && fiveSteps(Object.fromEntries(atlas.regions.map((r) => [r.id, figureValue(atlas, layer, r.id)]))), [atlas, layer]);

  const [view, setView] = useState<View>(WHOLE);
  const [moving, setMoving] = useState(false);
  const svg = useRef<SVGSVGElement>(null);
  /** Map units in one pixel of the screen, so names stay the same size on every phone. */
  const [unit, setUnit] = useState(1);
  useEffect(() => {
    const measure = () => setUnit(WIDTH / (svg.current?.clientWidth || WIDTH));
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, []);

  const heading = useRef<HTMLHeadingElement>(null);
  const names = new Set(atlas.regions.filter((r) => record.found.includes(r.id)).map((r) => r.id));
  const look = (id: string) => setView(focusOn(drawn.find((r) => r.id === id)!.box, size));
  const select = (id: string | null) => {
    setSelected(id);
    setView(WHOLE);
    if (id) look(id);
  };
  useEffect(() => {
    if (side) side.scrollTop = 0;
    if (selected) heading.current?.scrollIntoView({ block: "nearest" });
  }, [selected, side]);

  const shown = result?.kind === "wrong" && result.shown;
  const play = (withClues: boolean) => {
    setSelected(null);
    setView(WHOLE);
    setResult(null);
    setGuessing(withClues);
    const ids = atlas.regions.map((r) => r.id);
    setGame(new FindIt(withClues ? chooseRound(ids, { found: [], missed: [] }, Math.random, CLUE_ROUND) : chooseRound(ids, record, Math.random), centres));
  };
  /** Shows where the traveller is, with every place that is next door. */
  const lookAround = (id: string) => {
    const boxes = drawn.filter((r) => r.id === id || neighbours[id]!.includes(r.id)).map((r) => r.box);
    setView(focusOn([[Math.min(...boxes.map((b) => b[0][0])), Math.min(...boxes.map((b) => b[0][1]))], [Math.max(...boxes.map((b) => b[1][0])), Math.max(...boxes.map((b) => b[1][1]))]], size));
  };
  const travel = () => {
    const { from, to } = chooseTrip(neighbours, Math.random)!;
    setSelected(null);
    setTripTap(null);
    setTrip(new RegionTrip(neighbours, from, to));
    setView(WHOLE);
  };
  const leave = (id: string | null) => {
    setGame(null);
    setTrip(null);
    setResult(null);
    select(id);
  };
  const tap = (id: string) => {
    if (trip) {
      const went = trip.tap(id);
      if (!went) return;
      setTripTap(went);
      if (trip.arrived) setView(WHOLE);
      else if (went.kind !== "far") lookAround(trip.at);
      return;
    }
    if (!game) return select(id);
    const asked = game.asked!;
    const answer = game.tap(id);
    if (!answer) return;
    setResult(answer);
    if (answer.kind === "right") {
      if (guessing) return; // not knowing a fact is not the same as not knowing where a place is
      const next = recordFound(record, asked, answer.tries === 1);
      setRecord(next);
      setKept(saveFound(storage, learnerId, atlas.id, next));
    } else if (answer.shown) look(asked);
  };
  // The words above the map grow with each clue, and can push the place being shown off a phone's screen.
  useEffect(() => {
    if (!shown || !svg.current) return;
    const box = svg.current.getBoundingClientRect();
    const below = box.top + box.height / 2 - innerHeight * 0.7;
    if (below > 0) window.scrollBy({ top: below });
  }, [shown]);
  const goOn = () => {
    game!.next();
    setResult(null);
    setView(WHOLE);
  };

  // One finger drags a map that is zoomed in; two fingers zoom it.
  const fingers = useRef(new Map<number, { x: number; y: number }>());
  const moved = useRef(0);
  const down = (e: Pointer) => {
    if (fingers.current.size === 0) moved.current = 0;
    fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
  };
  const move = (e: Pointer) => {
    const before = fingers.current.get(e.pointerId);
    if (!before) return;
    if (e.pointerType === "mouse" && e.buttons === 0) return up(e); // let go outside the map
    const others = [...fingers.current].filter(([id]) => id !== e.pointerId).map(([, p]) => p);
    const now = { x: e.clientX, y: e.clientY };
    fingers.current.set(e.pointerId, now);
    moved.current += Math.hypot(now.x - before.x, now.y - before.y);
    if (moved.current < DRAG) return;
    svg.current!.setPointerCapture(e.pointerId);
    setMoving(true);
    const other = others[0];
    if (!other) {
      setView((v) => dragged(v, (now.x - before.x) * unit, (now.y - before.y) * unit, size));
      return;
    }
    const box = svg.current!.getBoundingClientRect();
    const apart = (p: { x: number; y: number }) => Math.max(1, Math.hypot(p.x - other.x, p.y - other.y));
    const between: [number, number] = [((now.x + other.x) / 2 - box.left) * unit, ((now.y + other.y) / 2 - box.top) * unit];
    setView((v) => zoomed(v, apart(now) / apart(before), between, size));
  };
  const up = (e: Pointer) => {
    fingers.current.delete(e.pointerId);
    if (fingers.current.size === 0) setMoving(false);
  };
  const closer = (factor: number) => setView((v) => zoomed(v, factor, [size.width / 2, size.height / 2], size));

  const asked = game?.asked ? regions.get(game.asked)! : null;
  const marked = game ? (shown || result?.kind === "right" ? game.asked : null) : trip ? trip.at : selected;
  const wrongTaps = result?.kind === "right" ? result.tries - 1 : result ? (result.shown ? 2 : 1) : 0;
  const nameOf = (id: string) => t(regions.get(id)!.name);
  const wrong = result?.kind === "wrong" && !shown ? result.tapped : tripTap?.kind === "far" ? tripTap.tapped : null;
  const region = selected ? regions.get(selected)! : null;
  const town = region && project([...region.town.at]);
  const px = unit / view.k;
  // Only where there is room for a name, as on a printed map.
  const area = ({ box: [[x0, y0], [x1, y1]] }: (typeof drawn)[number]) => (x1 - x0) * (y1 - y0);
  const ends = trip ? [trip.at, trip.to] : []; // a traveller always sees these two names
  const first = (r: (typeof drawn)[number]) => (ends.includes(r.id) ? Infinity : area(r));
  const written = namesThatFit(game ? [] : [...drawn].sort((a, b) => (first(b) === first(a) ? 0 : first(b) - first(a))).flatMap((r) => {
    const width = t(regions.get(r.id)!.name).length * 6 * px;
    const room = ends.includes(r.id) || r.id !== selected && r.box[1][0] - r.box[0][0] >= width && r.box[1][1] - r.box[0][1] >= 16 * px;
    return room ? [{ id: r.id, x: r.middle[0], y: r.middle[1], width, height: 13 * px }] : [];
  }));
  const firstTaps = game?.results.filter((r) => r.found).length ?? 0;

  return (
    <div className="atlas" data-region={marked ?? undefined}>
      <div className="atlas-top">
        {asked ? (
          <div className="atlas-ask">
            <p className="muted">{sw ? `Swali la ${game!.ids.indexOf(asked.id) + 1} kati ya ${game!.ids.length}` : `Question ${game!.ids.indexOf(asked.id) + 1} of ${game!.ids.length}`}</p>
            {guessing ? <>
              <h2>{sw ? `Hii ni ${t(atlas.unit)} gani?` : `Which ${t(atlas.unit)} is this?`}</h2>
              <ul className="atlas-clues">{clues!.get(asked.id)!.slice(0, FIRST_CLUES + wrongTaps).map((c) => <li key={c.en}>{t(c)}</li>)}</ul>
            </> : <h2>{sw ? "Tafuta" : "Find"} <span className="atlas-asked">{t(asked.name)}</span></h2>}
            <div role="status">
              {!result ? <p className="muted">{sw ? "Gusa mahali pake kwenye ramani. Tumia + kusogea karibu." : "Tap where it is on the map. Use + to go closer."}{guessing && (sw ? " Ukikosea, utapata dokezo jingine." : " A wrong tap brings another clue.")}</p>
                : result.kind === "right" ? (
                  <div className="banner good"><div><strong>{result.tries === 1 || guessing ? (sw ? `Ndiyo, hiyo ni ${t(asked.name)}!` : `Yes, that is ${t(asked.name)}!`) : (sw ? `Sasa unajua ${t(asked.name)} iko wapi.` : `Now you know where ${t(asked.name)} is.`)}</strong> {t(asked.about[0]!)}</div></div>
                ) : (
                  <div className="banner try"><div><strong>{sw ? `Hiyo ni ${t(regions.get(result.tapped)!.name)}.` : `That is ${t(regions.get(result.tapped)!.name)}.`}</strong> {result.shown
                    ? (sw ? `${t(asked.name)} iko hapa. Iguse ili uendelee.` : `${t(asked.name)} is here. Tap it to go on.`)
                    : (sw ? `Tazama zaidi upande wa ${COMPASS_SW[result.look]}.` : `Look further to the ${result.look}.`)}</div></div>
                )}
            </div>
            <div className="row between">
              <button className="link" onClick={() => leave(null)}>{sw ? "Acha mchezo" : "Stop the game"}</button>
              {result?.kind === "right" && <button className="primary" onClick={goOn}>{sw ? "Endelea" : "Next"}</button>}
            </div>
          </div>
        ) : game ? (
          <div className="atlas-ask" role="status">
            <h2>{sw ? "Umemaliza!" : "Well played!"}</h2>
            <p>{sw ? `Umepata ${firstTaps} kati ya ${game.ids.length} kwa mguso wa kwanza.` : `You found ${firstTaps} of ${game.ids.length} at the first tap.`}</p>
            {firstTaps < game.ids.length && <>
              <p>{guessing ? (sw ? "Gusa moja usome kuihusu:" : "Tap one to read about it:") : sw ? "Hizi zitarudi katika mchezo ujao. Gusa uone:" : "These come back in the next game. Tap one to look at it:"}</p>
              <div className="row">{game.results.filter((r) => !r.found).map((r) => <button key={r.id} className="chip" onClick={() => leave(r.id)}>{t(regions.get(r.id)!.name)}</button>)}</div>
            </>}
            <div className="row"><button className="primary" onClick={() => play(guessing)}>{sw ? "Cheza tena" : "Play again"}</button>
              <button onClick={() => leave(null)}>{sw ? "Chunguza ramani" : "Explore the map"}</button></div>
          </div>
        ) : trip ? (
          <div className="atlas-ask">
            <h2>{sw ? "Safiri hadi" : "Travel to"} <span className="atlas-asked">{nameOf(trip.to)}</span></h2>
            <div role="status">{trip.arrived ? (
              <div className="banner good"><div><strong>{sw ? `Umefika ${nameOf(trip.to)}!` : `You reached ${nameOf(trip.to)}!`}</strong> {sw
                ? `Umevuka mipaka ${trip.path.length - 1}.` : `You crossed ${trip.path.length - 1} border${trip.path.length === 2 ? "" : "s"}.`} {trip.path.length === trip.shortest.length
                ? (sw ? "Hakuna njia fupi zaidi." : "No way is shorter.")
                : (sw ? `Njia fupi zaidi huvuka ${trip.shortest.length - 1}: ${trip.shortest.map(nameOf).join(", ")}.` : `The shortest way crosses ${trip.shortest.length - 1}: ${trip.shortest.map(nameOf).join(", ")}.`)}</div></div>
            ) : tripTap?.kind === "far" ? (
              <div className="banner try"><div><strong>{sw ? `${nameOf(tripTap.tapped)} haipakani na ${nameOf(tripTap.from)}.` : `${nameOf(tripTap.tapped)} does not touch ${nameOf(tripTap.from)}.`}</strong> {sw ? "Gusa jirani." : "Tap a neighbour."}</div></div>
            ) : (
              <p>{sw ? `Uko ${nameOf(trip.at)}. ` : `You are in ${nameOf(trip.at)}. `}{sw
                ? `${nameOf(trip.to)} iko upande wa ${COMPASS_SW[compassBetween(centres[trip.at]!, centres[trip.to]!)]}. Gusa jirani ili uende huko.`
                : `${nameOf(trip.to)} is to the ${compassBetween(centres[trip.at]!, centres[trip.to]!)}. Tap a neighbour to go there.`}</p>
            )}</div>
            <div className="row between">
              <button className="link" onClick={() => leave(trip.arrived ? trip.to : null)}>{trip.arrived ? (sw ? `Soma kuhusu ${nameOf(trip.to)}` : `Read about ${nameOf(trip.to)}`) : sw ? "Acha safari" : "Stop the trip"}</button>
              {trip.arrived ? <button className="primary" onClick={travel}>{sw ? "Safari nyingine" : "Another trip"}</button>
                : <button className="chip" onClick={() => setView(WHOLE)}>{sw ? "Ramani nzima" : "The whole map"}</button>}
            </div>
          </div>
        ) : (<>
          <div className="row between"><h2>{t(atlas.title)}</h2><button className="chip" onClick={onClose}>{sw ? "Rudi kwenye ramani" : "Back to map"}</button></div>
          {atlas.review.status !== "approved" && <p className="draft">{sw ? "Rasimu: mwalimu bado hajaidhinisha maneno haya." : "Draft: a teacher has not approved these words yet."}</p>}
          <p className="muted">{sw ? `Gusa ramani ujifunze kuhusu kila ${t(atlas.unit)}.` : `Tap the map to learn about each ${t(atlas.unit)}.`}</p>
          <div className="row">
            <button className="primary" onClick={() => play(false)}>{sw ? "Cheza: itafute" : "Play: find it"}</button>
            {clues && <button className="primary" onClick={() => play(true)}>{sw ? "Cheza: fumbo" : "Play: clues"}</button>}
            {canTravel && <button className="primary" onClick={travel}>{sw ? "Cheza: safiri" : "Play: travel"}</button>}
            <span>{sw ? `Unazoweza kupata: ${names.size} kati ya ${atlas.regions.length}` : `You can find ${names.size} of ${atlas.regions.length}`}</span>
          </div>
          {allFigures(atlas).length > 0 && <label className="field">{sw ? "Paka ramani rangi kwa" : "Colour the map by"}
            <select value={layer ?? ""} onChange={(e) => setLayer(e.target.value || null)}>
              <option value="">{t(atlas.title)}</option>
              {allFigures(atlas).map((f) => <option key={f.id} value={f.id}>{t(f.label)}</option>)}
            </select>
          </label>}
          {shades && <ul className="atlas-key">{shades.ranges.map(([from, to], i) => <li key={i}>
            <span className={`h${i}`} aria-hidden="true" />{figureText(atlas, layer!, from)}{to > from && ` – ${figureText(atlas, layer!, to)}`}</li>)}</ul>}
        </>)}
        {!kept && <p className="draft" role="alert">{sw ? "Simu hii haikuweza kuhifadhi ulichopata. Kitabaki hadi ufunge ramani hii." : "This phone could not save what you found. It is kept until you close this map."}</p>}
      </div>

      <div className="atlas-frame">
        <svg ref={svg} viewBox={`0 0 ${size.width} ${size.height}`} role="group" aria-label={t(atlas.title)} className={moving ? "atlas-map moving" : "atlas-map"}
          style={{ touchAction: view.k > 1 ? "none" : "pan-y" }} data-zoom={view.k.toFixed(2)}
          onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
          <rect width={size.width} height={size.height} className="sea" />
          <g className="atlas-view" style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.k})` }}>
            {countries.map((c, i) => <path key={i} d={path(c) ?? ""} className="land" />)}
            {drawn.map((r) => (
              <path key={r.id} d={r.d} data-id={r.id} fillRule="evenodd" role="button" tabIndex={0}
                // While playing, the name would be the answer.
                aria-label={game ? t(atlas.unit) : t(regions.get(r.id)!.name)}
                className={`region ${shades && !playing ? `h${shades.stepOf[r.id]}` : `c${r.colour}`}${trip?.path.includes(r.id) ? " visited" : ""}${trip?.to === r.id ? " goal" : ""}${wrong === r.id ? " wrong" : ""}`}
                onClick={() => moved.current < DRAG && tap(r.id)}
                onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); moved.current = 0; tap(r.id); } }} />
            ))}
            {marked && <path key={marked} d={drawn.find((r) => r.id === marked)!.d} fillRule="evenodd" className={`region-mark${shown ? " here" : ""}`} />}
            <g className="atlas-water" aria-hidden="true">
              {lakes.map((d) => <path key={d} d={`${d}Z`} className="atlas-lake" />)}
              {rivers.map((d) => <path key={d} d={d} className="atlas-river" />)}
            </g>
            {drawn.filter((r) => written.has(r.id)).map((r) => (
              <text key={r.id} x={r.middle[0]} y={r.middle[1]} className="region-name" style={{ fontSize: 11 * px, strokeWidth: 3 * px }} textAnchor="middle" dominantBaseline="middle" aria-hidden="true">{t(regions.get(r.id)!.name)}</text>
            ))}
            {trip && trip.path.length > 1 && <polyline className="atlas-way" aria-hidden="true" points={trip.path.map((id) => drawn.find((r) => r.id === id)!.middle.join(",")).join(" ")} />}
            {region && town && <g aria-hidden="true">
              <circle cx={town[0]} cy={town[1]} r={4.5 * px} className="region-town" />
              <text x={town[0]} y={town[1] - 9 * px} className="region-name" style={{ fontSize: 13 * px, strokeWidth: 4 * px }} textAnchor="middle">{t(region.town.name)}</text>
            </g>}
          </g>
        </svg>
        <div className="atlas-zoom">
          <button onClick={() => closer(1.8)} aria-label={sw ? "Sogea karibu" : "Closer"} disabled={view.k >= 8}>+</button>
          <button onClick={() => closer(1 / 1.8)} aria-label={sw ? "Sogea mbali" : "Further"} disabled={view.k <= 1}>−</button>
        </div>
      </div>

      {side && createPortal(game ? (
        <section className="panel atlas-side">
          <h2>{sw ? "Mchezo huu" : "This game"}</h2>
          {game.results.length === 0 ? <p className="muted">{sw ? "Uliyopata yataonekana hapa." : "What you find will show here."}</p>
            : <ul className="atlas-played">{game.results.map((r) => <li key={r.id}>{r.found ? "✓" : "↻"} {t(regions.get(r.id)!.name)}</li>)}</ul>}
        </section>
      ) : trip ? (
        <section className="panel atlas-side">
          <h2>{sw ? "Safari yako" : "Your trip"}</h2>
          <ol className="atlas-trip">{trip.path.map((id) => <li key={id}><strong>{nameOf(id)}</strong> {t(regions.get(id)!.about[0]!)}</li>)}</ol>
        </section>
      ) : (
        <section className="panel atlas-side">
          {region ? (
            <RegionPage atlas={atlas} region={region} byName={byName} neighbours={shapes.regions[region.id]!.neighbours} locale={locale} heading={heading} onSelect={select} />
          ) : <>
            <h2>{sw ? `Chagua ${t(atlas.unit)}` : `Choose a ${t(atlas.unit)}`}</h2>
            <p>{sw ? "Gusa mahali popote kwenye ramani ujifunze kupahusu." : "Tap anywhere on the map to learn about that place."}</p>
            {layer && [false, true].map((fewest) => {
              const order = [...atlas.regions].sort((a, b) => figureValue(atlas, layer, b.id) - figureValue(atlas, layer, a.id));
              return <div key={String(fewest)}>
                <h3>{t(allFigures(atlas).find((f) => f.id === layer)!.label)}: {fewest ? (sw ? "kidogo zaidi" : "the least") : (sw ? "zaidi" : "the most")}</h3>
                <ol className="atlas-most">{(fewest ? order.reverse() : order).slice(0, 3).map((r) => <li key={r.id}>
                  <button className="chip" onClick={() => select(r.id)}>{t(r.name)}</button> {figureText(atlas, layer, figureValue(atlas, layer, r.id))}</li>)}</ol>
              </div>;
            })}
          </>}
          <label className="field">{sw ? "Au chagua kwenye orodha" : "Or choose from the list"}
            <select value={selected ?? ""} onChange={(e) => select(e.target.value || null)}>
              <option value="">{sw ? "Ramani nzima" : "The whole map"}</option>
              {byName.map((r) => <option key={r.id} value={r.id}>{t(r.name)}</option>)}
            </select>
          </label>
          <p className="muted atlas-sources">{sw ? "Mipaka" : "Borders"}: {atlas.source.name} ({atlas.source.licence}).
            {[...new Set(atlas.figures?.map((f) => f.source.name))].map((name) => <span key={name}> {sw ? "Takwimu" : "Figures"}: {name}.</span>)}</p>
        </section>
      ), side)}
    </div>
  );
}
