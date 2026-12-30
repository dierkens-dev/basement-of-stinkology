export type ChangelogRelease = {
  version: string;
  date: string;
  changes: string[];
};

export type ChangelogTextPart = {
  text: string;
  code: boolean;
};

const releaseHeading =
  /^##\s+(v\d+\.\d+\.\d+)(?:\s+-\s+(\d{4}-\d{2}-\d{2}))?\s*$/;

export function parseChangelog(markdown: string): ChangelogRelease[] {
  const releases: ChangelogRelease[] = [];
  let current: ChangelogRelease | undefined;

  for (const line of markdown.split(/\r?\n/)) {
    const trimmed = line.trim();
    const heading = trimmed.match(releaseHeading);

    if (heading) {
      const release: ChangelogRelease = {
        version: heading[1] ?? "",
        date: heading[2] ?? "",
        changes: [],
      };
      current = release;
      releases.push(release);
      continue;
    }

    if (trimmed.startsWith("## ")) {
      current = undefined;
      continue;
    }

    if (!current) {
      continue;
    }

    if (trimmed.startsWith("- ")) {
      current.changes.push(trimmed.slice(2).trim());
    }
  }

  return releases.filter((release) => release.changes.length > 0);
}

export function formatChangelogDate(date: string): string {
  if (!date) {
    return "";
  }

  const parsed = new Date(`${date}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) {
    return date;
  }

  return parsed.toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  });
}

export function splitInlineCode(text: string): ChangelogTextPart[] {
  const parts: ChangelogTextPart[] = [];
  const pattern = /`([^`]+)`/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(text))) {
    if (match.index > lastIndex) {
      parts.push({ text: text.slice(lastIndex, match.index), code: false });
    }
    parts.push({ text: match[1] ?? "", code: true });
    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < text.length) {
    parts.push({ text: text.slice(lastIndex), code: false });
  }

  return parts.length > 0 ? parts : [{ text, code: false }];
}
