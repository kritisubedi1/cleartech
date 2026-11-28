// Optional recorded interviewer videos (for example made with HeyGen), one per line.
// Put the files in apps/web/public/interviewer/ and list their names here. Anything not listed
// is spoken with the browser's voice instead, so the call works with no videos at all.
// Names: "intro", "outro", or a question slug such as "dsa-bfs-vs-dfs".
export const INTERVIEWER_CLIPS = new Set<string>([]);

export function clipFor(name: string): string | null {
  return INTERVIEWER_CLIPS.has(name) ? `/interviewer/${name}.mp4` : null;
}
