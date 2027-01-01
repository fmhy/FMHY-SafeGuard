const test = require("node:test");
const assert = require("node:assert/strict");
const { JSDOM } = require("jsdom");
const { loadModules } = require("./helpers");

function setup(t) {
  const { window } = new JSDOM("<span>NEW</span>");
  t.after(() => window.close());
  const { document } = window;
  const badge = document.querySelector("span");
  const { settings } = loadModules({ window, document }).SafeGuard;
  const today = new Date().toISOString().slice(0, 10);
  settings.attachBadgeTooltip(badge, today, "New", "en", "dark");
  const tip = () => document.querySelector('[role="tooltip"]');
  function move(from, to) {
    from?.dispatchEvent(
      new window.MouseEvent("mouseleave", { relatedTarget: to }),
    );
    to?.dispatchEvent(
      new window.MouseEvent("mouseenter", { relatedTarget: from }),
    );
  }
  return { window, badge, tip, move };
}

test("NEW tooltip stays open across both directions of pointer travel", (t) => {
  const { badge, tip, move } = setup(t);
  move(null, badge);
  const original = tip();
  assert.notEqual(original.style.pointerEvents, "none");
  move(badge, original);
  assert.equal(tip(), original);
  move(original, badge);
  assert.equal(tip(), original);
  move(badge, original);
  move(original, null);
  assert.equal(tip(), null);
});

test("focus and hover independently keep NEW visible until Escape", (t) => {
  const { window, badge, tip, move } = setup(t);
  badge.focus();
  const original = tip();
  assert.ok(original);
  move(null, badge);
  move(badge, null);
  assert.equal(tip(), original);
  move(null, original);
  badge.blur();
  assert.equal(tip(), original);
  window.document.dispatchEvent(
    new window.KeyboardEvent("keydown", { key: "Escape" }),
  );
  assert.equal(tip(), null);
  badge.focus();
  assert.ok(tip());
  badge.blur();
  assert.equal(tip(), null);
});
