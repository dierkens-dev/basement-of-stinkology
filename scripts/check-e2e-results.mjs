import fs from "node:fs";

const EXPECTED_TESTS = 17;
const resultsPath = ".e2e/results.json";

if (!fs.existsSync(resultsPath)) {
  console.error(`Missing ${resultsPath}`);
  process.exit(1);
}

let report;
try {
  report = JSON.parse(fs.readFileSync(resultsPath, "utf8"));
} catch (error) {
  console.error(`Could not parse ${resultsPath}: ${error.message}`);
  process.exit(1);
}

const stats = report.stats ?? {};
if (stats.skipped !== 0) {
  console.error(`E2E results failed: ${stats.skipped} skipped test(s)`);
  process.exit(1);
}
if (stats.unexpected !== 0) {
  console.error(`E2E results failed: ${stats.unexpected} unexpected result(s)`);
  process.exit(1);
}
if (stats.flaky !== 0) {
  console.error(`E2E results failed: ${stats.flaky} flaky test(s)`);
  process.exit(1);
}
if (stats.expected !== EXPECTED_TESTS) {
  console.error(
    `E2E results failed: expected ${EXPECTED_TESTS} tests, found ${stats.expected}`,
  );
  process.exit(1);
}

console.log(`E2E results ok: ${stats.expected} passed, 0 skipped`);
