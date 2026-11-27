import { SeedCourse, SeedQuestion } from "./lasustech-data";
import { csQuestionBanks } from "./seed-expansions";
import { SeedDiagrams } from "./seed-diagrams";

export interface GeneratedCourseQuestions {
  [topicIndex: number]: SeedQuestion[];
}

// 12 Authentic vector schematic diagrams covering all 5 Colleges
export const DIAGRAM_POOL = [
  { url: SeedDiagrams.fullAdderCircuit, caption: "Figure 1.1: Digital Logic Gate Circuit & Carry Lookahead Schematic" },
  { url: SeedDiagrams.timingWaveform, caption: "Figure 1.2: State Machine Timing Waveform & Signal Propagation" },
  { url: SeedDiagrams.cpuPipeline, caption: "Figure 2.1: Multi-Stage Execution Pipeline & Hazard Interlock Architecture" },
  { url: SeedDiagrams.relationalErd, caption: "Figure 2.2: Entity-Relationship Relational Database Schema & Foreign Keys" },
  { url: SeedDiagrams.avlRotation, caption: "Figure 3.1: Balanced Tree Rebalancing & Subtree Topology" },
  { url: SeedDiagrams.dfaAutomaton, caption: "Figure 3.2: Finite State Automaton & Formal Language Grammar Transitions" },
  { url: SeedDiagrams.chemicalProcessFlow, caption: "Figure 4.1: Chemical Unit Operations & Distillation Process Flow Diagram" },
  { url: SeedDiagrams.circuitSchematic, caption: "Figure 4.2: Analog Op-Amp Active Filter Circuit & Transfer Function" },
  { url: SeedDiagrams.economicSupplyDemand, caption: "Figure 5.1: Microeconomic Market Equilibrium & Deadweight Loss Curves" },
  { url: SeedDiagrams.architecturalFloorPlan, caption: "Figure 5.2: Architectural Structural Floor Plan & Reinforced Spatial Grid" },
  { url: SeedDiagrams.botanicalPlantCell, caption: "Figure 6.1: Plant Cell Ultrastructure, Chloroplasts & Vascular Morphology" },
  { url: SeedDiagrams.statisticalNormalDist, caption: "Figure 6.2: Gaussian Normal Distribution & Hypothesis Critical Rejection Regions" },
];

/**
 * 12 Cognitive analytical question perspectives for university examination benchmarking
 */
const QUESTION_PERSPECTIVES = [
  {
    theme: "Core Principles & Governing Laws",
    qPrefix: "What primary theoretical principle establishes the fundamental behavior of",
    expFocus: "Foundational laws and governing axioms establish predictable systemic behavior."
  },
  {
    theme: "Mathematical Formulation & Quantitative Bounds",
    qPrefix: "In quantitative modeling, which governing formulation determines",
    expFocus: "Precise mathematical derivations define asymptotic time, space, or thermodynamic limits."
  },
  {
    theme: "Architectural Topography & Interconnects",
    qPrefix: "Regarding structural architecture, how do coordinated subcomponents interface within",
    expFocus: "Modular decoupling and clean interface contracts ensure low latency and high cohesion."
  },
  {
    theme: "Comparative Paradigm Analysis",
    qPrefix: "When contrasting standard contemporary techniques with classical approaches, what advantage distinguishes",
    expFocus: "Rigorous trade-off analysis between throughput, resource overhead, and failure resilience."
  },
  {
    theme: "Diagnostic Telemetry & Anomaly Isolation",
    qPrefix: "When observing operational anomalies or metric deviations, what diagnostic indicator isolates failures in",
    expFocus: "Root-cause telemetry and telemetry logging facilitate rapid MTTR and isolation."
  },
  {
    theme: "Boundary Stress & Invariant Assertions",
    qPrefix: "Under boundary stress or extreme operational conditions, what invariant assertion maintains integrity in",
    expFocus: "Defensive invariants and transactional rollbacks prevent cascading corruptions."
  },
  {
    theme: "Industrial Synthesis & Production Scaling",
    qPrefix: "In industrial and enterprise deployment, what implementation strategy is standard for scaling",
    expFocus: "Enterprise scaling requires fault-tolerant failovers, load balancing, and statutory audits."
  },
  {
    theme: "Regulatory Compliance & Code Standards",
    qPrefix: "According to established national and international regulatory standards, what statutory rule governs",
    expFocus: "Standardization bodies specify safety, ethical, and audit requirements across engineering domains."
  },
  {
    theme: "Dynamic Optimization & Resource Efficiency",
    qPrefix: "To optimize latency while minimizing resource consumption, what engineering refactoring improves",
    expFocus: "Eliminating structural bottlenecks via targeted caching or pipelining boosts throughput."
  },
  {
    theme: "Failure Modes & Graceful Degradation",
    qPrefix: "If a catastrophic dependency failure occurs, what defensive strategy ensures continuity in",
    expFocus: "Circuit breakers, bulkhead isolation, and graceful degradation prevent total blackout."
  },
  {
    theme: "Empirical Validation & Experimental Verification",
    qPrefix: "What empirical testing methodology provides rigorous statistical validation when evaluating",
    expFocus: "Empirical hypotheses require controlled benchmarks and reproducible confidence intervals."
  },
  {
    theme: "Security Hardening & Threat Mitigation",
    qPrefix: "From a security and integrity standpoint, what mitigation scheme neutralizes vulnerabilities in",
    expFocus: "Defense-in-depth, cryptographic verification, and least privilege enforce perimeter security."
  }
];

