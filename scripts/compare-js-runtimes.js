/**
 * Runs bench-js-runtimes under several runtimes, one process at a time, and compares nodes per ms.
 *   node scripts/compare-js-runtimes.js [--rounds 6] "Node=node scripts/bench-js-runtimes.js" "Bun AOT=/tmp/bench"
 * Each process counts once, by its fastest warm pass: other programs can only slow a pass down.
 * The order rotates every round, so a busy moment on the machine does not always hit the same runtime.
 */
import {execFileSync} from 'node:child_process';
import os from 'node:os';

const args = process.argv.slice(2);
const at = args.indexOf('--rounds');
const rounds = at < 0 ? 6 : Number(args.splice(at, 2)[1]);
const runs = args.map((arg) => { const [name, ...command] = arg.split('='); return {name, command: command.join('=').split(' '), found: []}; });
const loads = [];
for (let round = 0; round < rounds; round += 1) {
  loads.push(os.loadavg()[0].toFixed(1));
  for (let i = 0; i < runs.length; i += 1) {
    const run = runs[(i + round) % runs.length], [file, ...rest] = run.command;
    run.found.push(JSON.parse(execFileSync(file, rest, {encoding: 'utf8'})));
  }
}
const speedOf = (found, profile) => found[profile].nodes / found[profile].fastest;
const median = (values) => { const v = [...values].sort((a, b) => a - b), m = v.length >> 1; return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2; };
for (const profile of Object.keys(runs[0].found[0])) {
  const work = new Set(runs.flatMap((run) => run.found.map((f) => `${f[profile].nodes}/${f[profile].scores}`)));
  if (work.size !== 1) throw new Error(`Runtimes searched different work: ${[...work]}`);
  const base = median(runs[0].found.map((f) => speedOf(f, profile)));
  console.log(`\n${profile}: ${runs[0].found[0][profile].nodes} nodes per pass, identical in every run`);
  console.log(`| Runtime | Nodes per ms, median | Range | Against ${runs[0].name} | First pass, ms |\n| --- | ---: | ---: | ---: | ---: |`);
  for (const {name, found} of runs) {
    const speed = found.map((f) => speedOf(f, profile));
    console.log(`| ${name} | ${Math.round(median(speed))} | ${Math.round(Math.min(...speed))} to ${Math.round(Math.max(...speed))} | ${(median(speed) / base).toFixed(2)}x | ${Math.round(median(found.map((f) => f[profile].cold)))} |`);
  }
}
console.log(`\nBest single process: ${runs.map(({name, found}) => `${name} ${Object.keys(found[0]).map((p) => Math.round(Math.max(...found.map((f) => speedOf(f, p))))).join(' / ')}`).join('; ')}`);
console.log(`\n${os.cpus()[0].model}, ${rounds} rounds, one-minute load at the start of each: ${loads.join(', ')}`);
