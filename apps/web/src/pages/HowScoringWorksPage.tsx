import { MarginMark } from '../components/MarginMark.tsx';
import { LinkButton, Page } from '../components/ui/index.ts';

// what happens to the text of an answer, in order
const CONTENT_STEPS = [
  'Your recording is turned into text.',
  "The text is compared with the question's rubric: a short list of points a good answer should cover.",
  'Each point gets a score, a reason, and the words from your answer that earned it.',
];

export function HowScoringWorksPage() {
  return (
    <Page
      title="How scoring works"
      intro="Every answer gets two results that are worked out separately and never mixed."
    >
      <section className="ip-split" aria-label="The two results">
        <article className="ip-panel ip-content">
          <header>
            <h2>What you said</h2>
            <span className="ip-tag">Scored</span>
          </header>
          <ol className="ip-steps">
            {CONTENT_STEPS.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
          <ul className="ip-marks" aria-label="Example marks">
            <li className="full">
              <MarginMark result="full" />
              Point fully covered
            </li>
            <li className="partial">
              <MarginMark result="partial" />
              Partly covered
            </li>
            <li className="none">
              <MarginMark result="none" />
              Missing
            </li>
          </ul>
        </article>

        <article className="ip-panel ip-delivery">
          <header>
            <h2>How you said it</h2>
            <span className="ip-tag">Not scored</span>
          </header>
          <p>
            We measure your pace, filler words like "um" and "uh", and pauses. These are shown as
            notes to help you practise. They are not part of your score.
          </p>
          <ul className="ip-chips" aria-label="What we measure">
            <li>Pace</li>
            <li>Filler words</li>
            <li>Long pauses</li>
          </ul>
        </article>
      </section>

      <section className="ip-faq" aria-label="Common questions">
        <article>
          <h2>Why keep them apart?</h2>
          <p>
            A nervous speaker can still give a correct answer, and a smooth speaker can still be
            wrong. Keeping delivery out of the score means the score only tells you about your
            technical knowledge.
          </p>
        </article>
        <article>
          <h2>Who checks the scores?</h2>
          <p>
            During the pilot, team members also grade some answers by hand, without seeing the AI
            score. This lets us check how closely the tool agrees with people.
          </p>
        </article>
      </section>

      <section className="ip-cta" aria-label="Try it">
        <p>Four questions, about 30 minutes, and every mark explained.</p>
        <LinkButton variant="primary" to="/">
          Start a practice interview
        </LinkButton>
      </section>
    </Page>
  );
}
