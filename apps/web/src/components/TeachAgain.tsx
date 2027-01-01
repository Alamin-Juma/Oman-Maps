import type { Locale } from "@dunialab/content";
import type { ClassTable } from "../lib/api.js";

/** One thing to teach again, and what is going well: about the class, never a child (docs/briefs/teach-again.md). */
export function TeachAgain({ table, locale }: { table: ClassTable; locale: Locale }) {
  const sw = locale === "sw";
  const { teachAgain: card, goingWell } = table;
  if (!card) return null;
  return (
    <section className="stack class-card" aria-label={sw ? "Cha kufundisha tena" : "What to teach again"}>
      <h5>{sw ? "Cha kufundisha tena" : "What to teach again"}</h5>
      {goingWell && <p>{sw ? "Inaendelea vizuri" : "Going well"}: <strong>{goingWell}</strong></p>}
      {card.kind === "too-few" && (
        <p className="muted">
          {sw
            ? `Majibu bado hayatoshi. Tunasubiri hadi watoto ${card.needed} wajaribu maswali yaleyale, ili isimhusu mtoto mmoja.`
            : `Not enough answers yet. We wait until ${card.needed} children have tried the same questions, so that this is never about one child.`}
        </p>
      )}
      {card.kind === "nothing" && <p className="muted">{sw ? "Hakuna cha kufundisha tena kwa sasa." : "Nothing to teach again just now."}</p>}
      {card.kind === "warm-up" && (
        <>
          <p>
            <strong>{card.skill}</strong>
            <br />
            {card.share === "half-or-more"
              ? sw ? "Angalau nusu ya watoto waliojaribu hawajawa na uhakika." : "At least half of the children who tried this are not sure yet."
              : sw ? "Baadhi ya watoto waliojaribu hawajawa na uhakika." : "Some of the children who tried this are not sure yet."}
          </p>
          <p>{sw ? "Huenda wanachanganya" : "Likely mix-up"}: {card.mixUp}</p>
          <p><strong>{sw ? `Zoezi la kuanzia somo, dakika ${card.minutes}` : `To start the lesson, ${card.minutes} minutes`}</strong></p>
          <ol>{card.steps.map((step) => <li key={step}>{step}</li>)}</ol>
          <p>{sw ? "Sikiliza kama watasema" : "Listen for"}: {card.listenFor}</p>
        </>
      )}
    </section>
  );
}
