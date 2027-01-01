const rawControlTags = new Set(["input", "button", "select", "textarea"]);
const bannedClassPattern =
  /^(?:btn|input|select|textarea|file-input|toggle|checkbox|radio|range|modal)(?:-[a-z0-9-]+)?$/;

const selectUtilities = new Set([
  "select-none",
  "select-text",
  "select-all",
  "select-auto",
]);

function bannedTokens(value) {
  return [
    ...new Set(
      value
        .split(/\s+/)
        .map((token) => token.split(":").at(-1) ?? token)
        .filter((token) => {
          if (selectUtilities.has(token)) return false;
          return bannedClassPattern.test(token);
        }),
    ),
  ];
}

function collectClassStrings(node, out = []) {
  if (!node || typeof node !== "object") return out;

  switch (node.type) {
    case "Literal":
    case "StringLiteral":
      if (typeof node.value === "string") out.push(node.value);
      break;
    case "TemplateLiteral":
      for (const quasi of node.quasis ?? []) {
        out.push(quasi.value?.cooked ?? quasi.value?.raw ?? "");
      }
      break;
    case "ObjectExpression":
      for (const prop of node.properties ?? []) {
        if (prop.type !== "Property") continue;
        if (
          prop.key?.type === "Literal" &&
          typeof prop.key.value === "string"
        ) {
          out.push(prop.key.value);
        } else if (prop.key?.type === "Identifier" && !prop.computed) {
          out.push(prop.key.name);
        }
      }
      break;
    case "ArrayExpression":
      for (const element of node.elements ?? []) {
        if (element) collectClassStrings(element, out);
      }
      break;
    case "CallExpression":
      for (const argument of node.arguments ?? []) {
        collectClassStrings(argument, out);
      }
      break;
    case "ConditionalExpression":
      collectClassStrings(node.consequent, out);
      collectClassStrings(node.alternate, out);
      break;
    case "LogicalExpression":
      collectClassStrings(node.left, out);
      collectClassStrings(node.right, out);
      break;
    case "BinaryExpression":
      if (node.operator === "+") {
        collectClassStrings(node.left, out);
        collectClassStrings(node.right, out);
      }
      break;
    default:
      break;
  }

  return out;
}

function staticHiddenAttributeVue(element) {
  return (element.startTag?.attributes ?? []).some(
    (attr) =>
      !attr.directive &&
      attr.key?.name === "type" &&
      attr.value?.value === "hidden",
  );
}

function staticHiddenAttributeJsx(node) {
  return (node.attributes ?? []).some((attr) => {
    if (attr.type !== "JSXAttribute" || attr.name?.name !== "type")
      return false;
    const value = attr.value;
    return (
      (value?.type === "Literal" || value?.type === "StringLiteral") &&
      value.value === "hidden"
    );
  });
}

const noRawControls = {
  meta: {
    type: "problem",
    docs: {
      description: "Reject raw form controls outside src/components/ui",
    },
    messages: {},
    schema: [],
  },
  create(context) {
    function reportNode(node, tag) {
      context.report({
        node,
        message: `Do not use raw <${tag}> outside src/components/ui; use a ui-primitives Ui* component instead.`,
      });
    }

    const jsxVisitor = {
      JSXOpeningElement(node) {
        const name =
          node.name?.type === "JSXIdentifier" ? node.name.name : null;
        if (!name || !rawControlTags.has(name)) return;
        if (name === "input" && staticHiddenAttributeJsx(node)) return;
        reportNode(node, name);
      },
    };

    const templateVisitor = {
      VElement(node) {
        const name = (node.rawName ?? node.name ?? "").toLowerCase();
        if (!rawControlTags.has(name)) return;
        if (name === "input" && staticHiddenAttributeVue(node)) return;
        reportNode(node, name);
      },
    };

    const services =
      context.sourceCode?.parserServices ?? context.parserServices;
    if (services?.defineTemplateBodyVisitor) {
      return services.defineTemplateBodyVisitor(templateVisitor, jsxVisitor);
    }
    return jsxVisitor;
  },
};

