// Pratt parser producing a small AST. Only pure expressions are accepted: no assignment,
// no `new`, no `this`, no function definitions, no statements.

import { syntax, tokenize } from "./tokenizer.js";

/**
 * @typedef {{ type: "Literal", value: unknown }} LiteralNode
 * @typedef {{ type: "Identifier", name: string }} IdentifierNode
 * @typedef {{ type: "Member", object: Node, property: Node, computed: boolean }} MemberNode
 * @typedef {{ type: "Call", callee: string, args: Node[] }} CallNode
 * @typedef {{ type: "Unary", operator: string, argument: Node }} UnaryNode
 * @typedef {{ type: "Binary", operator: string, left: Node, right: Node }} BinaryNode
 * @typedef {{ type: "Logical", operator: string, left: Node, right: Node }} LogicalNode
 * @typedef {{ type: "Conditional", test: Node, consequent: Node, alternate: Node }} ConditionalNode
 * @typedef {{ type: "Array", elements: Node[] }} ArrayNode
 * @typedef {{ type: "Object", entries: { key: string, value: Node }[] }} ObjectNode
 * @typedef {LiteralNode|IdentifierNode|MemberNode|CallNode|UnaryNode|BinaryNode|LogicalNode|ConditionalNode|ArrayNode|ObjectNode} Node
 */

/** @type {Record<string, number>} */
const BINARY_PRECEDENCE = {
  "??": 2,
  "||": 3,
  "&&": 4,
  "==": 5,
  "!=": 5,
  "===": 5,
  "!==": 5,
  "<": 6,
  "<=": 6,
  ">": 6,
  ">=": 6,
  "+": 7,
  "-": 7,
  "*": 8,
  "/": 8,
  "%": 8,
};

const KEYWORDS = new Map([
  ["true", true],
  ["false", false],
  ["null", null],
]);
const RESERVED = new Set(["this", "new", "function", "class", "import", "eval", "arguments"]);
// Nesting limit: deeper expressions are hostile input, and the recursive parser/evaluator must
// fail with a CodlookChartError rather than a stack overflow.
const MAX_DEPTH = 200;

/**
 * Parses an expression into an AST.
 * @param {string} src
 * @returns {Node}
 */
