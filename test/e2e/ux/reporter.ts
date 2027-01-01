import type {
  FullResult,
  Reporter,
  TestCase,
  TestResult,
} from "@playwright/test/reporter";
import fs from "node:fs";
import path from "node:path";
import { UX_BASELINES } from "./baselines";
import { buildUxReport, UX_PARTS_DIR, writeJsonAtomic } from "./report";
import type { UxCheckPart } from "./types";

export default class UxReportReporter implements Reporter {
  private startedAt = Date.now();
  private outputFile = path.resolve(".e2e/ux-report.json");

  onBegin() {
    this.startedAt = Date.now();
    fs.rmSync(UX_PARTS_DIR, { recursive: true, force: true });
    fs.mkdirSync(UX_PARTS_DIR, { recursive: true });
    fs.rmSync(this.outputFile, { force: true });
  }

  onTestEnd(_test: TestCase, _result: TestResult) {
    void _test;
    void _result;
  }

  onEnd(_result: FullResult) {
    void _result;
    if (!fs.existsSync(UX_PARTS_DIR)) {
      throw new Error("UX report parts directory is missing");
    }
    const files = fs
      .readdirSync(UX_PARTS_DIR)
      .filter((name) => name.endsWith(".json"))
      .sort();
    if (files.length === 0) {
      throw new Error("No UX report parts were written; UX tests did not run");
    }
    const parts = files.map((name) => {
      const raw = fs.readFileSync(path.join(UX_PARTS_DIR, name), "utf8");
      return JSON.parse(raw) as UxCheckPart;
    });
    const report = buildUxReport(
      parts,
      UX_BASELINES,
      new Date(this.startedAt).toISOString(),
      Date.now() - this.startedAt,
    );
    writeJsonAtomic(this.outputFile, report);
    fs.rmSync(UX_PARTS_DIR, { recursive: true, force: true });
  }
}
