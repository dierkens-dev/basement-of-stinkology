import fs from "node:fs";

const EXPECTED_TESTS = 221;
const EXPECTED_UX_ENTRIES = 60;
const EXPECTED_UX_CHECKS = 474;
const EXPECTED_VIEWPORTS = [
  "320x568",
  "360x640",
  "375x812",
  "375x667",
  "768x1024",
  "1024x768",
  "1099x800",
  "1280x800",
];
const resultsPath = ".e2e/results.json";
const uxReportPath = ".e2e/ux-report.json";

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

if (!fs.existsSync(uxReportPath)) {
  console.error(`Missing ${uxReportPath}`);
  process.exit(1);
}

let uxReport;
try {
  uxReport = JSON.parse(fs.readFileSync(uxReportPath, "utf8"));
} catch (error) {
  console.error(`Could not parse ${uxReportPath}: ${error.message}`);
  process.exit(1);
}

const failUx = (message) => {
  console.error(`UX report failed: ${message}`);
  process.exit(1);
};

if (uxReport.schemaVersion !== 1) failUx("schemaVersion must be 1");
if (uxReport.suite !== "ux-audit") failUx("suite must be ux-audit");
if (JSON.stringify(uxReport.viewports) !== JSON.stringify(EXPECTED_VIEWPORTS)) {
  failUx(`viewports mismatch: ${JSON.stringify(uxReport.viewports)}`);
}
if (uxReport.manifestEntries !== EXPECTED_UX_ENTRIES) {
  failUx(
    `expected ${EXPECTED_UX_ENTRIES} manifest entries, found ${uxReport.manifestEntries}`,
  );
}
if (uxReport.checksRun !== EXPECTED_UX_CHECKS) {
  failUx(`expected ${EXPECTED_UX_CHECKS} checks, found ${uxReport.checksRun}`);
}
const summary = uxReport.summary ?? {};
if (summary.failed !== 0) {
  failUx(`${summary.failed} failed check(s)`);
}
if (
  summary.passed + summary.baselined + summary.failed !==
  uxReport.checksRun
) {
  failUx("summary counts do not sum to checksRun");
}
if ((uxReport.baselines?.stale ?? []).length !== 0) {
  failUx(`stale baselines: ${(uxReport.baselines?.stale ?? []).join(", ")}`);
}
for (const violation of uxReport.violations ?? []) {
  if (!violation.baselineId || !violation.baselineIssue) {
    failUx(
      `unbaselined violation in report: ${violation.entryId} ${violation.viewportId} ${violation.invariant} ${violation.target}`,
    );
  }
}

console.log(`E2E results ok: ${stats.expected} passed, 0 skipped`);
console.log(
  `UX report ok: ${uxReport.manifestEntries} entries, ${uxReport.checksRun} checks, 0 failed, 0 stale baselines`,
);
