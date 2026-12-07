#!/usr/bin/env node
import { cliUsage, parseCliArgs, runCheckCommand, runReportCommand } from '../src/cli.mjs';

const { command, options } = parseCliArgs(process.argv.slice(2));

if (command === 'help' || options.help) {
  console.log(cliUsage());
  process.exit(0);
}

if (command === 'serve') {
  if (options.port) process.env.PORT = String(options.port);
  await import('../src/server.mjs');
} else if (command === 'report') {
  try {
    const res = await runReportCommand(options);
    if (!options.out) process.stdout.write(res.output + '\n');
    else console.log(`리포트를 저장했습니다: ${options.out}`);
    process.exit(res.exitCode);
  } catch (error) {
    console.error(`Audit Studio report 오류: ${error.message}`);
    process.exit(2);
  }
} else if (command === 'check') {
  try {
    const res = await runCheckCommand(options);
    if (!options.out) process.stdout.write(res.output + '\n');
    else {
      console.log(
        `검수 완료 (${res.verdict}, 이슈 ${res.findingCount}건) → ${options.out}`
      );
    }
    process.exit(res.exitCode);
  } catch (error) {
    console.error(`Audit Studio check 오류: ${error.message}`);
    process.exit(2);
  }
} else {
  console.error(`알 수 없는 명령입니다: ${command}\n`);
  console.log(cliUsage());
  process.exit(2);
}
