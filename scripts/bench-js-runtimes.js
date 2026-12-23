// Times the unchanged search at a fixed depth so runtimes can be compared on identical work.
// node scripts/bench-js-runtimes.js | bun scripts/bench-js-runtimes.js
// bun build --compile --aot --outfile=/tmp/bench scripts/bench-js-runtimes.js && /tmp/bench
// scripts/compare-js-runtimes.js runs several of these in turn and prints the table.
import corpus from '../research/search-performance-v2/positions.json' with { type: 'json' };
import { analyzeAction } from '../src/bot.js';

const PASSES = 6;
const profiles = {
  reference: { depth: 4, repetitionAversion: true },
  competitive: { profile: 'competitive', depth: 4 },
};
const report = {};
for (const [name, options] of Object.entries(profiles)) {
  const millis = [];
  let work;
  for (let pass = 0; pass < PASSES; pass += 1) {
    let nodes = 0;
    let scores = 0;
    const start = performance.now();
    for (const { position } of corpus) {
      const result = analyzeAction(position, options);
      nodes += result.nodes;
      scores += result.score;
    }
    millis.push(Math.round(performance.now() - start));
    if (work && (work.nodes !== nodes || work.scores !== scores)) throw new Error('Work changed between passes');
    work = { nodes, scores };
  }
  const warm = millis.slice(2).sort((a, b) => a - b);
  report[name] = { cold: millis[0], warmMedian: warm[Math.floor(warm.length / 2)], fastest: warm[0], millis, ...work };
}
console.log(JSON.stringify(report));
