import nodemailer from 'nodemailer';
import { env } from '../config/env';

function createTransporter() {
  if (!env.SMTP_HOST) {
    console.warn('[Email] SMTP not configured; emails will be logged only.');
    return null;
  }
  return nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_PORT === 465,
    auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASS } : undefined,
  });
}

export interface FailureEmailOptions {
  to: string[];
  suiteName: string;
  environment: string;
  runId: string;
  totalTests: number;
  passedTests: number;
  failedTests: number;
  failedTestNames: string[];
  startedAt: Date;
}

export async function sendFailureEmail(opts: FailureEmailOptions): Promise<void> {
  const { to, suiteName, environment, runId, totalTests, passedTests, failedTests, failedTestNames, startedAt } = opts;
  const runUrl = `${env.APP_URL}/runs/${runId}`;
  const failedList = failedTestNames.map(n => `• ${n}`).join('\n');
  const timestamp = startedAt.toLocaleString('en-US', { timeZone: 'UTC' });

  const text = `RehearsalLab Failure Report

Suite: ${suiteName}
Environment: ${environment}
Run Time: ${timestamp} UTC

Results:
  ${passedTests} Passed
  ${failedTests} Failed
  ${totalTests} Total

Failed Tests:
${failedList}

View full report:
${runUrl}
`;

  const html = `
<h2>RehearsalLab Failure Report</h2>
<table>
  <tr><td><strong>Suite</strong></td><td>${suiteName}</td></tr>
  <tr><td><strong>Environment</strong></td><td>${environment}</td></tr>
  <tr><td><strong>Run Time</strong></td><td>${timestamp} UTC</td></tr>
</table>
<h3>Results</h3>
<p>✅ ${passedTests} Passed &nbsp; ❌ ${failedTests} Failed &nbsp; Total: ${totalTests}</p>
<h3>Failed Tests</h3>
<ul>${failedTestNames.map(n => `<li>${n}</li>`).join('')}</ul>
<p><a href="${runUrl}">View full report →</a></p>
`;

  const subject = `RehearsalLab Failure – ${suiteName}`;

  const transporter = createTransporter();
  if (!transporter) {
    console.log(`[Email] Would send to ${to.join(', ')}:\n${text}`);
    return;
  }

  await transporter.sendMail({
    from: env.EMAIL_FROM,
    to: to.join(', '),
    subject,
    text,
    html,
  });

  console.log(`[Email] Failure notification sent to ${to.join(', ')}`);
}
