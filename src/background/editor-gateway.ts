import type { CodeEdit, EditorResponse } from '../shared/messages';

export async function readEditorCode(tabId: number | undefined): Promise<EditorResponse> {
  if (tabId === undefined) return { ok: false, error: '找不到当前页面。' };

  try {
    const results = await chrome.scripting.executeScript({
      target: { tabId },
      world: 'MAIN',
      func: () => {
        const page = globalThis as typeof globalThis & { lcMonaco?: any; monaco?: any };
        const editors = (page.lcMonaco ?? page.monaco)?.editor?.getEditors?.() ?? [];
        const editor = editors.find((item: any) => item.getModel?.()?.getValue?.().trim()) ?? editors[0];
        const code = editor?.getModel?.()?.getValue?.();
        return typeof code === 'string' ? { ok: true, code } : { ok: false, error: '找不到 Monaco 代码编辑器。' };
      },
    });
    return normalizeEditorResponse(results[0]?.result, '无法读取代码编辑器。');
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : '无法读取代码编辑器。' };
  }
}

export async function applyCode(
  code: string,
  startLine: number | undefined,
  endLine: number | undefined,
  tabId: number | undefined,
  edits?: CodeEdit[],
): Promise<EditorResponse> {
  if (tabId === undefined) return { ok: false, error: '找不到当前页面。' };

  const patchEdits: CodeEdit[] | null = edits?.length
    ? edits
    : startLine !== undefined && endLine !== undefined
      ? [{ startLine, endLine, code }]
      : null;

  try {
    const results = await chrome.scripting.executeScript({
      target: { tabId },
      world: 'MAIN',
      func: (nextCode: string, requestedEdits: CodeEdit[] | null) => {
        const page = globalThis as typeof globalThis & { lcMonaco?: any; monaco?: any };
        const api = page.lcMonaco ?? page.monaco;
        const editors = api?.editor?.getEditors?.() ?? [];
        const editor = editors.find((item: any) => item.getModel?.()?.getValue?.().trim()) ?? editors[0];
        const model = editor?.getModel?.();
        if (!api || !editor || !model) return { ok: false, error: '找不到 Monaco 代码编辑器。' };
        const lineCount = model.getLineCount();

        if (!requestedEdits) {
          const endColumn = model.getLineMaxColumn(lineCount);
          editor.executeEdits('leetcopilot', [{ range: new api.Range(1, 1, lineCount, endColumn), text: nextCode }]);
          editor.pushUndoStop?.();
          editor.focus?.();
          return { ok: true };
        }

        const monacoEdits = [];
        for (const edit of requestedEdits) {
          const { startLine: first, endLine: last } = edit;
          if (!Number.isInteger(first) || !Number.isInteger(last) || first < 1) {
            return { ok: false, error: 'AI 返回的代码行号超出编辑器范围。' };
          }
          // Pure insertion (oldCount === 0 represented as endLine === startLine - 1)
          if (last === first - 1) {
            if (first > lineCount + 1) return { ok: false, error: 'AI 返回的代码行号超出编辑器范围。' };
            if (first <= lineCount) {
              monacoEdits.push({ range: new api.Range(first, 1, first, 1), text: edit.code ? `${edit.code}\n` : '' });
            } else {
              const prevEndCol = model.getLineMaxColumn(lineCount);
              monacoEdits.push({ range: new api.Range(lineCount, prevEndCol, lineCount, prevEndCol), text: edit.code ? `\n${edit.code}` : '' });
            }
            continue;
          }
          if (last < first || last > lineCount) {
            return { ok: false, error: 'AI 返回的代码行号超出编辑器范围。' };
          }
          if (edit.expectedOldLines) {
            for (let offset = 0; offset < edit.expectedOldLines.length; offset += 1) {
              if (model.getLineContent(first + offset) !== edit.expectedOldLines[offset]) {
                return { ok: false, error: '当前编辑器代码已变化，diff 上下文行不匹配，请重新生成修改。' };
              }
            }
          }
          const endColumn = model.getLineMaxColumn(last);
          monacoEdits.push({ range: new api.Range(first, 1, last, endColumn), text: edit.code });
        }

        editor.executeEdits('leetcopilot', monacoEdits);
        editor.pushUndoStop?.();
        editor.focus?.();
        return { ok: true };
      },
      args: [code, patchEdits],
    });
    return normalizeEditorResponse(results[0]?.result, '无法更新代码编辑器。');
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : '无法注入编辑器更新。' };
  }
}

function normalizeEditorResponse(value: unknown, fallback: string): EditorResponse {
  if (!value || typeof value !== 'object') return { ok: false, error: fallback };
  const result = value as { ok?: unknown; code?: unknown; error?: unknown };
  if (result.ok === true) return { ok: true, ...(typeof result.code === 'string' ? { code: result.code } : {}) };
  return { ok: false, error: typeof result.error === 'string' ? result.error : fallback };
}
