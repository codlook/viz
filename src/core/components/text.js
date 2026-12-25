// "text": a paragraph/heading with template interpolation. "html": sanitized rich text.

import { Component } from "../component.js";
import { el } from "../dom.js";
import { sanitizeHtml, sanitizeToFragment } from "../sanitize.js";

export const textSchema = {
  type: "object",
  properties: {
    type: { const: "text" },
    text: { type: "string", default: "" },
    as: {
      type: "string",
      enum: ["p", "h1", "h2", "h3", "h4", "span", "div", "small"],
      default: "p",
    },
    align: { type: "string", enum: ["left", "center", "right"], default: "left" },
  },
};

export class TextComponent extends Component {
  static type = "text";

  /** @returns {import("../registry.js").TextModel} */
  exportModel() {
    return {
      kind: "text",
      text: this.text(this.spec.text),
      as: String(this.spec.as ?? "p"),
      align: String(this.spec.align ?? "left"),
    };
  }

  renderContent() {
    if (!this.body) return;
    this.body.append(
      el(String(this.spec.as ?? "p"), {
        text: this.text(this.spec.text),
        style: { "text-align": String(this.spec.align ?? "left"), margin: "0" },
      }),
    );
  }
}

export const htmlSchema = {
  type: "object",
  properties: {
    type: { const: "html" },
    html: { type: "string", default: "" },
    allowDataImage: { type: "boolean", default: false },
  },
};

export class HtmlComponent extends Component {
  static type = "html";

  /** @returns {import("../registry.js").HtmlModel} */
  exportModel() {
    return {
      kind: "html",
      html: sanitizeHtml(this.text(this.spec.html), {
        allowDataImage: Boolean(this.spec.allowDataImage),
      }),
    };
  }

  renderContent() {
    if (!this.body) return;
    const html = this.text(this.spec.html);
    this.body.append(
      sanitizeToFragment(html, { allowDataImage: Boolean(this.spec.allowDataImage) }),
    );
  }
}

/** @type {import("../registry.js").ComponentDefinition} */
export const textDefinition = {
  schema: textSchema,
  create: (ctx, spec) => new TextComponent(ctx, spec),
  description: "Plain text with {{ }} interpolation.",
};

/** @type {import("../registry.js").ComponentDefinition} */
export const htmlDefinition = {
  schema: htmlSchema,
  create: (ctx, spec) => new HtmlComponent(ctx, spec),
  description: "Sanitized HTML block.",
};
