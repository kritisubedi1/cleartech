import { useCallback, useEffect, useState } from 'react';
import type { ResumeFeedbackResponse } from '@cleartech/shared';
import { api } from '../lib/api.ts';
import { saveResumeRun } from '../lib/resumeHistory.ts';
import { InterviewCall } from '../components/InterviewCall.tsx';
import { ErrorState, LinkButton, Page, usePageTitle } from '../components/ui/index.ts';
import { INTERVIEW_CALL } from '../lib/features.ts';
import { useLeaveWarning } from '../lib/useLeaveWarning.ts';

const LEAVE_MESSAGE =
  "You have a reply you haven't sent. If you leave now, it will be lost. Leave anyway?";

/** Resume interview. Not saved or scored, so it's kept apart from the topics and the study. */
export function ResumeInterviewPage() {
  usePageTitle('Resume interview');
  const [unsaved, setUnsaved] = useState(false);
  const onUnsavedChange = useCallback((_id: string, u: boolean) => setUnsaved(u), []);
  useLeaveWarning(unsaved, LEAVE_MESSAGE);
  // used to save the result for My progress
  const [code, setCode] = useState<string | null>(null);
  useEffect(() => {
    api.profile().then(
      (p) => setCode(p.participantCode),
      () => setCode(null),
    );
  }, []);
  const onResumeFeedback = useCallback(
    (fb: ResumeFeedbackResponse, answered: number) => code && saveResumeRun(code, fb, answered),
    [code],
  );

  if (!INTERVIEW_CALL)
    return (
      <ErrorState
        title="Not available"
        message="The resume interview isn't switched on here."
        action={<LinkButton to="/">Back to topics</LinkButton>}
      />
    );
  return (
    <Page title="Resume interview" eyebrow="Practice interview">
      <InterviewCall
        resumeOnly
        onUnsavedChange={onUnsavedChange}
        onResumeFeedback={onResumeFeedback}
      />
    </Page>
  );
}
