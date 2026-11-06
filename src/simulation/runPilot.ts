import { runPilotSimulation } from './pilotHarness';

async function main() {
  console.log('===========================================================');
  console.log('  STAGE 1: 20,000-Answer Simulation Pilot (All 4 Arms)     ');
  console.log('===========================================================');

  try {
    const metrics = await runPilotSimulation({
      totalTargetAnswers: 20000,
    });

    console.log('\n--- PILOT EXECUTION SUMMARY ---');
    console.log(`Total Answers Processed: ${metrics.totalAnswers.toLocaleString()}`);
    console.log(`Duration: ${(metrics.durationMs / 1000).toFixed(2)} seconds`);
    console.log(`Throughput: ${metrics.answersPerSecond} answers/sec`);
    console.log(`Heap Memory: ${metrics.memoryUsageMb.heapUsed} MB / ${metrics.memoryUsageMb.heapTotal} MB (RSS: ${metrics.memoryUsageMb.rss} MB)`);
    console.log(`Random Arm Mastery Fraction: ${(metrics.randomArmMasteryFraction * 100).toFixed(1)}%`);

    console.log('\n--- PER-ARM BREAKDOWN ---');
    console.table(metrics.perArmSummary);

    console.log('\nSimulation completed successfully. Provenance saved to reports/simulation/provenance.json.');
    process.exit(0);
  } catch (err) {
    console.error('[PilotRunError]:', err);
    process.exit(1);
  }
}

main();

