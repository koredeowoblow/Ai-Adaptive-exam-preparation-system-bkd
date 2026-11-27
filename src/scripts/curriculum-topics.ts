/**
 * Curriculum topics mapping for LASUSTECH university courses.
 * Provides 5 distinct, syllabus-aligned curriculum modules for each course.
 */

export interface CourseTopicsMap {
  [courseCode: string]: string[];
}

export const specificCourseTopics: CourseTopicsMap = {
  // Computer Science
  CSC101: [
    "Computer Hardware & Von Neumann Architecture",
    "Number Systems, Boolean Algebra & Digital Logic",
    "Operating Systems, Memory & Process Hierarchy",
    "Algorithms, Flowcharts & Computational Logic",
    "Networking Fundamentals, Internet Protocols & Security"
  ],
  CSC102: [
    "C Programming Syntax, Data Types & Control Structures",
    "Functions, Parameter Passing & Scope Rules",
    "Arrays, Strings & Character Manipulation",
    "Pointers, Pointer Arithmetic & Dynamic Memory",
    "Structures, Unions & File Input/Output Streams"
  ],
  CSC201: [
    "Abstract Data Types & Linear Lists (Stacks & Queues)",
    "Non-Linear Structures: Binary Trees & Heaps",
    "Graph Algorithms: Traversal, Shortest Path & MST",
    "Asymptotic Complexity & Sorting Algorithms",
    "Hash Tables, Collision Resolution & Search Trees"
  ],
  CSC202: [
    "OOP Paradigms: Encapsulation & Data Hiding",
    "Inheritance Hierarchies & Method Overriding",
    "Polymorphism, Abstract Classes & Interfaces",
    "Exception Handling & Robust Software Design",
    "Design Patterns & SOLID Engineering Principles"
  ],
  CSC301: [
    "OS Kernel Architecture & Dual-Mode Execution",
    "Process Scheduling & CPU Allocation Algorithms",
    "Inter-Process Communication & Synchronization Locks",
    "Virtual Memory, Paging & Page Replacement",
    "File System Structure, I/O Subsystems & Disk Scheduling"
  ],
  CSC303: [
    "Relational Data Model & E-R Diagram Modeling",
    "Relational Algebra & Advanced SQL Query Optimization",
    "Database Normalization (1NF, 2NF, 3NF, BCNF)",
    "ACID Transactions, Concurrency Control & Deadlocks",
    "Indexing Strategies (B+ Trees) & Database Recovery"
  ],
  CSC401: [
    "Supervised Learning: Regression & Classification",
    "Unsupervised Learning: Clustering & Dimensionality Reduction",
    "Deep Learning & Artificial Neural Networks (Backpropagation)",
    "Model Evaluation, Bias-Variance Tradeoff & Overfitting",
    "Heuristic Search, Alpha-Beta Pruning & Reinforcement Learning"
  ],
  CSC403: [
    "Chomsky Grammar Hierarchy & Regular Languages",
    "Deterministic & Non-Deterministic Finite Automata",
    "Context-Free Grammars & Pushdown Automata",
    "Turing Machines & Computability Theory",
    "Decidability, Halting Problem & P vs NP Complexity"
  ],

  // Computer Engineering
  CPE101: [
    "Electronic Components, Semiconductors & Diode Characteristics",
    "DC Circuit Laws (Ohm's, Kirchhoff's, Thevenin's Theorems)",
    "AC Circuit Principles, Phasors & Impedance",
    "Digital Logic Gates, Truth Tables & Simplification",
    "Embedded Systems Fundamentals & Microcontroller Basics"
  ],
  CPE201: [
    "Combinational Logic Synthesis & Minimization (K-Maps)",
    "Sequential Logic: Latches, Flip-Flops & State Machines",
    "Registers, Synchronous Counters & Timing Diagrams",
    "Arithmetic Circuits: Adders, Subtractors & Multipliers",
    "Programmable Logic Devices (FPGAs, CPLDs) & Verilog"
  ],
  CPE301: [
    "Microprocessor Architecture, Instruction Sets & Registers",
    "Memory Interfacing, SRAM/DRAM Bus Timing & Decoding",
    "Interrupt Controllers, Vectored Handling & Polling",
    "Peripheral Interfacing (Timers, GPIO, ADC/DAC, Serial)",
    "Assembly Language Programming & Machine Code Translation"
  ],
  CPE401: [
    "Instruction Pipelining, Hazards & Branch Prediction",
    "Memory Hierarchy, Cache Coherence & Write Policies",
    "Superscalar Execution & Instruction-Level Parallelism",
    "Bus Topologies, Direct Memory Access (DMA) & PCI-e",
    "Multiprocessor Interconnects & Shared Memory Systems"
  ],
  CPE501: [
    "Real-Time Operating Systems (RTOS) Scheduling & Jitter",
    "Hardware-Software Co-Design & System-on-Chip (SoC)",
    "Low-Power Embedded Design & Energy Harvesting",
    "Fault-Tolerant Architectures & Reliability Modeling",
    "Industrial IoT Edge Computing & Embedded Security"
  ],

  // Cybersecurity
  CYB101: [
    "CIA Triad, Security Governance & Threat Modeling",
    "Authentication, MFA & Role-Based Access Control",
    "Network Vulnerabilities & Defensive Perimeter Tools",
    "Social Engineering, Phishing & Malware Taxonomy",
    "Incident Handling, Security Ethics & Cyber Legislation"
  ],
  CYB201: [
    "Symmetric Cryptography (DES, AES, Block Cipher Modes)",
    "Asymmetric Cryptography (RSA, ECC, Diffie-Hellman)",
    "Cryptographic Hash Functions, MACs & Digital Signatures",
    "Transport Layer Security (TLS/SSL) & Public Key Infrastructure",
    "Firewalls, Intrusion Detection Systems (IDS/IPS) & VPNs"
  ],
  CYB301: [
    "Passive & Active Reconnaissance (OSINT, Nmap)",
    "Web Application Vulnerabilities (SQLi, XSS, CSRF, SSRF)",
    "Network Exploitation, Metasploit & Privilege Escalation",
    "Wireless Security Cracking & Man-in-the-Middle Attacks",
    "Penetration Testing Reporting & Remediation Roadmaps"
  ],
  CYB401: [
    "Digital Evidence Acquisition & Chain of Custody",
    "Volatile Memory Forensics & RAM Dump Analysis",
    "File System Forensics (NTFS/FAT/Ext4 Metadata & Artifacts)",
    "Static & Dynamic Reverse Engineering of Malware",
    "SIEM Telemetry, Threat Hunting & Incident Post-Mortems"
  ],

  // Chemical Engineering
  CHE101: [
    "Dimensions, Units & Process Variable Conventions",
    "Conservation Principles & Universal Material Balances",
    "Gas Laws, Ideal Gas Mixtures & Equations of State",
    "Phase Equilibria, Vapor Pressure & Psychrometric Charts",
    "Industrial Chemical Process Flowsheets & Unit Operations"
  ],
  CHE201: [
    "Steady-State Material Balances Without Chemical Reaction",
    "Material Balances with Reaction, Yield & Selectivity",
    "Recycle, Bypass & Purge Stream Material Balances",
    "Energy Balances on Non-Reactive Chemical Processes",
    "Heats of Reaction, Formation, Combustion & Flame Temp"
  ],
  CHE301: [
    "First & Second Laws of Thermodynamics for Flow Systems",
    "Volumetric Properties of Pure Fluids & Virial Equations",
    "Residual Properties, Fugacity & Chemical Potentials",
    "Vapor-Liquid Equilibrium (VLE) & Modified Raoult's Law",
    "Chemical Reaction Equilibria & Equilibrium Constant (Ka)"
  ],
  CHE401: [
    "Momentum Transport & Boundary Layer Fluid Dynamics",
    "Conductive & Convective Heat Transfer in Exchangers",
    "Molecular Diffusion & Mass Transfer Coefficients",
    "Binary Distillation Column Design (McCabe-Thiele Method)",
    "Gas Absorption, Stripping & Packed Column Hydraulics"
  ],
  CHE501: [
    "Chemical Kinetics & Reaction Rate Formulations",
    "Ideal Reactor Design: Batch, CSTR & Plug Flow Reactors",
    "Non-Isothermal Reactor Design & Thermal Runaway",
    "Heterogeneous Catalysis, Thiele Modulus & Mass Transfer",
    "Process Safety, HAZOP Analysis & Plant Economics"
  ],

  // Economics
  ECO101: [
    "Scarcity, Choice & Opportunity Cost Principles",
    "Demand, Supply & Market Equilibrium Price Dynamics",
    "Elasticities of Demand and Supply (Price, Income, Cross)",
    "Consumer Theory: Utility, Indifference Curves & Budgets",
    "Production Functions, Cost Curves & Perfect Competition"
  ],
  ECO102: [
    "National Income Accounting & GDP Measurement Methods",
    "Aggregate Expenditure Model & Keynesian Multiplier",
    "Inflation, Unemployment & the Phillips Curve Tradeoff",
    "Fiscal Policy, Government Deficits & Public Debt",
    "Monetary Policy, Central Banking & Money Supply"
  ],
  ECO201: [
    "Advanced Theory of Consumer Choice & Slutsky Decomposition",
    "Theory of the Firm, Profit Maximization & Cost Duality",
    "Monopoly, Price Discrimination & Deadweight Loss",
    "Oligopoly Models: Cournot, Bertrand & Stackelberg",
    "General Equilibrium, Pareto Optimality & Welfare Theorems"
  ],
  ECO301: [
    "Simple & Multiple Linear Regression Modeling (OLS)",
    "Gauss-Markov Assumptions & Hypothesis Testing (t and F)",
    "Violations: Heteroskedasticity & White Robust Errors",
    "Violations: Autocorrelation, Multicollinearity & Endogeneity",
    "Time Series Econometrics: Stationarity, Unit Roots & Cointegration"
  ],
  ECO401: [
    "Classical & Neoclassical Theories of International Trade",
    "Trade Policy: Tariffs, Quotas & Non-Tariff Barriers",
    "Balance of Payments & Foreign Exchange Rate Determination",
    "Mundell-Fleming Model & Macroeconomic Policy Openness",
    "Public Finance, Taxation Systems & Sovereign Debt Sustainability"
  ],

  // Banking & Finance
  BFN101: [
    "Nigerian Financial Architecture & Regulatory Bodies",
    "Financial Intermediation, Money Markets & Instruments",
    "Capital Markets, Nigerian Stock Exchange & Security Issuance",
    "Time Value of Money (Compounding, Annuities & Discounting)",
    "Interest Rate Determination, Yield Curves & Inflation"
  ],
  BFN201: [
    "Commercial Bank Balance Sheet Structure & Liquidity",
    "Credit Risk Assessment & the 5 Cs Evaluation Framework",
    "Loan Syndication, Collateral Perfection & Documentation",
    "Bank Capital Adequacy (Basel Accords) & Prudential Guidelines",
    "Electronic Banking, Payment Clearing Systems & Fintech"
  ],
  BFN301: [
    "Working Capital Management (Cash, Receivables, Inventory)",
    "Capital Budgeting Appraisal (NPV, IRR, Profitability Index)",
    "Cost of Capital (WACC) & Component Costs of Debt/Equity",
    "Capital Structure Theories (Modigliani-Miller, Trade-off)",
    "Corporate Dividend Policy, Share Buybacks & Payout Decisions"
  ],
  BFN401: [
    "Risk and Return: Portfolio Diversification & Markowitz Frontier",
    "Capital Asset Pricing Model (CAPM) & Beta Estimation",
    "Bond Valuation, Duration, Convexity & Yield Measures",
    "Equity Fundamental Valuation (DCF, DDM & Multiples)",
    "Derivative Instruments: Options, Forwards, Futures & Hedging"
  ],

  // Urban & Regional Planning
  URP101: [
    "Evolution of Human Settlements & Spatial Planning History",
    "Urban Growth Models (Burgess, Hoyt, Harris-Ullman)",
    "Statutory Planning Frameworks, Master Plans & Zoning",
    "Urban Land Economics & Rent Gradient Theories",
    "Socio-Economic Dynamics & Slum Upgrading Strategies"
  ],
  URP201: [
    "Urban Design Principles, Aesthetics & Public Realms",
    "Spatial Data Capture, Cartography & Coordinate Systems",
    "Geographic Information Systems (GIS) Spatial Querying",
    "Vector & Raster Land Use Suitability Modeling",
    "Site Planning, Building Heights & Density Regulations (FAR)"
  ],
  URP301: [
    "Environmental Impact Assessment (EIA) Methodologies",
    "Municipal Solid Waste & Stormwater Drainage Infrastructure",
    "Urban Water Supply & Wastewater Sanitation Networks",
    "Climate Change Adaptation & Flood Mitigation Planning",
    "Community Participation & Environmental Governance"
  ],
  URP401: [
    "Regional Growth Theories (Growth Poles, Core-Periphery)",
    "Transportation Planning: 4-Step Travel Demand Modeling",
    "Transit-Oriented Development (TOD) & Mass Transit Systems",
    "Rural-Urban Linkages & Regional Infrastructure Corridor Design",
    "Sustainable Urbanism, Smart Cities & Strategic Policy"
  ],

  // Estate Management & Valuation
  ESM101: [
    "Land Law Foundations, Freehold, Leasehold & Tenancy",
    "Nigerian Land Use Act of 1978 & Certificate of Occupancy",
    "Real Estate Market Structure & Urban Land Economics",
    "Property Rights, Easements, Liens & Covenants",
    "Professional Ethics in Estate Surveying & Valuation"
  ],
  ESM201: [
    "Direct Sales Comparison (Market Data) Valuation Method",
    "Investment / Income Capitalization Method (Years' Purchase)",
    "Depreciated Replacement Cost (Contractor's) Method",
    "Residual Method for Development Land Valuation",
    "Property Rating, Tenement Assessments & Statutory Valuation"
  ],
  ESM301: [
    "Commercial Lease Administration & Rent Collection Strategies",
    "Repairing Covenants, Dilapidations & Service Charges",
    "Facilities Management: Building Services, HVAC & Lifts",
    "Preventative & Corrective Maintenance Scheduling",
    "Property Marketing, Tenant Screening & Asset Preservation"
  ],
  ESM401: [
    "Development Feasibility Studies & Highest and Best Use",
    "Discounted Cash Flow (DCF) Appraisal for Real Estate",
    "Real Estate Investment Trusts (REITs) & Securitization",
    "Risk Analysis, Sensitivity Modeling & Scenario Testing",
    "National Housing Policy, Mortgages & Urban Regeneration"
  ],

  // Crop Production & Horticulture
  CPH101: [
    "Crop Botany, Anatomy & Morphological Structures",
    "Photosynthesis, Light Interception & Crop Growth Rates",
    "Soil Chemistry, Nutrient Uptake & Mineral Fertilization",
    "Water Relations, Transpiration & Irrigation Scheduling",
    "Agro-Climatic Zones & Cropping Systems in Nigeria"
  ],
  CPH201: [
    "Plant Propagation: Sexual Seed Germination & Dormancy",
    "Asexual Propagation: Cuttings, Layering & Budding/Grafting",
    "Commercial Vegetable & Fruit Orchard Establishment",
    "Protected Cultivation: Greenhouses & Hydroponics",
    "Landscape Horticulture, Floriculture & Turfgrass Design"
  ],
  CPH301: [
    "Insect Entomology: Major Agricultural Pests & Damage",
    "Plant Pathology: Fungal, Bacterial & Viral Crop Diseases",
    "Weed Science: Biology, Interference & Herbicide Modes",
    "Integrated Pest Management (IPM) & Biological Controls",
    "Pesticide Safety, Calibration & Environmental Stewardship"
  ],
  CPH401: [
    "Post-Harvest Physiology: Respiration & Ethylene Management",
    "Harvesting Techniques, Sorting, Grading & Cold Chain Storage",
    "Processing, Packaging & Preservation of Tropical Crops",
    "Seed Technology, Certification & Plant Breeding Foundations",
    "Sustainable Agronomy, Agroforestry & Soil Conservation"
  ]
};

/**
 * Returns 5 distinct curriculum topics for any course code.
 * Falls back to structured, authentic academic topic titles based on the course title.
 */
export function getCourseTopics(code: string, title: string): string[] {
  if (specificCourseTopics[code]) {
    return specificCourseTopics[code];
  }

  // Generate 5 authentic academic curriculum modules matching Nigerian university benchmarks
  return [
    `Foundational Principles & Theoretical Frameworks in ${title}`,
    `Analytical Formulations, Modeling & Quantitative Methods in ${title}`,
    `System Design, Architecture & Operational Protocols in ${title}`,
    `Diagnostics, Quality Assurance & Edge-Case Optimization in ${title}`,
    `Advanced Applications, Industrial Synthesis & Case Studies in ${title}`
  ];
}
