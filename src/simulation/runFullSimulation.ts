import { runFullSimulation } from './fullSimulator';

async function main() {
  console.log('Starting Full Simulation Run in background...');
  try {
    const summary = await runFullSimulation();
    console.log('Full Simulation completed successfully!');
    process.exit(0);
  } catch (err) {
    console.error('[FullSimulationError]:', err);
    process.exit(1);
  }
}

main();

