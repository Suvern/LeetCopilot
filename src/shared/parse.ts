import type { Language } from './domain';
import type { CodeEdit } from './messages';
const languageMap: Record<string, Language> = { c: 'C', 'c++': 'C++', cpp: 'C++', java: 'Java', javascript: 'JavaScript', js: 'JavaScript', typescript: 'TypeScript', ts: 'TypeScript', python: 'Python', python3: 'Python' };
export function normalizeLanguage(value: string): Language { return languageMap[value.toLowerCase().replace(/\s/g, '')] ?? 'JavaScript'; }
export function problemId(url = location.href) { return url.match(/\/problems\/([^/?#]+)/)?.[1] ?? 'current-problem'; }
export function cleanText(value: string | undefined) { return (value ?? '').replace(/\s+/g, ' ').trim(); }
export type CodeAction = { kind: 'full'; code: string } | { kind: 'patch'; startLine: number; endLine: number; code: string; edits?: CodeEdit[] };

type CodeBlock = { language: string; code: string; index: number; before: string };
function codeBlocks(value: string): CodeBlock[] {
  return [...value.matchAll(/```([^\n]*)\r?\n([\s\S]*?)```/g)]
    .map((match, index) => ({ language: match[1].trim().toLowerCase(), code: match[2].replace(/^\r?\n|\r?\n$/g, ''), index, before: value.slice(Math.max(0, (match.index ?? 0) - 100), match.index ?? 0) }))
    .filter((block) => block.code.trim());
}

export function extractCodeBlock(value: string) {
  const blocks = codeBlocks(value);
  const score = (block: { language: string; code: string }) => {
    let result = /^(?:typescript|javascript|python|java|cpp|c\+\+|c)(?:\b|\s|$)/.test(block.language) ? 2 : 0;
    if (/(?:function\s+\w+|class\s+\w+|def\s+\w+|#include|public\s+(?:static\s+)?class)/.test(block.code)) result += 5;
    if (/(?:return\b|const\b|let\b|while\s*\(|for\s*\()/.test(block.code)) result += 1;
    if (/^[\w()[\] .+-]+\s*=/.test(block.code) && !/[{};]/.test(block.code)) result -= 4;
    return result;
  };
  return blocks.sort((left, right) => score(right) - score(left) || left.index - right.index)[0]?.code ?? '';
}

function parseRange(value: string) {
  const match = value.match(/(?:lines?\s*|第\s*|行\s*)(\d+)(?:\s*行)?(?:\s*(?:-|至|到)\s*(?:第\s*)?(\d+)\s*行?)?/i);
  if (!match) return null;
  const startLine = Number(match[1]);
  const endLine = Number(match[2] ?? match[1]);
  return startLine >= 1 && endLine >= startLine ? { startLine, endLine } : null;
}

function parseExplicitPatchRange(language: string, before: string) {
  const inLanguage = parseRange(language);
  if (inLanguage) return inLanguage;
  const lastLine = before.trim().split(/\r?\n/).pop()?.trim() ?? '';
  if (!lastLine || /(?:完整|full)/i.test(lastLine)) return null;
  if (!/(?:修改|替换|更新|改为|replace|edit|patch|lines?\s*\d+|第\s*\d+\s*行)/i.test(lastLine)) return null;
  if (!/[:：]$/.test(lastLine) && !/(?:修改|替换|更新|replace|edit)\s*(?:第\s*)?\d+/i.test(lastLine)) return null;
  return parseRange(lastLine);
}

const HUNK_HEADER_PATTERN = /^@@\s+-(\d+)(?:,(\d+))?\s+\+(\d+)(?:,(\d+))?\s+@@/;

function parseUnifiedDiff(block: CodeBlock): CodeAction | null {
  const lines = block.code.split(/\r?\n/);
  const headerIndices = lines
    .map((line, index) => (HUNK_HEADER_PATTERN.test(line) ? index : -1))
    .filter((index) => index >= 0);
  if (!headerIndices.length) return null;

  const edits: CodeEdit[] = [];
  for (let i = 0; i < headerIndices.length; i += 1) {
    const startIdx = headerIndices[i];
    const endIdx = i + 1 < headerIndices.length ? headerIndices[i + 1] : lines.length;
    const header = lines[startIdx].match(HUNK_HEADER_PATTERN);
    if (!header) return null;
    const rawStartLine = Number(header[1]);
    const oldCount = Number(header[2] ?? 1);
    const hunk = lines.slice(startIdx + 1, endIdx).filter((line) => !line.startsWith('\\ No newline at end of file'));
    // Ignore trailing empty line at the end of the whole diff block
    while (i === headerIndices.length - 1 && hunk.length > 0 && hunk[hunk.length - 1] === '' && hunk.filter((l) => l.startsWith(' ') || l.startsWith('-')).length > oldCount) {
      hunk.pop();
    }
    if (hunk.some((line) => ![' ', '+', '-'].includes(line[0] ?? ''))) return null;
    const oldLines = hunk.filter((line) => line.startsWith(' ') || line.startsWith('-')).map((line) => line.slice(1));
    const newLines = hunk.filter((line) => line.startsWith(' ') || line.startsWith('+')).map((line) => line.slice(1));
    if (oldLines.length !== oldCount || (!newLines.length && oldCount > 0)) return null;

    if (oldCount === 0) {
      const insertAt = rawStartLine + 1;
      edits.push({ startLine: insertAt, endLine: insertAt - 1, code: newLines.join('\n') });
    } else {
      edits.push({
        startLine: rawStartLine,
        endLine: rawStartLine + oldCount - 1,
        code: newLines.join('\n'),
        expectedOldLines: oldLines,
      });
    }
  }

  if (edits.length === 1 && edits[0].endLine >= edits[0].startLine) {
    return { kind: 'patch', startLine: edits[0].startLine, endLine: edits[0].endLine, code: edits[0].code };
  }
  return {
    kind: 'patch',
    startLine: edits[0].startLine,
    endLine: Math.max(edits[0].startLine, edits[0].endLine),
    code: edits.map((edit) => edit.code).join('\n'),
    edits,
  };
}

export function extractCodeAction(value: string): CodeAction | null {
  const blocks = codeBlocks(value);
  const explicitFull = blocks.find((block) => /\bleetcopilot-full\b/i.test(block.language));
  if (explicitFull) return { kind: 'full', code: explicitFull.code };

  for (const block of blocks) {
    if (block.language === 'diff' || block.language.includes('patch')) {
      const diff = parseUnifiedDiff(block);
      if (diff) return diff;
      const range = parseExplicitPatchRange(block.language, block.before);
      if (range) return { kind: 'patch', ...range, code: block.code.trim() };
      return null;
    }
    const range = parseExplicitPatchRange(block.language, block.before);
    if (range || /(?:partial|局部|patch)/i.test(block.language)) {
      if (!range) return null;
      return { kind: 'patch', ...range, code: block.code.trim() };
    }
  }
  const code = extractCodeBlock(value);
  return code ? { kind: 'full', code } : null;
}

export function replaceLines(source: string, startLine: number, endLine: number, replacement: string) {
  const lines = source.split('\n');
  if (!Number.isInteger(startLine) || !Number.isInteger(endLine) || startLine < 1 || endLine < startLine || endLine > lines.length) return null;
  return [...lines.slice(0, startLine - 1), ...replacement.split('\n'), ...lines.slice(endLine)].join('\n');
}
