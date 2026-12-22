const KEYWORDS = new Set(
  ('False None True and as assert async await break class continue def del elif else except finally ' +
    'for from global if import in is lambda nonlocal not or pass raise return try while with yield').split(' '),
);

/** Turns any text into a valid Python name, keeping letters of every language. */
function identifier(text, fallback) {
  const name = text
    .normalize('NFKC')
    .replace(/[(=:].*$/s, '')
    .replace(/^[^\p{XIDC}]+|[^\p{XIDC}]+$/gu, '')
    .replace(/[^\p{XIDC}]+/gu, '_');
  if (!name) return fallback;
  if (!/^[\p{XIDS}_]/u.test(name)) return `_${name}`;
  return KEYWORDS.has(name) ? `${name}_` : name;
}

function unique(name, taken) {
  let result = name;
  for (let n = 2; taken.has(result); n++) result = `${name}_${n}`;
  taken.add(result);
  return result;
}

/** Whether text such as "dict[str, User | None]" can be written as a type annotation. */
function isType(text) {
  const tokens = text.match(/[\p{XIDS}_]\p{XIDC}*|\.\.\.|\S/gu) ?? [];
  if (/[\p{XIDC}]\s+[\p{XIDC}]/u.test(text)) return false;
  let at = 0;
  const take = (token) => tokens[at] === token && ++at > 0;
  const name = () => {
    const token = tokens[at] ?? '';
    const ok = /^[\p{XIDS}_]/u.test(token) && (!KEYWORDS.has(token) || token === 'None');
    if (ok) at++;
    return ok;
  };
  const list = () => {
    do if (!union()) return false;
    while (take(','));
    return take(']');
  };
  const single = () => {
    if (take('...')) return true;
    if (take('[')) return take(']') || list();
    if (!name()) return false;
    while (take('.')) if (!name()) return false;
    return take('[') ? list() : true;
  };
  const union = () => {
    do if (!single()) return false;
    while (take('|'));
    return true;
  };
  return union() && at === tokens.length;
}

const lines = (text) => text.replaceAll('\0', '').split(/\r\n|\r|\n/).map((line) => line.trimEnd());
const indent = (list, by = '    ') => list.map((line) => (line ? by + line : line));

function docstring(list) {
  const text = list.join('\n').replaceAll('\\', '\\\\').replaceAll('"""', '\\"\\"\\"');
  const safe = lines(text);
  if (safe.length === 1) return [`"""${safe[0].replace(/"$/, '\\"')}"""`];
  return [`"""${safe[0]}`, ...safe.slice(1), '"""'];
}

/** "*args" and "**kwargs" keep their stars only where Python allows them. */
function parameters(fn, isMethod) {
  const taken = new Set(isMethod ? ['self'] : []);
  const rest = fn.params.filter((p) => p.name.trim() && !(isMethod && p.name.trim() === 'self'));
  let starred = false;
  return rest.map((p, index) => {
    let stars = /^\s*(\*{0,2})/.exec(p.name)[1];
    if (stars === '**' && index !== rest.length - 1) stars = '';
    if (stars === '*' && starred) stars = '';
    if (stars === '*') starred = true;
    const type = p.type.trim();
    return {
      name: unique(identifier(p.name, 'arg'), taken),
      stars,
      type,
      annotated: type !== '' && isType(type),
      description: p.description.trim(),
    };
  });
}

function definition(fn, name, isMethod, context) {
  const params = parameters(fn, isMethod);
  const returns = fn.returns.trim();
  const returnsType = returns !== '' && isType(returns);
  if (returnsType || params.some((p) => p.annotated)) context.annotated = true;
  const signature = [
    ...(isMethod ? ['self'] : []),
    ...params.map((p) => p.stars + p.name + (p.annotated ? `: ${p.type.replace(/\s+/g, ' ')}` : '')),
  ].join(', ');

  const doc = [];
  const section = (title, body) => {
    if (body.length) doc.push(...(doc.length ? [''] : []), ...(title ? [title, ...indent(body)] : body));
  };
  section('', fn.role.trim() ? lines(fn.role.trim()) : []);
  section(
    'Args:',
    params
      .filter((p) => p.description || (p.type && !p.annotated))
      .flatMap((p) => {
        const type = p.type && !p.annotated ? ` (${lines(p.type).join(' ')})` : '';
        const [first, ...more] = lines(p.description);
        return [`${p.name}${type}: ${first}`.trimEnd(), ...indent(more)];
      }),
  );
  section('Returns:', returns && !returnsType ? lines(returns) : []);

  const comments = [
    ...context.calls(fn).map((text) => `Calls: ${text}`),
    ...fn.apis.filter((a) => a.name.trim()).map((a) => `API: ${a.name}`),
    ...fn.checklist.filter((c) => !c.done && c.text.trim()).map((c) => `TODO: ${c.text}`),
    ...(fn.notes.trim() ? [`Note: ${fn.notes.trim()}`] : []),
  ].flatMap((text) => lines(text).map((line) => `# ${line}`.trimEnd()));

  return [
    `def ${name}(${signature})${returnsType ? ` -> ${returns.replace(/\s+/g, ' ')}` : ''}:`,
    ...indent([...(doc.length ? docstring(doc) : []), ...comments, 'raise NotImplementedError']),
  ];
}

/** Names such as "User.save" become methods of a class. */
function moduleText(functions, calls) {
  const context = { calls, annotated: false };
  const top = new Set();
  const classes = new Map();
  const blocks = [];
  for (const fn of functions) {
    const parts = fn.name.replace(/\(.*$/s, '').split('.').filter((part) => part.trim());
    const own = parts.pop() ?? '';
    if (parts.length === 0) {
      blocks.push(definition(fn, unique(identifier(own, 'function'), top), false, context));
      continue;
    }
    const wanted = identifier(parts.join('_'), 'Class');
    if (!classes.has(wanted)) {
      const block = [`class ${unique(wanted, top)}:`];
      classes.set(wanted, { block, taken: new Set() });
      blocks.push(block);
    }
    const { block, taken } = classes.get(wanted);
    const method = definition(fn, unique(identifier(own, 'method'), taken), true, context);
    block.push(...(block.length > 1 ? [''] : []), ...indent(method));
  }
  if (context.annotated) blocks.unshift(['from __future__ import annotations']);
  return blocks.length ? `${blocks.map((block) => block.join('\n')).join('\n\n\n')}\n` : '';
}

/** null when the name says that the file is not Python. */
function pythonPath(name) {
  const parts = name
    .split(/[\\/]/)
    .map((part) => part.trim().replace(/[:*?"<>|\u0000-\u001f]/g, '_'))
    .filter((part) => part && !/^\.+$/.test(part));
  const last = parts.pop();
  if (!last) return null;
  const extension = /.\.([^.]+)$/.exec(last)?.[1].toLowerCase();
  if (extension && extension !== 'py') return null;
  return [...parts, extension ? last : `${last}.py`].join('/');
}

crescode.register({
  exports: {
    python({ design }) {
      const files = new Map(design.files.map((f) => [f.id, f]));
      const functions = new Map(design.functions.map((f) => [f.id, f]));
      const calls = (fn) =>
        design.calls
          .filter((c) => c.sourceId === fn.id)
          .map((c) => functions.get(c.targetId))
          .map((f) => `${f.name} (${files.get(f.fileId).name})`);

      const modules = new Map(); // two frames with one name are one file
      const skipped = [];
      for (const file of design.files) {
        const path = pythonPath(file.name);
        if (!path) {
          skipped.push(file.name);
          continue;
        }
        const own = design.functions
          .filter((f) => f.fileId === file.id)
          .sort((a, b) => a.y - b.y || a.x - b.x);
        modules.set(path, [...(modules.get(path) ?? []), ...own]);
      }
      const notes = [];
      if (modules.size === 0) notes.push(crescode.t('nothing'));
      if (skipped.length) notes.push([crescode.t('skipped'), ...skipped].join('\n'));
      return {
        files: [...modules].map(([path, list]) => ({ path, content: moduleText(list, calls) })),
        message: notes.length ? notes.join('\n\n').slice(0, 5000) : undefined,
      };
    },
  },
});
