import { assert, test } from "../harness.js";
import { CURRENT_SPEC_VERSION, migrate } from "../../src/core/migrate.js";

test("migrate stamps the current version and rejects newer specs", () => {
  const out = migrate({ type: "stat" });
  assert.equal(out.version, CURRENT_SPEC_VERSION);
  assert.equal(migrate({ type: "stat", version: 1 }).version, 1);
  assert.throws(() => migrate({ type: "stat", version: 99 }), "UNSUPPORTED_VERSION");
});
