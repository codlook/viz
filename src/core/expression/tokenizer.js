import { CodlookChartError, ErrorCodes } from "../errors.js";

/**
 * @typedef {"number"|"string"|"identifier"|"operator"|"punct"|"eof"} TokenType
 * @typedef {{ type: TokenType, value: string, pos: number }} Token
 */

const OPERATORS = [
  "===",
  "!==",
  "==",
  "!=",
  "<=",
  ">=",
  "&&",
  "||",
  "??",
  "<",
  ">",
  "+",
  "-",
  "*",
  "/",
  "%",
  "!",
  "?",
  ":",
];
const PUNCT = new Set(["(", ")", "[", "]", ",", ".", "{", "}"]);

/**
 * @param {string} ch
 */
const isIdentStart = (ch) => /[A-Za-z_$\u00C0-\u024F\u0130\u0131]/.test(ch);
/** @param {string} ch */
const isIdentPart = (ch) => isIdentStart(ch) || /[0-9]/.test(ch);

/**
 * Splits an expression string into tokens.
 * @param {string} src
 * @returns {Token[]}
 */
export function tokenize(src) {
  /** @type {Token[]} */
  const tokens = [];
  let i = 0;
  while (i < src.length) {
    const ch = src[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if (/[0-9]/.test(ch) || (ch === "." && /[0-9]/.test(src[i + 1] ?? ""))) {
      const m = /^(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?/.exec(src.slice(i));
      if (!m) throw syntax("Invalid number", i);
      tokens.push({ type: "number", value: m[0], pos: i });
      i += m[0].length;
      continue;
    }
    if (ch === '"' || ch === "'") {
      let j = i + 1;
      let out = "";
      while (j < src.length && src[j] !== ch) {
        if (src[j] === "\\") {
          const next = src[j + 1];
          const map = { n: "\n", t: "\t", r: "\r", "\\": "\\", '"': '"', "'": "'" };
          out += /** @type {Record<string, string>} */ (map)[next] ?? next;
          j += 2;
        } else {
          out += src[j++];
        }
      }
      if (j >= src.length) throw syntax("Unterminated string", i);
      tokens.push({ type: "string", value: out, pos: i });
      i = j + 1;
      continue;
    }
    if (isIdentStart(ch)) {
      let j = i + 1;
      while (j < src.length && isIdentPart(src[j])) j++;
      tokens.push({ type: "identifier", value: src.slice(i, j), pos: i });
      i = j;
      continue;
    }
    const op = OPERATORS.find((o) => src.startsWith(o, i));
    if (op) {
      tokens.push({ type: "operator", value: op, pos: i });
      i += op.length;
      continue;
    }
    if (PUNCT.has(ch)) {
      tokens.push({ type: "punct", value: ch, pos: i });
      i++;
      continue;
    }
    throw syntax(`Unexpected character "${ch}"`, i);
  }
  tokens.push({ type: "eof", value: "", pos: src.length });
  return tokens;
}

/**
 * @param {string} message
 * @param {number} pos
 */
export function syntax(message, pos) {
  return new CodlookChartError(ErrorCodes.EXPRESSION_SYNTAX, `${message} at position ${pos}`, {
    details: { pos },
  });
}
