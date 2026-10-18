import { useEffect } from 'react';

// sets the browser tab title, e.g. "Log in | ClearTech"
export function usePageTitle(title: string) {
  useEffect(() => {
    document.title = title ? `${title} | ClearTech` : 'ClearTech';
  }, [title]);
}
