import { spawn } from 'child_process';
import path from 'path';
import fs from 'fs';

export interface TestResultData {
  scriptName: string;
  status: 'PASSED' | 'FAILED' | 'SKIPPED' | 'TIMED_OUT';
  durationMs: number;
  errorMessage?: string;
  errorStack?: string;
  retries: number;
}

export interface RunnerResult {
  results: TestResultData[];
  totalTests: number;
  passedTests: number;
  failedTests: number;
  durationMs: number;
}

interface PlaywrightJsonReport {
  suites?: PlaywrightSuite[];
  stats?: {
    startTime: string;
    duration: number;
  };
}

interface PlaywrightSuite {
  title: string;
  file?: string;
  specs?: PlaywrightSpec[];
  suites?: PlaywrightSuite[];
}

interface PlaywrightSpec {
  title: string;
  file: string;
  line: number;
  column: number;
  tests: PlaywrightTest[];
}

interface PlaywrightTest {
  timeout: number;
  retries: number;
  results: PlaywrightTestResult[];
  status: 'expected' | 'unexpected' | 'skipped' | 'flaky';
}

interface PlaywrightTestResult {
  workerIndex: number;
  status: 'passed' | 'failed' | 'skipped' | 'timedOut';
  duration: number;
  error?: { message?: string; stack?: string };
  retry: number;
}

export function writePlaywrightConfig(
  dir: string,
  workerCount: number,
  timeoutMs: number
): string {
  const config = `
const { defineConfig } = require('@playwright/test');
module.exports = defineConfig({
  testDir: './scripts',
  timeout: ${timeoutMs},
  workers: ${workerCount},
  retries: 0,
  reporter: [['json', { outputFile: 'results.json' }]],
  use: {
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
    trace: 'retain-on-failure',
  },
  outputDir: './artifacts',
});
`;
  const configPath = path.join(dir, 'playwright.config.js');
  fs.writeFileSync(configPath, config.trim());
  return configPath;
}

export async function runPlaywright(
  dir: string,
  envVars: Record<string, string>,
  timeoutMs: number
): Promise<RunnerResult> {
  const start = Date.now();

  await new Promise<void>((resolve, reject) => {
    const proc = spawn('npx', ['playwright', 'test'], {
      cwd: dir,
      env: { ...process.env, ...envVars },
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    let stderr = '';
    proc.stdout.on('data', () => { /* JSON output goes to results.json via config */ });
    proc.stderr.on('data', (d: Buffer) => { stderr += d.toString(); });

    const timer = setTimeout(() => {
      proc.kill('SIGTERM');
      reject(new Error(`Playwright process timed out after ${timeoutMs}ms`));
    }, timeoutMs + 30000);

    proc.on('close', (code) => {
      clearTimeout(timer);
      // Playwright exits 1 on test failures — that is expected
      if (code !== 0 && code !== 1) {
        reject(new Error(`Playwright exited with code ${code}.\nSTDERR: ${stderr}`));
      } else {
        resolve();
      }
    });

    proc.on('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
  });

  const elapsed = Date.now() - start;
  const resultsPath = path.join(dir, 'results.json');
  const report: PlaywrightJsonReport = fs.existsSync(resultsPath)
    ? JSON.parse(fs.readFileSync(resultsPath, 'utf-8'))
    : { suites: [] };

  const results = parseReport(report);
  const passed = results.filter(r => r.status === 'PASSED').length;
  const failed = results.filter(r => r.status === 'FAILED' || r.status === 'TIMED_OUT').length;

  return {
    results,
    totalTests: results.length,
    passedTests: passed,
    failedTests: failed,
    durationMs: elapsed,
  };
}

function parseReport(report: PlaywrightJsonReport): TestResultData[] {
  const out: TestResultData[] = [];

  function walkSuites(suites: PlaywrightSuite[]): void {
    for (const suite of suites) {
      if (suite.specs) {
        for (const spec of suite.specs) {
          const test = spec.tests[0];
          if (!test) continue;

          const lastResult = test.results[test.results.length - 1];
          if (!lastResult) continue;

          let status: TestResultData['status'] = 'PASSED';
          if (lastResult.status === 'failed') status = 'FAILED';
          else if (lastResult.status === 'timedOut') status = 'TIMED_OUT';
          else if (lastResult.status === 'skipped') status = 'SKIPPED';

          out.push({
            scriptName: spec.file || suite.file || spec.title,
            status,
            durationMs: lastResult.duration,
            errorMessage: lastResult.error?.message,
            errorStack: lastResult.error?.stack,
            retries: test.retries,
          });
        }
      }
      if (suite.suites) {
        walkSuites(suite.suites);
      }
    }
  }

  if (report.suites) walkSuites(report.suites);
  return out;
}