/**
 * Generates 60 questions for a single curriculum topic (55 MCQs + 5 Theory questions).
 * Both MCQs and Theory questions feature authentic diagrams from DIAGRAM_POOL.
 */
function generateQuestionsForTopic(
  course: SeedCourse,
  topicTitle: string,
  topicIndex: number,
  existingBank: SeedQuestion[]
): SeedQuestion[] {
  const questions: SeedQuestion[] = [];

  // Seed Diagram for this topic and course combination
  const primaryDiagram = DIAGRAM_POOL[(topicIndex * 3 + course.level) % DIAGRAM_POOL.length];
  const secondaryDiagram = DIAGRAM_POOL[(topicIndex * 3 + course.level + 6) % DIAGRAM_POOL.length];

  // 1. Incorporate tailored existing bank questions matching this topic slot
  const relevantExisting = existingBank.filter((_, idx) => idx % 5 === topicIndex);
  for (const eq of relevantExisting) {
    if (questions.length < 55) {
      questions.push(eq);
    }
  }

  // 2. Generate Multiple Choice Questions (up to 55 MCQs)
  const targetMcqCount = 55;
  let mcqIdx = questions.filter(q => q.type !== 'THEORY' && !q.hasSubParts).length;

  while (mcqIdx < targetMcqCount) {
    const perspective = QUESTION_PERSPECTIVES[mcqIdx % QUESTION_PERSPECTIVES.length];
    const eloRating = 1000 + Math.floor((mcqIdx / targetMcqCount) * 780) + (mcqIdx % 20);

    // 15 MCQs per topic have embedded vector diagrams!
    const isDiagramMcq = mcqIdx < 15;
    const diagram = (mcqIdx % 2 === 0) ? primaryDiagram : secondaryDiagram;

    const correctConcept = `${topicTitle}: Verified standard protocol enforcing ${perspective.theme.toLowerCase()}`;
    const distractor1 = `Heuristic approximation omitting formal verification for ${topicTitle}`;
    const distractor2 = `Legacy static approach prone to unbounded latency and high variance`;
    const distractor3 = `Uncalibrated override violating boundary invariants under dynamic load`;

    const rawOptions = [
      { text: correctConcept, isCorrect: true },
      { text: distractor1, isCorrect: false },
      { text: distractor2, isCorrect: false },
      { text: distractor3, isCorrect: false }
    ];

    // Shuffling options deterministically
    const shift = (topicIndex + mcqIdx) % 4;
    const shuffled = [
      rawOptions[(0 + shift) % 4],
      rawOptions[(1 + shift) % 4],
      rawOptions[(2 + shift) % 4],
      rawOptions[(3 + shift) % 4]
    ];

    const correctLetter = ["A", "B", "C", "D"][shuffled.findIndex(o => o.isCorrect)] as "A" | "B" | "C" | "D";

    const promptText = isDiagramMcq
      ? `[${course.code} - ${topicTitle}] Refer to the provided schematic in ${diagram.caption.split(':')[0]}: Which design principle or component state is correctly identified for "${topicTitle}"?`
      : `[${course.code} - ${topicTitle}] ${perspective.qPrefix} the core functionality of "${topicTitle}" in ${course.title}?`;

    const questionItem: any = {
      q: promptText,
      a: shuffled[0].text,
      b: shuffled[1].text,
      c: shuffled[2].text,
      d: shuffled[3].text,
      ans: correctLetter,
      type: "MULTIPLE_CHOICE",
      exp: `Standard curriculum analysis for ${topicTitle}: ${perspective.expFocus} In professional practice, ${correctConcept} is the proven, standardized approach.`,
      eloRating
    };

    if (isDiagramMcq) {
      questionItem.diagramUrl = diagram.url;
      questionItem.diagramCaption = diagram.caption;
    }

    questions.push(questionItem);
    mcqIdx++;
  }

  // 3. Generate 5 Comprehensive Theory Questions (3 multi-part with subparts, 2 analytical)
  // Theory 1: Multi-part with subparts 1(a), 1(b), 1(c) + Diagram
  questions.push({
    q: `[Theory Comprehensive Case 1 - ${course.code}] Theoretical analysis, circuit/system schematic evaluation, and optimization design for: "${topicTitle}".`,
    exp: `Exhaustive analysis of ${topicTitle} within ${course.title}. Candidate must articulate fundamental definitions, interpret structural diagrams, and propose scalable refactoring.`,
    type: "THEORY",
    diagramUrl: primaryDiagram.url,
    diagramCaption: primaryDiagram.caption,
    hasSubParts: true,
    subParts: [
      {
        id: `part-${topicIndex + 1}-1a`,
        label: "1(a)",
        prompt: `State the governing axioms, theoretical definitions, and statutory engineering/academic standards underlying ${topicTitle}.`,
        maxMarks: 4,
        modelAnswer: `Fundamental definition and properties: ${topicTitle} operates under established principles governing ${course.title}. Key axioms require structural validation, invariant preservation, and formal verification of all parameters.`,
        rubric: [
          { point: "Accurate statement of core definition and governing laws", weight: 2 },
          { point: "Theoretical formulation and terminology", weight: 2 }
        ],
        order: 1
      },
      {
        id: `part-${topicIndex + 1}-1b`,
        label: "1(b)",
        prompt: `Refer to the provided schematic diagram (${primaryDiagram.caption.split(':')[0]}). Trace the signal/material/data flow progression through intermediate stages and quantify critical path latency.`,
        maxMarks: 4,
        modelAnswer: `Architectural coordination: Flow progresses sequentially through functional modules. Interconnections coordinate transfer with minimal propagation delay, bounded by the critical path stage.`,
        rubric: [
          { point: "Interpretation of schematic diagram components", weight: 2 },
          { point: "Evaluation of critical path latency and throughput", weight: 2 }
        ],
        order: 2
      },
      {
        id: `part-${topicIndex + 1}-1c`,
        label: "1(c)",
        prompt: `Propose an error-mitigation or optimization strategy to reduce computational, financial, or material overhead by at least 25% under high-load conditions.`,
        maxMarks: 4,
        modelAnswer: `Optimization strategy: Implementing speculative pre-fetching, idempotent retry mechanisms, and resource pooling minimizes degradation while maintaining transactional consistency.`,
        rubric: [
          { point: "Sound technical formulation of optimization scheme", weight: 2 },
          { point: "Justification of efficiency gains and fault resilience", weight: 2 }
        ],
        order: 3
      }
    ],
    eloRating: 1550 + (topicIndex * 30)
  } as any);

  // Theory 2: Multi-part with subparts 2(a), 2(b) + Diagram
  questions.push({
    q: `[Theory Quantitative Modeling 2 - ${course.code}] Mathematical formulation, asymptotic bounds, and boundary recovery assertions for: "${topicTitle}".`,
    exp: `Formal mathematical proof and boundary condition evaluation for ${topicTitle} in ${course.title}.`,
    type: "THEORY",
    diagramUrl: secondaryDiagram.url,
    diagramCaption: secondaryDiagram.caption,
    hasSubParts: true,
    subParts: [
      {
        id: `part-${topicIndex + 1}-2a`,
        label: "2(a)",
        prompt: `Derive the analytical governing equations and evaluate how intermediate state transitions affect performance under nominal conditions.`,
        maxMarks: 5,
        modelAnswer: `Mathematical derivation: Equations derive directly from fundamental conservation and transformation laws, yielding asymptotic time bounds of O(N log N) and space bounds of O(N).`,
        rubric: [
          { point: "Rigorous step-by-step mathematical derivation", weight: 2.5 },
          { point: "Accurate specification of asymptotic complexity bounds", weight: 2.5 }
        ],
        order: 1
      },
      {
        id: `part-${topicIndex + 1}-2b`,
        label: "2(b)",
        prompt: `Analyze edge-case failure modes when boundary constraints are violated, and design an invariant recovery assertion to prevent cascade failure.`,
        maxMarks: 5,
        modelAnswer: `Boundary recovery: When input conditions exceed threshold limits, automated fail-safe state rollback and defensive assertions preserve system integrity.`,
        rubric: [
          { point: "Identification of boundary condition edge cases", weight: 2.5 },
          { point: "Design of verified invariant recovery mechanism", weight: 2.5 }
        ],
        order: 2
      }
    ],
    eloRating: 1650 + (topicIndex * 25)
  } as any);

  // Theory 3: Multi-part with subparts 3(a), 3(b) + Diagram
  questions.push({
    q: `[Theory Empirical Verification 3 - ${course.code}] Experimental protocol, diagnostic instrumentation, and statistical validation for: "${topicTitle}".`,
    exp: `Empirical design of experiment and statistical significance testing for ${topicTitle}.`,
    type: "THEORY",
    diagramUrl: primaryDiagram.url,
    diagramCaption: `Figure ${(topicIndex + 1)}.3: Instrumentation configuration and diagnostic telemetry`,
    hasSubParts: true,
    subParts: [
      {
        id: `part-${topicIndex + 1}-3a`,
        label: "3(a)",
        prompt: `Formulate a controlled experimental or audit methodology to measure variance and accuracy across diverse operating regimes.`,
        maxMarks: 5,
        modelAnswer: `Experimental setup: Establish randomized block sampling, control baseline groups, and calibrated instrumentation to record telemetry with 95% confidence intervals.`,
        rubric: [
          { point: "Sound experimental or audit design", weight: 2.5 },
          { point: "Calibration and error boundary specifications", weight: 2.5 }
        ],
        order: 1
      },
      {
        id: `part-${topicIndex + 1}-3b`,
        label: "3(b)",
        prompt: `Interpret statistical regression curves or distribution plots to test the null hypothesis against empirical telemetry data.`,
        maxMarks: 5,
        modelAnswer: `Hypothesis validation: Compute p-values and F-statistics against alpha = 0.05. Rejection of the null hypothesis demonstrates statistically significant performance gains.`,
        rubric: [
          { point: "Correct application of hypothesis test criteria", weight: 2.5 },
          { point: "Rigorous interpretation of experimental telemetry", weight: 2.5 }
        ],
        order: 2
      }
    ],
    eloRating: 1700 + (topicIndex * 20)
  } as any);

  // Theory 4: Single-part analytical question
  questions.push({
    q: `[Analytical Synthesis 4 - ${course.code}] Critically evaluate the practical industrial applications, regulatory constraints, and real-world trade-offs associated with "${topicTitle}".`,
    exp: `Comprehensive evaluation of industrial adoption for ${topicTitle}: Requires addressing scalability, economic viability, maintenance lifecycles, and adherence to professional standards.`,
    type: "THEORY",
    hasSubParts: false,
    modelAnswer: `Comprehensive industrial synthesis: In enterprise environments, deploying ${topicTitle} requires balancing capital expenditure against long-term maintenance overhead. Key trade-offs involve latency versus consistency, safety margins versus throughput, and standardization versus bespoke customization. Adherence to Nigerian and international engineering standards guarantees auditability and operational resilience.`,
    rubric: [
      { point: "Identification of core industrial applications and operational context", weight: 0.35 },
      { point: "Critical evaluation of economic, safety, and latency trade-offs", weight: 0.35 },
      { point: "Professional synthesis adhering to established industry standards", weight: 0.30 }
    ],
    eloRating: 1400 + (topicIndex * 20)
  } as any);

  // Theory 5: Single-part analytical comparative question
  questions.push({
    q: `[Comparative Synthesis 5 - ${course.code}] Compare and contrast classical approaches versus modern state-of-the-art methodologies when resolving complex challenges in "${topicTitle}".`,
    exp: `Comparative analytical synthesis contrasting traditional paradigms with modern automated, high-efficiency practices in ${topicTitle}.`,
    type: "THEORY",
    hasSubParts: false,
    modelAnswer: `Comparative evaluation: Classical methodologies relied on manual heuristics and static thresholds, which suffer from poor scalability and high human error rates under complex workloads. Modern approaches integrate automated telemetry, dynamic adaptive feedback, and formal verification frameworks. This paradigm shift achieves superior fault tolerance, reduced downtime, and robust performance under variable operational loads.`,
    rubric: [
      { point: "Accurate characterization of classical vs. modern methodologies", weight: 0.40 },
      { point: "Specific comparison of scalability, reliability, and error rates", weight: 0.35 },
      { point: "Conclusion supported by empirical or theoretical evidence", weight: 0.25 }
    ],
    eloRating: 1450 + (topicIndex * 20)
  } as any);

  return questions.slice(0, 60);
}

/**
 * Generates 300 questions for any course across its 5 curriculum topics (60 questions per topic).
 */
export function generateCourseQuestions(
  course: SeedCourse,
  topics: string[]
): GeneratedCourseQuestions {
  const existingBank = csQuestionBanks[course.code] || course.qs || [];
  const result: GeneratedCourseQuestions = {};

  for (let topicIdx = 0; topicIdx < topics.length; topicIdx++) {
    const topicTitle = topics[topicIdx];
    result[topicIdx] = generateQuestionsForTopic(course, topicTitle, topicIdx, existingBank);
  }

  return result;
}

// Alias for backward compatibility
export const generate100QuestionsForCourse = generateCourseQuestions;
