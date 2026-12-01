import { SeedDepartment } from "./lasustech-data";
import { lasustechSeedData as baseDepartments } from "./lasustech-data";
import { applyStandardCatalogExpansion } from "./standard-catalog-expansion";

/**
 * Complete Academic Collegiate Structure for Lagos State University of Science and Technology (LASUSTECH)
 * Formally converted from Lagos State Polytechnic (LASPOTECH), Ikorodu.
 * 
 * 5 COLLEGES | 42 DEPARTMENTS | ~1,092 UNDERGRADUATE COURSES (6 COURSES PER ACTIVE LEVEL)
 */

export const additionalLasustechDepartments: SeedDepartment[] = [
  // ==========================================
  // COLLEGE OF ENGINEERING & TECHNOLOGY (Expanded)
  // ==========================================
  {
    dept: "Mechatronics Engineering",
    desc: "Synergistic integration of mechanical engineering, electronics, computer control, and artificial intelligence in advanced robotics at LASUSTECH.",
    faculty: "College of Engineering & Technology",
    courses: [
      { title: "Introduction to Mechatronics & Sensor Transducers", code: "MCE101", level: 100, qs: [] },
      { title: "Actuators, Drives & Electro-Pneumatics", code: "MCE201", level: 200, qs: [] },
      { title: "Robotics Kinematics, Dynamics & Machine Vision", code: "MCE301", level: 300, qs: [] },
      { title: "Programmable Logic Controllers (PLC) & SCADA", code: "MCE401", level: 400, qs: [] },
      { title: "Autonomous Systems, Digital Twins & Cyber-Physical Systems", code: "MCE501", level: 500, qs: [] },
    ]
  },
  {
    dept: "Agricultural Engineering",
    desc: "Application of engineering principles to agricultural mechanization, soil and water conservation, crop processing, and post-harvest technology at LASUSTECH.",
    faculty: "College of Engineering & Technology",
    courses: [
      { title: "Introduction to Agricultural & Biosystems Engineering", code: "AGR101", level: 100, qs: [] },
      { title: "Farm Power, Tractors & Machinery Systems", code: "AGR201", level: 200, qs: [] },
      { title: "Soil & Water Conservation Engineering and Irrigation", code: "AGR301", level: 300, qs: [] },
      { title: "Farm Structures & Environmental Control Systems", code: "AGR401", level: 400, qs: [] },
      { title: "Agricultural Waste Management & Renewable Bioenergy", code: "AGR501", level: 500, qs: [] },
    ]
  },

  // ==========================================
  // COLLEGE OF ENVIRONMENTAL DESIGN & TECHNOLOGY (Expanded)
  // ==========================================
  {
    dept: "Building Technology",
    desc: "Scientific study of building construction processes, construction economics, structural maintenance, and sustainable construction at LASUSTECH.",
    faculty: "College of Environmental Design & Technology",
    courses: [
      { title: "Introduction to Building Materials & Construction Methods", code: "BLD101", level: 100, qs: [] },
      { title: "Building Measurement, Specifications & Tendering", code: "BLD201", level: 200, qs: [] },
      { title: "Structural Analysis & Construction Site Operations", code: "BLD301", level: 300, qs: [] },
      { title: "Building Services, Fire Safety & HVAC Infrastructure", code: "BLD401", level: 400, qs: [] },
    ]
  },
  {
    dept: "Quantity Surveying",
    desc: "Cost management, project procurement, contractual administration, financial auditing, and value engineering in the built environment at LASUSTECH.",
    faculty: "College of Environmental Design & Technology",
    courses: [
      { title: "Principles of Measurement & Description of Simple Buildings", code: "QTS101", level: 100, qs: [] },
      { title: "Civil Engineering & Heavy Infrastructure Measurement", code: "QTS201", level: 200, qs: [] },
      { title: "Cost Modeling, Estimating & Value Engineering", code: "QTS301", level: 300, qs: [] },
      { title: "Construction Contracts, Arbitration & Dispute Resolution", code: "QTS401", level: 400, qs: [] },
    ]
  },
  {
    dept: "Arts & Industrial Design",
    desc: "Visual communication, graphic design, textile technology, industrial ceramics, product prototyping, and cultural arts synthesis at LASUSTECH.",
    faculty: "College of Environmental Design & Technology",
    courses: [
      { title: "Fundamentals of 2D & 3D Visual Form and Design", code: "AID101", level: 100, qs: [] },
      { title: "Digital Prototyping, Typography & Brand Identity", code: "AID201", level: 200, qs: [] },
      { title: "Industrial Materials, Product Styling & Ergonomics", code: "AID301", level: 300, qs: [] },
      { title: "Applied Ceramics, Textile Science & Creative Design Studio", code: "AID401", level: 400, qs: [] },
    ]
  },

  // ==========================================
  // COLLEGE OF BASIC SCIENCES (Expanded)
  // ==========================================
  {
    dept: "Mathematics",
    desc: "Pure and applied mathematical analysis, abstract algebra, differential equations, numerical analysis, and complex variables at LASUSTECH.",
    faculty: "College of Basic Sciences",
    courses: [
      { title: "Elementary Differential & Integral Calculus", code: "MTH101", level: 100, qs: [] },
      { title: "Linear Algebra, Matrices & Vector Spaces", code: "MTH201", level: 200, qs: [] },
      { title: "Real & Complex Analysis with Metric Spaces", code: "MTH301", level: 300, qs: [] },
      { title: "Partial Differential Equations & Numerical Methods", code: "MTH401", level: 400, qs: [] },
    ]
  },
  {
    dept: "Industrial Mathematics",
    desc: "Mathematical optimization, financial mathematics, computational graph modeling, operations research, and dynamical simulations at LASUSTECH.",
    faculty: "College of Basic Sciences",
    courses: [
      { title: "Mathematical Modeling & Discrete Computational Structures", code: "IMT101", level: 100, qs: [] },
      { title: "Operations Research, Linear & Non-Linear Optimization", code: "IMT201", level: 200, qs: [] },
      { title: "Stochastic Processes, Queueing Theory & Dynamic Modeling", code: "IMT301", level: 300, qs: [] },
      { title: "Financial Derivatives Modeling & Algorithmic Trading Mathematics", code: "IMT401", level: 400, qs: [] },
    ]
  },
  {
    dept: "Statistics",
    desc: "Probability theory, inferential statistics, statistical experiment design, regression modeling, and demographic survey science at LASUSTECH.",
    faculty: "College of Basic Sciences",
    courses: [
      { title: "Descriptive Statistics & Fundamental Probability Theory", code: "STA101", level: 100, qs: [] },
      { title: "Statistical Inference, Hypothesis Testing & Estimators", code: "STA201", level: 200, qs: [] },
      { title: "Experimental Design, ANOVA & Sample Survey Methodologies", code: "STA301", level: 300, qs: [] },
      { title: "Multivariate Statistical Analysis & Time-Series Forecasting", code: "STA401", level: 400, qs: [] },
    ]
  },
  {
    dept: "Physics with Electronics",
    desc: "Classical mechanics, quantum physics, electromagnetism, semiconductor physics, instrumentation, and optoelectronics at LASUSTECH.",
    faculty: "College of Basic Sciences",
    courses: [
      { title: "General Mechanics, Thermal Physics & Waves", code: "PHE101", level: 100, qs: [] },
      { title: "Electromagnetism, Circuits & Semiconductor Devices", code: "PHE201", level: 200, qs: [] },
      { title: "Quantum Mechanics, Atomic Physics & Laser Optics", code: "PHE301", level: 300, qs: [] },
      { title: "Solid State Physics, Microelectronics & Digital Instrumentation", code: "PHE401", level: 400, qs: [] },
    ]
  },
  {
    dept: "Chemistry",
    desc: "Inorganic synthesis, organic reaction mechanisms, physical chemistry, analytical spectroscopy, and chemical bonding at LASUSTECH.",
    faculty: "College of Basic Sciences",
    courses: [
      { title: "General Principles of Physical & Inorganic Chemistry", code: "CHM101", level: 100, qs: [] },
      { title: "Organic Chemistry: Functional Groups & Reaction Kinetics", code: "CHM201", level: 200, qs: [] },
      { title: "Analytical Spectrometry, Chromatography & Coordination Chemistry", code: "CHM301", level: 300, qs: [] },
      { title: "Quantum Chemistry, Chemical Kinetics & Catalysis Mechanisms", code: "CHM401", level: 400, qs: [] },
    ]
  },
  {
    dept: "Industrial Chemistry",
    desc: "Large-scale synthetic chemical production, polymer science, petroleum refining, agrochemicals, and green industrial chemistry at LASUSTECH.",
    faculty: "College of Basic Sciences",
    courses: [
      { title: "Industrial Chemical Calculations & Stoichiometry", code: "ICH101", level: 100, qs: [] },
      { title: "Petrochemicals, Refining Technologies & Catalytic Reforming", code: "ICH201", level: 200, qs: [] },
      { title: "Polymer Synthesis, Macromolecules & Industrial Formulations", code: "ICH301", level: 300, qs: [] },
      { title: "Industrial Effluent Treatment, Environmental Chemistry & Safety", code: "ICH401", level: 400, qs: [] },
    ]
  },
  {
    dept: "Biochemistry",
    desc: "Enzymology, biomembranes, intermediary metabolism, molecular genetics, clinical biochemistry, and bioenergetics at LASUSTECH.",
    faculty: "College of Basic Sciences",
    courses: [
      { title: "Structure & Function of Biological Macromolecules", code: "BCH101", level: 100, qs: [] },
      { title: "Enzymology, Bioenergetics & Metabolic Pathways", code: "BCH201", level: 200, qs: [] },
      { title: "Lipid, Protein & Nucleic Acid Biosynthesis", code: "BCH301", level: 300, qs: [] },
      { title: "Molecular Biology, Recombinant DNA & Genetic Engineering", code: "BCH401", level: 400, qs: [] },
    ]
  },
  {
    dept: "Microbiology",
    desc: "Bacteriology, virology, mycology, environmental microbiology, clinical immunology, and industrial fermentation at LASUSTECH.",
    faculty: "College of Basic Sciences",
    courses: [
      { title: "Introduction to General Microbiology & Microscopic Techniques", code: "MCB101", level: 100, qs: [] },
      { title: "Microbial Physiology, Metabolism & Culture Media", code: "MCB201", level: 200, qs: [] },
      { title: "Medical Microbiology, Pathogenic Immunology & Antibiotic Action", code: "MCB301", level: 300, qs: [] },
      { title: "Environmental Microbiology, Bioremediation & Industrial Biotechnology", code: "MCB401", level: 400, qs: [] },
    ]
  },
  {
    dept: "Botany",
    desc: "Plant anatomy, taxonomy, plant physiology, economic botany, phytopathology, and medicinal plant biochemistry at LASUSTECH.",
    faculty: "College of Basic Sciences",
    courses: [
      { title: "Diversity of Plant Life & Cryptogamic Botany", code: "BOT101", level: 100, qs: [] },
      { title: "Plant Anatomy, Tissue Systems & Developmental Morphology", code: "BOT201", level: 200, qs: [] },
      { title: "Plant Physiology, Photosynthesis & Mineral Nutrition", code: "BOT301", level: 300, qs: [] },
      { title: "Plant Ecology, Ethnobotany & Conservation Genetics", code: "BOT401", level: 400, qs: [] },
    ]
  },
  {
    dept: "Zoology",
    desc: "Invertebrate and vertebrate taxonomy, animal physiology, evolutionary biology, parasitology, entomology, and wildlife ecology at LASUSTECH.",
    faculty: "College of Basic Sciences",
    courses: [
      { title: "General Invertebrate & Vertebrate Zoology", code: "ZOO101", level: 100, qs: [] },
      { title: "Comparative Animal Anatomy & Organ System Physiology", code: "ZOO201", level: 200, qs: [] },
      { title: "Medical & Agricultural Entomology, Parasite Lifecycles", code: "ZOO301", level: 300, qs: [] },
      { title: "Applied Ecology, Animal Behavior & Wildlife Conservation", code: "ZOO401", level: 400, qs: [] },
    ]
  },

  // ==========================================
  // COLLEGE OF APPLIED SOCIAL SCIENCES (Expanded)
  // ==========================================
  {
    dept: "Marketing",
    desc: "Consumer behavioral economics, brand positioning, digital omnichannel marketing, supply chain distribution, and market intelligence at LASUSTECH.",
    faculty: "College of Applied Social Sciences",
    courses: [
      { title: "Introduction to Marketing Principles & Customer Value", code: "MKT101", level: 100, qs: [] },
      { title: "Consumer Behavior, Market Segmentation & Neuromarketing", code: "MKT201", level: 200, qs: [] },
      { title: "Digital Marketing, SEO & Omnichannel Retail Strategy", code: "MKT301", level: 300, qs: [] },
      { title: "Strategic Marketing Management & Brand Equity Building", code: "MKT401", level: 400, qs: [] },
    ]
  },
  {
    dept: "Insurance",
    desc: "Actuarial underwriting, risk transfer mechanisms, reinsurance treaties, claims administration, and statutory regulatory compliance at LASUSTECH.",
    faculty: "College of Applied Social Sciences",
    courses: [
      { title: "Principles of Risk Management & Insurance Foundations", code: "INS101", level: 100, qs: [] },
      { title: "Property & Casualty Insurance Underwriting", code: "INS201", level: 200, qs: [] },
      { title: "Life & Health Insurance, Pensions & Annuity Products", code: "INS301", level: 300, qs: [] },
      { title: "Reinsurance Principles, Treaty Structuring & Solvency Regulations", code: "INS401", level: 400, qs: [] },
    ]
  },
  {
    dept: "Actuarial Science",
    desc: "Mathematical modeling of financial risk, life contingencies, mortality tables, stochastic discounting, and solvency mathematics at LASUSTECH.",
    faculty: "College of Applied Social Sciences",
    courses: [
      { title: "Introduction to Actuarial Mathematics & Interest Theory", code: "ACS101", level: 100, qs: [] },
      { title: "Life Contingencies & Actuarial Valuation Models", code: "ACS201", level: 200, qs: [] },
      { title: "Actuarial Risk Theory, Loss Models & Credibility", code: "ACS301", level: 300, qs: [] },
      { title: "Pension Fund Valuation & Financial Economics for Actuaries", code: "ACS401", level: 400, qs: [] },
    ]
  },
  {
    dept: "Office & Information Technology",
    desc: "Corporate communications, executive records information management, enterprise database systems, and office automation at LASUSTECH.",
    faculty: "College of Applied Social Sciences",
    courses: [
      { title: "Office Administration & Information Systems Foundations", code: "OIT101", level: 100, qs: [] },
      { title: "Records Management & Digital Archival Security", code: "OIT201", level: 200, qs: [] },
      { title: "Enterprise Database Systems & Office Automation Workflow", code: "OIT301", level: 300, qs: [] },
      { title: "Executive Information Management & Corporate Governance", code: "OIT401", level: 400, qs: [] },
    ]
  },
  {
    dept: "Tourism & Hospitality Management",
    desc: "Hotel revenue management, eco-tourism development, food & beverage operations, event management, and leisure economics at LASUSTECH.",
    faculty: "College of Applied Social Sciences",
    courses: [
      { title: "Introduction to Hospitality, Leisure & Tourism Dynamics", code: "THM101", level: 100, qs: [] },
      { title: "Food & Beverage Operations Management and Sanitation", code: "THM201", level: 200, qs: [] },
      { title: "Resort Planning, Sustainable Ecotourism & Destination Branding", code: "THM301", level: 300, qs: [] },
      { title: "International Hospitality Finance, Revenue Management & Event Logistics", code: "THM401", level: 400, qs: [] },
    ]
  },

  // ==========================================
  // COLLEGE OF AGRICULTURE (Expanded)
  // ==========================================
  {
    dept: "Agricultural Extension & Rural Development",
    desc: "Diffusion of agricultural innovations, rural sociological paradigms, extension teaching methodologies, and farmer community development at LASUSTECH.",
    faculty: "College of Agriculture",
    courses: [
      { title: "Principles of Agricultural Extension & Rural Sociology", code: "AXD101", level: 100, qs: [] },
      { title: "Communication Media & Technology Transfer Methodologies", code: "AXD201", level: 200, qs: [] },
      { title: "Program Planning, Monitoring & Agricultural Evaluation", code: "AXD301", level: 300, qs: [] },
      { title: "Community Leadership, Rural Cooperatives & Farmer Organizations", code: "AXD401", level: 400, qs: [] },
      { title: "Agricultural Extension Policy, Youth-in-Agric & Extension Economics", code: "AXD501", level: 500, qs: [] },
    ]
  },
  {
    dept: "Animal Breeding & Genetics",
    desc: "Quantitative livestock genetics, molecular marker selection, genomics, animal reproductive technologies, and breed preservation at LASUSTECH.",
    faculty: "College of Agriculture",
    courses: [
      { title: "Introduction to Mendelian Genetics & Livestock Anatomy", code: "ABG101", level: 100, qs: [] },
      { title: "Population Genetics, Gene Frequencies & Selection Indices", code: "ABG201", level: 200, qs: [] },
      { title: "Artificial Insemination, Embryo Transfer & Cryopreservation", code: "ABG301", level: 300, qs: [] },
      { title: "Linear Models, Heritability & Estimated Breeding Values (EBVs)", code: "ABG401", level: 400, qs: [] },
      { title: "Genomics Selection & Breeding Programs for Tropical Livestock", code: "ABG501", level: 500, qs: [] },
    ]
  },
  {
    dept: "Animal Production",
    desc: "Husbandry, nutritional feeding standards, pasture management, poultry, swine, beef/dairy cattle, and small ruminant production at LASUSTECH.",
    faculty: "College of Agriculture",
    courses: [
      { title: "Foundations of Livestock Husbandry & Domestic Species", code: "ANP101", level: 100, qs: [] },
      { title: "Ruminant Nutrition, Forage Agronomy & Pasture Ecology", code: "ANP201", level: 200, qs: [] },
      { title: "Monogastric Production: Poultry & Swine Husbandry Systems", code: "ANP301", level: 300, qs: [] },
      { title: "Dairy Science, Feed Formulation & Biosecurity Protocols", code: "ANP401", level: 400, qs: [] },
      { title: "Commercial Feedlot Operations & Intensive Livestock Enterprise Management", code: "ANP501", level: 500, qs: [] },
    ]
  },
  {
    dept: "Aquaculture & Fisheries Management",
    desc: "Ichthyology, fish nutrition, hatchery breeding, pond water chemistry, fish diseases, and sustainable marine/freshwater fisheries at LASUSTECH.",
    faculty: "College of Agriculture",
    courses: [
      { title: "Introduction to Ichthyology & Aquaculture Fundamentals", code: "AQF101", level: 100, qs: [] },
      { title: "Fish Nutrition, Feed Milling & Pond Limnology Dynamics", code: "AQF201", level: 200, qs: [] },
      { title: "Induced Breeding, Hatchery Management & Fingerling Care", code: "AQF301", level: 300, qs: [] },
      { title: "Fish Pathology, Disease Control & Recirculating Aquaculture Systems (RAS)", code: "AQF401", level: 400, qs: [] },
      { title: "Post-Harvest Fish Processing, Smoking & Marine Capture Fisheries", code: "AQF501", level: 500, qs: [] },
    ]
  }
];

/**
 * Merges all official LASUSTECH departments (42 departments in total across all 5 Colleges),
 * expanded to the standard 6 accredited courses per active academic level.
 */
export const completeLasustechCatalog: SeedDepartment[] = applyStandardCatalogExpansion([
  ...baseDepartments,
  ...additionalLasustechDepartments
]);
