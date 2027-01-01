const rawControlTags = new Set(["input", "button", "select", "textarea"]);
const bannedClassPattern =
  /^(?:btn|input|select|textarea|file-input|toggle|checkbox|radio|range|modal)(?:-[a-z0-9-]+)?$/;

function bannedTokens(value) {
  return [
    ...new Set(
      value.split(/\s+/).filter((token) => bannedClassPattern.test(token)),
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
    const source =
      context.sourceCode?.text ?? context.sourceCode?.getText?.() ?? "";
    const lines = source.split(/\r?\n/);
    const directivePattern = /eslint-disable(?:-next-line|-line)?\b[^\n\r]*/g;
    let match;
    while ((match = directivePattern.exec(source)) !== null) {
      const directive = match[0];
      if (/--\s+\S/.test(directive)) continue;
      const before = source.slice(0, match.index);
      const lineIndex = before.split(/\r?\n/).length - 1;
      const lineStart = before.lastIndexOf("\n") + 1;
      const column = match.index - lineStart;
      const lineText = lines[lineIndex] ?? directive;
      context.report({
        loc: {
          start: { line: lineIndex + 1, column },
          end: { line: lineIndex + 1, column: lineText.length },
        },
        message:
          'eslint-disable directives in ui-primitives require a non-empty "-- <reason>" description.',
      });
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
