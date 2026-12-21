function field(text?: string): string {
  return text ? '\n\n' + text : '';
}

export function profileTemplate({
  name,
  language,
  role,
  goals,
  style,
}: {
  name?: string;
  language?: string;
  role?: string;
  goals?: string;
  style?: string;
} = {}): string {
  return `# User Profile

## Identity${field([name, role].filter(Boolean).join('\n'))}

## Preferences${field(language && 'Preferred language — ' + language)}

## Communication Style${field(style)}

## Technical Background

## Working Principles${goals ? '\n\n## Goals' + field(goals) : ''}
`;
}

export const templates = {
  'profile.md': profileTemplate(),
  'memory.md': `# Memory

## Decisions

## Knowledge

## Next Actions

## Journal
`,
} as const;

export function projectContext(goal?: string): string {
  return `# Project context

## Goal${field(goal)}

## Current state

## Constraints
`;
}

export const projectTemplates = {
  'context.md': projectContext(),
  'decisions.md': '# Decisions\n',
  'tasks.md': '# Next actions\n',
} as const;
