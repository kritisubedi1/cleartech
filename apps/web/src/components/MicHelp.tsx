import { micHelp, type MicProblem } from '../lib/microphone.ts';
import { Alert } from './ui/index.ts';

// the same "here's how to fix your mic" box on the setup page and on each question
export function MicHelp({ problem }: { problem: MicProblem }) {
  const help = micHelp(problem);
  return (
    <Alert tone="error" title={help.title}>
      <ol className="mic-help">
        {help.steps.map((step) => (
          <li key={step}>{step}</li>
        ))}
      </ol>
    </Alert>
  );
}
