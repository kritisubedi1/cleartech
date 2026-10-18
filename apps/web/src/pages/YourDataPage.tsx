import { Card, Page } from '../components/ui/index.ts';

export function YourDataPage() {
  return (
    <Page title="Your data" intro="What ClearTech keeps, who can see it, and when it is deleted.">
      <Card>
        <h2>Your recordings</h2>
        <p>
          Your audio is sent to AssemblyAI to be turned into text and is deleted from our server
          right after. We keep the text, your scores and timing data. If something goes wrong while
          processing, we keep the recording for up to 24 hours so we can try again, then delete it.
        </p>
        <h2>How you are identified</h2>
        <p>
          Your results are stored under an anonymous participant code, never your name or MUN ID.
          Your MUN email is only used to log in and is not stored in readable form.
        </p>
        <h2>Who processes it</h2>
        <ul>
          <li>AssemblyAI turns your recording into text.</li>
          <li>Anthropic's Claude scores the technical content of the text.</li>
          <li>Team members may grade some answers by hand to check the tool.</li>
        </ul>
        <h2>When it is deleted</h2>
        <p>
          The link between your login and your participant code is deleted within 30 days after the
          final report, and no later than December 31, 2026. After that nobody, including the team,
          can tell which results are yours.
        </p>
        <h2>Changing your mind</h2>
        <p>
          Taking part is voluntary. If you want your answers removed, ask the session facilitator
          before the login data is deleted.
        </p>
      </Card>
    </Page>
  );
}