export function parse(src) {
  const tokens = tokenize(src);
  let index = 0;

  const peek = () => tokens[index];
  const next = () => tokens[index++];
  /** @param {string} value @param {string} [type] */
  const accept = (value, type) => {
    const t = peek();
    if (t.value === value && (!type || t.type === type) && t.type !== "string") {
      index++;
      return true;
    }
    return false;
  };
  /** @param {string} value */
  const expect = (value) => {
    const t = peek();
    if (t.value !== value || t.type === "string") {
      throw syntax(`Expected "${value}" but found "${t.value || "end"}"`, t.pos);
    }
    index++;
  };

  let depth = 0;
  /**
   * @param {number} [minPrec]
   * @returns {Node}
   */
  function parseExpression(minPrec = 0) {
    if (++depth > MAX_DEPTH) throw syntax("Expression too deeply nested", peek().pos);
    try {
      return parseExpressionInner(minPrec);
    } finally {
      depth--;
    }
  }
  /** @param {number} minPrec @returns {Node} */
  function parseExpressionInner(minPrec) {
    let left = parseUnary();
    // Left-associative chains (a + b + c + …) nest the AST one level per operator; cap them like
    // parentheses so evaluation never overflows the stack.
    let chain = 0;
    for (;;) {
      const t = peek();
      if (t.type === "operator" || t.type === "identifier") {
        if (chain > MAX_DEPTH) throw syntax("Expression has too many chained operators", t.pos);
      }
      if (t.type === "operator" && t.value === "?" && minPrec <= 1) {
        next();
        const consequent = parseExpression(1);
        expect(":");
        const alternate = parseExpression(1);
        left = { type: "Conditional", test: left, consequent, alternate };
        continue;
      }
      if (t.type === "operator" && t.value in BINARY_PRECEDENCE) {
        const prec = BINARY_PRECEDENCE[t.value];
        if (prec < minPrec || prec === 0) break;
        next();
        chain++;
        const right = parseExpression(prec + 1);
        const op = t.value === "===" ? "==" : t.value === "!==" ? "!=" : t.value;
        left = op === "&&" || op === "||" || op === "??"
          ? { type: "Logical", operator: op, left, right }
          : { type: "Binary", operator: op, left, right };
        continue;
      }
      // Word operators: and / or / not are accepted for readability.
      if (t.type === "identifier" && (t.value === "and" || t.value === "or")) {
        const op = t.value === "and" ? "&&" : "||";
        const prec = BINARY_PRECEDENCE[op];
        if (prec < minPrec) break;
        next();
        chain++;
        const right = parseExpression(prec + 1);
        left = { type: "Logical", operator: op, left, right };
        continue;
      }
      break;
    }
    return left;
  }

  /** @returns {Node} */
  function parseUnary() {
    const t = peek();
    if (t.type === "operator" && (t.value === "-" || t.value === "!" || t.value === "+")) {
      next();
      return { type: "Unary", operator: t.value, argument: parseUnary() };
    }
    if (t.type === "identifier" && t.value === "not") {
      next();
      return { type: "Unary", operator: "!", argument: parseUnary() };
    }
    return parsePostfix(parsePrimary());
  }

  /**
   * @param {Node} node
   * @returns {Node}
   */
  function parsePostfix(node) {
    for (;;) {
      if (accept(".", "punct")) {
        const t = next();
        if (t.type !== "identifier") throw syntax("Expected property name", t.pos);
        node = {
          type: "Member",
          object: node,
          property: { type: "Literal", value: t.value },
          computed: false,
        };
        continue;
      }
      if (accept("[", "punct")) {
        const property = parseExpression();
        expect("]");
        node = { type: "Member", object: node, property, computed: true };
        continue;
      }
      break;
    }
    return node;
  }

  /** @returns {Node} */
  function parsePrimary() {
    const t = next();
    switch (t.type) {
      case "number":
        return { type: "Literal", value: Number(t.value) };
      case "string":
        return { type: "Literal", value: t.value };
      case "identifier": {
        if (KEYWORDS.has(t.value)) return { type: "Literal", value: KEYWORDS.get(t.value) };
        if (RESERVED.has(t.value)) throw syntax(`Reserved word "${t.value}"`, t.pos);
        if (accept("(", "punct")) {
          /** @type {Node[]} */
          const args = [];
          if (!accept(")", "punct")) {
            do args.push(parseExpression()); while (accept(",", "punct"));
            expect(")");
          }
          return { type: "Call", callee: t.value, args };
        }
        return { type: "Identifier", name: t.value };
      }
      case "punct": {
        if (t.value === "(") {
          const inner = parseExpression();
          expect(")");
          return inner;
        }
        if (t.value === "[") {
          /** @type {Node[]} */
          const elements = [];
          if (!accept("]", "punct")) {
            do elements.push(parseExpression()); while (accept(",", "punct"));
            expect("]");
          }
          return { type: "Array", elements };
        }
        if (t.value === "{") {
          /** @type {{ key: string, value: Node }[]} */
          const entries = [];
          if (!accept("}", "punct")) {
            do {
              const k = next();
              if (k.type !== "identifier" && k.type !== "string") {
                throw syntax("Expected object key", k.pos);
              }
              expect(":");
              entries.push({ key: k.value, value: parseExpression() });
            } while (accept(",", "punct"));
            expect("}");
          }
          return { type: "Object", entries };
        }
        throw syntax(`Unexpected "${t.value}"`, t.pos);
      }
      case "eof":
        throw syntax("Unexpected end of expression", t.pos);
      default:
        throw syntax(`Unexpected "${t.value}"`, t.pos);
    }
  }

  const ast = parseExpression();
  const last = peek();
  if (last.type !== "eof") throw syntax(`Unexpected "${last.value}"`, last.pos);
  return ast;
}
