import assert from "node:assert/strict";
import test from "node:test";
import {
  isWorkspaceManager,
  workspaceLocation,
} from "../components/app/workspace-navigation.ts";

test("keeps the active section for workspace detail routes", () => {
  for (const [url, section] of [
    ["/products/import", "/products"],
    ["/purchases/order-1", "/purchases"],
    ["/sales", "/sales"],
    ["/sales/order-1", "/sales/history"],
    ["/sales/returns/return-1", "/sales/history"],
    ["/sales/shifts/shift-1", "/sales/shifts"],
    ["/sales/history", "/sales/history"],
    ["/taxes", "/taxes"],
  ]) {
    assert.equal(workspaceLocation(url).path, section, url);
  }
});

test("limits manager navigation to the existing owner and admin roles", () => {
  assert.equal(isWorkspaceManager("owner"), true);
  assert.equal(isWorkspaceManager("admin"), true);
  assert.equal(isWorkspaceManager("member"), false);
  assert.equal(isWorkspaceManager("unknown"), false);
});
