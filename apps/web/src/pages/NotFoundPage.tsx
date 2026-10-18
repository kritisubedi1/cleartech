import { LinkButton, usePageTitle } from '../components/ui/index.ts';

export function NotFoundPage() {
  usePageTitle('Page not found');
  return (
    <div className="not-found">
      <p className="code">Error 404</p>
      <h1>We can't find that page</h1>
      <p className="muted">The link may be old or mistyped. Your practice sessions are safe.</p>
      <div>
        <LinkButton variant="primary" to="/">
          Go to the home page
        </LinkButton>
      </div>
    </div>
  );
}
