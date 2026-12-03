import assert from "node:assert/strict";
import Module from "node:module";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

// tsx delegates .css imports to Node CJS loader; stub CSS Modules before loading LoginForm.
const cssProxy = new Proxy(
  {},
  {
    get: (_target, prop) => {
      if (prop === "__esModule") return false;
      if (typeof prop === "symbol") return undefined;
      return String(prop);
    },
  },
);
const nodeModule = Module as unknown as {
  _extensions: Record<string, (m: { exports: unknown }) => void>;
};
nodeModule._extensions[".css"] = (m) => {
  m.exports = cssProxy;
};

// Before hydration (or with scripts disabled), credentials must never enter the URL.
for (const [role, homePath] of [["teacher", "/teacher"], ["student", "/student"], ["admin", "/admin"]] as const) {
  test(`${role} 登录表单的 HTML 使用 POST`, async () => {
    const { LoginForm } = await import("./login-form");
    const html = renderToStaticMarkup(createElement(LoginForm, {
      role, homePath, identifierLabel: "账号", identifierPlaceholder: "账号",
    }));
    assert.match(html, /<form\b[^>]*\bmethod="post"/i);
    assert.doesNotMatch(html, /<form\b[^>]*\bmethod="get"/i);
  });
}