const noControlClasses = {
  meta: {
    type: "problem",
    docs: {
      description:
        "Reject DaisyUI control and modal classes outside src/components/ui",
    },
    messages: {},
    schema: [],
  },
  create(context) {
    function reportAttribute(node, tokens) {
      context.report({
        node,
        message: `Do not hand-roll DaisyUI control or modal class ${tokens
          .map((token) => `"${token}"`)
          .join(
            ", ",
          )} outside src/components/ui; use a ui-primitives Ui* component instead.`,
      });
    }

    const jsxVisitor = {
      JSXOpeningElement(node) {
        for (const attr of node.attributes ?? []) {
          if (attr.type !== "JSXAttribute") continue;
          if (attr.name?.name !== "class" && attr.name?.name !== "className")
            continue;
          const value = attr.value;
          let strings = [];
          if (value?.type === "Literal" || value?.type === "StringLiteral") {
            if (typeof value.value === "string") strings = [value.value];
          } else if (value?.type === "JSXExpressionContainer") {
            strings = collectClassStrings(value.expression);
          }
          const tokens = [
            ...new Set(strings.flatMap((text) => bannedTokens(text))),
          ];
          if (tokens.length > 0) reportAttribute(attr, tokens);
        }
      },
    };

    const templateVisitor = {
      VAttribute(node) {
        if (!node.key) return;
        let strings = [];
        if (!node.directive && node.key.name === "class") {
          if (typeof node.value?.value === "string")
            strings = [node.value.value];
        } else if (
          node.directive &&
          node.key.name?.name === "bind" &&
          node.key.argument?.name === "class"
        ) {
          strings = collectClassStrings(node.value?.expression);
        } else {
          return;
        }
        const tokens = [
          ...new Set(strings.flatMap((text) => bannedTokens(text))),
        ];
        if (tokens.length > 0) reportAttribute(node, tokens);
      },
    };

    const services =
      context.sourceCode?.parserServices ?? context.parserServices;
    if (services?.defineTemplateBodyVisitor) {
      return services.defineTemplateBodyVisitor(templateVisitor, jsxVisitor);
    }
    return jsxVisitor;
  },
};

function directiveComments(context) {
  const source =
    context.sourceCode?.text ?? context.sourceCode?.getText?.() ?? "";
  const comments = [];
  const seen = new Set();

  function add(text, startLine, startColumn) {
    const key = `${startLine}:${startColumn}:${text}`;
    if (seen.has(key)) return;
    seen.add(key);
    comments.push({ text, startLine, startColumn });
  }

  for (const comment of context.sourceCode?.getAllComments?.() ?? []) {
    add(comment.value, comment.loc.start.line, comment.loc.start.column);
  }

  if (source.includes("<template")) {
    const htmlComment = /<!--([\s\S]*?)-->/g;
    let match;
    while ((match = htmlComment.exec(source)) !== null) {
      const before = source.slice(0, match.index);
      const startLine = before.split(/\r?\n/).length;
      const lineStart = before.lastIndexOf("\n") + 1;
      const startColumn = match.index - lineStart;
      add(match[1] ?? "", startLine, startColumn);
    }
  }

  return comments;
}

const requireDisableReason = {
  meta: {
    type: "problem",
    docs: {
      description: "Require a reason on eslint-disable directives",
    },
    messages: {},
    schema: [],
  },
  create(context) {
    const directivePattern = /^\s*(eslint-disable(?:-next-line|-line)?)\b(.*)$/;
    for (const comment of directiveComments(context)) {
      const commentLines = comment.text.split(/\r?\n/);
      const blockHasReason = /--\s+\S/.test(comment.text);
      for (let index = 0; index < commentLines.length; index += 1) {
        const line = commentLines[index] ?? "";
        const match = directivePattern.exec(line);
        if (!match) continue;
        const kind = match[1] ?? "";
        const rest = match[2] ?? "";
        const hasReason =
          kind === "eslint-disable" ? blockHasReason : /--\s+\S/.test(rest);
        if (hasReason) continue;
        const lineNumber = comment.startLine + index;
        context.report({
          loc: {
            start: {
              line: lineNumber,
              column: index === 0 ? comment.startColumn : 0,
            },
            end: {
              line: lineNumber,
              column: line.length,
            },
          },
          message:
            'eslint-disable directives in ui-primitives require a non-empty "-- <reason>" description.',
        });
      }
    }
    return {};
  },
};

export default {
  rules: {
    "no-raw-controls": noRawControls,
    "no-control-classes": noControlClasses,
    "require-disable-reason": requireDisableReason,
  },
};
