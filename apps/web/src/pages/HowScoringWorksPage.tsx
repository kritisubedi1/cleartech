import { Card, LinkButton, Page } from '../components/ui/index.ts';

export function HowScoringWorksPage() {
  return (
    <Page
      title="How scoring works"
      intro="Every answer gets two results that are worked out separately and never mixed."
    >
      <section className="results" aria-label="The two results">
        <div>
          <h2 className="content-h">What you said</h2>
          <p>
            Your recording is turned into text. That text is compared with the question's rubric: a
            short list of points a good answer should cover. Each point gets a score, a reason, and
            the words from your answer that earned it.
          </p>
        </div>
        <div>
          <h2 className="delivery-h">How you said it</h2>
          <p>
            We measure your pace, filler words like "um" and "uh", and pauses. These are shown as
            notes to help you practise. They are not part of your score.
          </p>
        </div>
      </section>

      <Card>
        <h2>Why keep them apart?</h2>
        <p>
          A nervous speaker can still give a correct answer, and a smooth speaker can still be
          wrong. Keeping delivery out of the score means the score only tells you about your
          technical knowledge.
        </p>
        <h2>Who checks the scores?</h2>
        <p>
          During the pilot, team members also grade some answers by hand, without seeing the AI
          score. This lets us check how closely the tool agrees with people.
        </p>
      </Card>
      <div>
        <LinkButton variant="primary" to="/">
          Start a practice interview
        </LinkButton>
      </div>
    </Page>
  );
}
