import type { TFunction } from 'i18next';
import { byPosition } from './geometry';
import { percentText, progress } from './progress';
import { inOrder } from './sequence';
import type { Design, FunctionItem } from './types';

const oneLine = (text: string) => text.replace(/\s*\n\s*/g, ' ').trim();

/** A code span that survives backticks inside the text. */
function code(text: string) {
  const value = oneLine(text);
  const longest = Math.max(0, ...(value.match(/`+/g) ?? []).map((run) => run.length));
  const fence = '`'.repeat(longest + 1);
  return longest ? `${fence} ${value} ${fence}` : `${fence}${value}${fence}`;
}

const plain = (text: string) => oneLine(text).replace(/[\\`*_[\]<>#|~]/g, '\\$&');
const cell = (text: string) => plain(text) || '–';
const codeCell = (text: string) => (text.trim() ? code(text).replaceAll('|', '\\|') : '–');
/** Free text is quoted, so headings or lists in a note cannot break the outline. */
const quote = (text: string) =>
  text
    .trimEnd()
    .split('\n')
    .map((line) => (line ? `> ${line}` : '>'))
    .join('\n');

/** Headings and statuses follow the display language; what the user typed is kept as is. */
export function toMarkdown(name: string, design: Design, t: TFunction): string {
  const functions = new Map(design.functions.map((f) => [f.id, f]));
  const files = new Map(design.files.map((f) => [f.id, f]));
  const reference = (id: string) => {
    const fn = functions.get(id)!;
    return `- ${code(fn.name)} (${code(files.get(fn.fileId)!.name)})`;
  };
  const completion = (items: FunctionItem[]) => {
    const p = progress(items);
    return `${t('progress.label')}: ${p.done}/${p.total} (${percentText(p)})`;
  };

  const blocks = [`# ${plain(name)}`, completion(design.functions)];
  const section = (title: string, body: string) => blocks.push(`**${title}**`, body);

  for (const file of design.files) {
    const members = design.functions.filter((f) => f.fileId === file.id).sort(byPosition);
    blocks.push(`## ${code(file.name)}`, completion(members));
    for (const fn of members) {
      blocks.push(`### ${code(fn.name)}`, `${t('status.label')}: ${t(`status.${fn.status}`)}`);
      if (fn.role.trim()) section(t('panel.role'), quote(fn.role));
      if (fn.params.length) {
        const head = [t('panel.paramName'), t('panel.paramType'), t('panel.paramDescription')];
        section(
          t('panel.params'),
          [
            `| ${head.join(' | ')} |`,
            '| --- | --- | --- |',
            ...fn.params.map(
              (p) => `| ${codeCell(p.name)} | ${codeCell(p.type)} | ${cell(p.description)} |`,
            ),
          ].join('\n'),
        );
      }
      if (fn.returns.trim()) section(t('panel.returns'), code(fn.returns));
      const apis = fn.apis.filter((a) => a.name.trim());
      if (apis.length) section(t('panel.apis'), apis.map((a) => `- ${code(a.name)}${a.version.trim() ? ` ${plain(a.version)}` : ''}`).join('\n'));
      const calls = design.calls.filter((c) => c.sourceId === fn.id);
      if (calls.length) {
        section(t('markdown.calls'), calls.map((c) => reference(c.targetId)).join('\n'));
      }
      const callers = design.calls.filter((c) => c.targetId === fn.id);
      if (callers.length) {
        section(t('markdown.calledBy'), callers.map((c) => reference(c.sourceId)).join('\n'));
      }
      const next = design.steps.filter((s) => s.sourceId === fn.id);
      if (next.length) {
        section(t('markdown.next'), next.map((s) => `- ${code(functions.get(s.targetId)!.name)}`).join('\n'));
      }
      if (fn.sequence.apis.length) {
        const { rows, linear } = inOrder(fn.sequence);
        const lines = rows.map(({ api, next }, i) => {
          const then = linear ? '' : ` → ${next.join(', ') || t('markdown.end')}`;
          return `${i + 1}. ${code(api.name)}${then}`;
        });
        section(t('sequence.label'), lines.join('\n'));
      }
      if (fn.checklist.length) {
        section(
          t('panel.checklist'),
          fn.checklist.map((c) => `- [${c.done ? 'x' : ' '}] ${plain(c.text)}`).join('\n'),
        );
      }
      if (fn.notes.trim()) section(t('panel.notes'), quote(fn.notes));
    }
  }
  return `${blocks.join('\n\n')}\n`;
}
