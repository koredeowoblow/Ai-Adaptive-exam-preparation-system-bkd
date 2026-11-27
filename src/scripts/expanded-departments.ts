import { SeedDepartment } from "./lasustech-data";
import { SeedDiagrams } from "./seed-diagrams";

export const expandedDepartments: SeedDepartment[] = [
  // ==========================================
  // COLLEGE OF ENGINEERING & TECHNOLOGY
  // ==========================================
  {
    dept: "Chemical Engineering",
    desc: "Application of physical and chemical principles to industrial production, process design, sustainable separation, and biochemical transformations at Lagos State University of Science and Technology.",
    faculty: "College of Engineering & Technology",
    courses: [
      {
        title: "Introduction to Chemical Engineering Principles",
        code: "CHE101",
        level: 100,
        qs: [
          { q: "What fundamental conservation law states that mass within an isolated system remains constant over time?", a: "Law of Thermodynamics", b: "Law of Conservation of Mass", c: "Fick's First Law", d: "Fourier's Law", ans: "B", exp: "Mass conservation asserts that matter cannot be created or destroyed, forming the basis of material balances." },
          { q: "Which unit operation isolates volatile liquids based on disparities in boiling points and relative volatility?", a: "Filtration", b: "Distillation", c: "Centrifugation", d: "Adsorption", ans: "B", exp: "Distillation separates multi-component vapor-liquid mixtures through equilibrium vapor generation." },
          { q: "What dimensionless number quantifies the ratio of inertial forces to viscous forces in fluid transport?", a: "Nusselt number", b: "Reynolds number (Re)", c: "Prandtl number", d: "Schmidt number", ans: "B", exp: "Reynolds number dictates whether fluid motion is laminar (Re < 2100) or turbulent (Re > 4000)." },
          { q: "Explain the distinction between steady-state and unsteady-state continuous chemical processes.", exp: "In steady state, process variables (temperature, concentration, flow rate) remain invariant at any given coordinate over time. In unsteady state, accumulation occurs causing variable drift." }
        ]
      },
      {
        title: "Material & Energy Balances in Chemical Processes",
        code: "CHE201",
        level: 200,
        qs: [
          { q: "In a continuous material balance equation with chemical reaction: Accumulation = Input - Output + Generation - ?", a: "Recycle", b: "Consumption", c: "Purge", d: "Bypass", ans: "B", exp: "The universal balance equation states: Accumulation = Input - Output + Generation - Consumption." },
          { q: "What stream recirculates unreacted reagents back into a reactor feed to maximize overall yield?", a: "Purge stream", b: "Recycle stream", c: "Bypass stream", d: "Blowdown stream", ans: "B", exp: "Recycle streams divert unreacted components from downstream separators back into reactor inlets." },
          { q: "What thermodynamic property represents total enthalpy change during complete combustion of standard fuel?", a: "Heat of Vaporization", b: "Heat of Combustion", c: "Heat of Sublimation", d: "Sensible Heat", ans: "B", exp: "Standard heat of combustion is energy liberated when one mole of substance reacts completely with oxygen." },
          { q: "Formulate the general energy balance equation for an open system operating at steady state without shaft work.", exp: "Delta H + Delta Ek + Delta Ep = Q - Ws. For zero shaft work and negligible kinetic/potential changes, heat transferred equals total enthalpy change: Q = Delta H." }
        ]
      },
      {
        title: "Chemical Engineering Thermodynamics & Phase Equilibria",
        code: "CHE301",
        level: 300,
        qs: [
          { q: "Which equation of state extends the ideal gas law by accounting for molecular volume and intermolecular attractive forces?", a: "Raoult's Law", b: "Van der Waals Equation", c: "Henry's Law", d: "Gibbs-Duhem Equation", ans: "B", exp: "The Van der Waals equation introduces correction factors 'a' for attraction and 'b' for co-volume." },
          { q: "Under what thermodynamic criterion are two coexisting phases in true thermodynamic equilibrium at uniform temperature and pressure?", a: "Equal Enthalpy", b: "Equal Chemical Potential (Fugacity)", c: "Maximum Entropy", d: "Zero Internal Energy", ans: "B", exp: "Phase equilibrium requires equality of temperature, pressure, and chemical potentials across phases." },
          { q: "What law relates vapor pressure of an ideal liquid mixture directly to mole fraction and pure component vapor pressures?", a: "Dalton's Law", b: "Raoult's Law", c: "Amagat's Law", d: "Boyle's Law", ans: "B", exp: "Raoult's Law states: P_i = x_i * P_i_sat for ideal liquid-vapor solutions." },
          { q: "Explain the significance of the Gibbs-Duhem equation in verifying thermodynamic consistency of experimental VLE data.", exp: "Gibbs-Duhem dictates sum(x_i * d(mu_i)) = 0 at constant T and P. Experimental activity coefficients must satisfy this constraint to ensure thermodynamic consistency." }
        ]
      },
      {
        title: "Transport Phenomena & Unit Operations",
        code: "CHE401",
        level: 400,
        qs: [
          { q: "Which phenomenological law governs molecular momentum diffusion in laminar fluid regimes?", a: "Fourier's Law", b: "Newton's Law of Viscosity", c: "Fick's Law", d: "Poiseuille's Law", ans: "B", exp: "Newton's law states that shear stress is proportional to velocity gradient perpendicular to flow." },
          { q: "What dimensionless parameter characterizes the ratio of convective heat transfer to conductive heat transfer across a boundary?", a: "Prandtl number", b: "Nusselt number (Nu)", c: "Peclet number", d: "Sherwood number", ans: "B", exp: "Nusselt number Nu = h*L / k quantifies thermal convection efficiency relative to static conduction." },
          { q: "In binary molecular diffusion, what law states that mass flux is proportional to concentration gradient?", a: "Fourier's Law", b: "Fick's First Law", c: "Darcy's Law", d: "Ohm's Law", ans: "B", exp: "Fick's First Law: J_A = -D_AB * d(C_A)/dz defines steady-state equimolar counter-diffusion." },
          { q: "Derive the operating line equations for rectifying and stripping sections in a McCabe-Thiele distillation column design.", exp: "Rectifying: y = (R/(R+1))x + (x_D/(R+1)); Stripping: y = (L_bar/V_bar)x - (B/V_bar)x_B. The intersection with the q-line specifies optimal feed tray location." }
        ]
      },
      {
        title: "Chemical Reaction Engineering & Plant Design",
        code: "CHE501",
        level: 500,
        qs: [
          { q: "Which idealized continuous reactor model assumes perfect instantaneous spatial mixing throughout the entire vessel?", a: "Plug Flow Reactor (PFR)", b: "Continuous Stirred Tank Reactor (CSTR)", c: "Packed Bed Reactor", d: "Fluidized Bed", ans: "B", exp: "A CSTR exhibits zero spatial gradients; outlet temperature and concentration match internal vessel conditions." },
          { q: "What dimensionless parameter evaluates mass transfer resistance relative to chemical reaction rate in porous catalysts?", a: "Hatta number", b: "Thiele Modulus", c: "Biot number", d: "Damkohler number", ans: "B", exp: "Thiele modulus compares intrinsic chemical reaction rate against intraparticle diffusion resistance." },
          { q: "What safety method systematically identifies hazards, operability issues, and pipe deviation consequences in industrial plants?", a: "FMEA", b: "HAZOP (Hazard and Operability Study)", c: "LOPA", d: "SWOT", ans: "B", exp: "HAZOP applies guidewords (MORE, LESS, NO, REVERSE) to identify dangerous deviations in piping and instrumentation." },
          { q: "Discuss the performance comparison between equal-volume CSTR and PFR for positive-order irreversible kinetics.", exp: "For positive orders, PFR requires smaller reactor volume than CSTR to achieve identical conversion because PFR operates at higher average reagent concentration along its length." }
        ]
      }
    ]
  },

  // ==========================================
  // COLLEGE OF BASIC SCIENCES
  // ==========================================
  {
    dept: "Cybersecurity",
    desc: "Rigorous study of information defense, cryptographic protocols, penetration testing, threat hunting, secure software architecture, and incident response at Lagos State University of Science and Technology.",
    faculty: "College of Basic Sciences",
    courses: [
      {
        title: "Fundamentals of Cybersecurity & Information Assurance",
        code: "CYB101",
        level: 100,
        qs: [
          { q: "What foundational security model encapsulates Confidentiality, Integrity, and Availability?", a: "STRIDE Model", b: "CIA Triad", c: "Bell-LaPadula", d: "Biba Integrity Model", ans: "B", exp: "The CIA Triad constitutes the core pillars of computer security architecture." },
          { q: "What social engineering attack tricks victims into providing credentials via deceptive email communications?", a: "DDoS", b: "Phishing", c: "SQL Injection", d: "Buffer Overflow", ans: "B", exp: "Phishing mimics legitimate institutions to lure users into revealing private passcodes." },
          { q: "Which principle restricts software and user permissions to the bare minimum required for routine tasks?", a: "Defense in Depth", b: "Principle of Least Privilege (PoLP)", c: "Fail-Safe Defaults", d: "Economy of Mechanism", ans: "B", exp: "Least privilege minimizes damage radius when an account or service is compromised." },
          { q: "Explain Defense-in-Depth and illustrate how layered security mitigates single-point-of-failure vulnerabilities.", exp: "Defense-in-depth integrates multiple defensive layers (firewalls, IDS, endpoint encryption, MFA, access control) so a breach of one layer is contained by subsequent defenses." }
        ]
      },
      {
        title: "Network Security, Defense Mechanisms & Cryptography",
        code: "CYB201",
        level: 200,
        qs: [
          { q: "Which cryptographic algorithm relies on prime factorization difficulty to deliver asymmetric encryption?", a: "AES-256", b: "RSA", c: "DES", d: "SHA-3", ans: "B", exp: "RSA utilizes public-private keypairs derived from large semi-prime products." },
          { q: "What protocol secures HTTP communication across the web using Transport Layer Security (TLS)?", a: "SSH", b: "HTTPS", c: "SFTP", d: "IPSec", ans: "B", exp: "HTTPS encrypts transmission on port 443 preventing eavesdropping and tampering." },
          { q: "What network security device inspects incoming packets against state tables to filter unauthorized traffic?", a: "Repeater", b: "Stateful Firewall", c: "Network Hub", d: "VLAN Trunk", ans: "B", exp: "Stateful firewalls track TCP handshakes and connection states to validate legitimate traffic." },
          { q: "Compare symmetric-key encryption (AES) and asymmetric-key encryption (RSA/ECC) in terms of computational speed and key distribution.", exp: "Symmetric encryption is computationally fast and ideal for bulk data transfer, but requires a secure key exchange mechanism. Asymmetric uses mathematical trapdoors to safely exchange session keys." }
        ]
      },
      {
        title: "Ethical Hacking, Threat Modeling & Penetration Testing",
        code: "CYB301",
        level: 300,
        qs: [
          { q: "What vulnerability occurs when unvalidated user input concatenates directly into database query statements?", a: "Cross-Site Scripting (XSS)", b: "SQL Injection (SQLi)", c: "CSRF", d: "Path Traversal", ans: "B", exp: "SQL injection allows attackers to manipulate backend database queries using unescaped meta-characters." },
          { q: "Which reconnaissance methodology passively gathers target intelligence without sending active packets to target servers?", a: "Nmap port scanning", b: "OSINT (Open Source Intelligence)", c: "SYN Flood", d: "Banner Grabbing", ans: "B", exp: "OSINT harvests publicly accessible records, DNS tables, and social media without direct server probes." },
          { q: "What threat modeling framework categorizes threats into Spoofing, Tampering, Repudiation, Info Disclosure, DoS, and Elevation of Privilege?", a: "DREAD", b: "STRIDE", c: "PASTA", d: "OCTAVE", ans: "B", exp: "Microsoft STRIDE systematically classifies software threats during architectural reviews." },
          { q: "Describe the five stages of an authorized penetration test according to PTES standard.", exp: "The five stages are: Pre-engagement Interactions, Intelligence Gathering (Reconnaissance), Vulnerability Analysis, Exploitation, and Post-Exploitation/Reporting." }
        ]
      },
      {
        title: "Digital Forensics, Malware Analysis & Incident Response",
        code: "CYB401",
        level: 400,
        qs: [
          { q: "What forensic document tracks the custody, transfer, and chronological handling of physical and digital evidence?", a: "Memorandum of Understanding", b: "Chain of Custody", c: "SLA", d: "Affidavit", ans: "B", exp: "Chain of custody guarantees that evidence presented in legal courts has not been altered or substituted." },
          { q: "In live system triage, what volatile evidence must be acquired first according to the Order of Volatility?", a: "Hard drive sectors", b: "RAM (Random Access Memory) and cache", c: "Archival backup tapes", d: "System logs", ans: "B", exp: "RAM contents perish when power is severed, requiring immediate bit-stream memory acquisition." },
          { q: "What automated sandbox technique executes suspected malware within an isolated virtualized system to record behavioral telemetry?", a: "Static Decompilation", b: "Dynamic Behavioral Analysis", c: "Signature Hashing", d: "Disassembly", ans: "B", exp: "Dynamic analysis runs malware in controlled environments to log registry tweaks, network beacons, and dropped files." },
          { q: "Explain the NIST SP 800-61 Computer Security Incident Handling Lifecycle phases.", exp: "NIST defines four core phases: Preparation; Detection & Analysis; Containment, Eradication & Recovery; and Post-Incident Activity (Lessons Learned)." }
        ]
      }
    ]
  },

  // ==========================================
  // COLLEGE OF APPLIED SOCIAL SCIENCES
  // ==========================================
  {
    dept: "Economics",
    desc: "Analytical study of resource allocation, macroeconomic policy, consumer choice, market equilibriums, econometrics, and monetary dynamics at Lagos State University of Science and Technology.",
    faculty: "College of Applied Social Sciences",
    courses: [
      {
        title: "Principles of Microeconomics",
        code: "ECO101",
        level: 100,
        qs: [
          { q: "What economic concept reflects the highest-valued alternative forgone when a decision is made?", a: "Sunk Cost", b: "Opportunity Cost", c: "Marginal Cost", d: "Accounting Cost", ans: "B", exp: "Opportunity cost measures the sacrifice incurred by selecting one choice over another." },
          { q: "What curve demonstrates all combinations of two goods that provide equal utility to a consumer?", a: "Production Possibility Frontier", b: "Indifference Curve", c: "Budget Constraint", d: "Isoquant", ans: "B", exp: "Indifference curves slope downward with diminishing marginal rate of substitution." },
          { q: "What condition holds when quantity demanded exactly equals quantity supplied at a given price?", a: "Market Surplus", b: "Market Equilibrium", c: "Shortage", d: "Deadweight Loss", ans: "B", exp: "Equilibrium price clears the market leaving neither excess supply nor unmet demand." },
          { q: "Explain price elasticity of demand and distinguish elastic, inelastic, and unit elastic demand curves.", exp: "Elasticity measures responsiveness of quantity demanded to price changes (% delta Q / % delta P). Absolute value > 1 is elastic, < 1 is inelastic, and = 1 is unit elastic." }
        ]
      },
      {
        title: "Principles of Macroeconomics",
        code: "ECO102",
        level: 100,
        qs: [
          { q: "What metric measures the aggregate market value of all final goods and services produced domestically within a year?", a: "Gross National Product (GNP)", b: "Gross Domestic Product (GDP)", c: "Net National Income", d: "Balance of Trade", ans: "B", exp: "GDP accounts for consumption, investment, government expenditure, and net exports within national borders." },
          { q: "What curve plots the historical relationship between consumer price inflation and the national unemployment rate?", a: "Laffer Curve", b: "Phillips Curve", c: "Lorenz Curve", d: "IS Curve", ans: "B", exp: "The short-run Phillips curve shows an inverse tradeoff between inflation and unemployment." },
          { q: "What monetary policy tool adjusts commercial bank reserve requirements and discount borrowing rates?", a: "Fiscal Budgeting", b: "Central Bank Monetary Policy", c: "Tariff Schedules", d: "Tax Surcharges", ans: "B", exp: "The Central Bank of Nigeria manipulates the Monetary Policy Rate (MPR) and Cash Reserve Ratio (CRR)." },
          { q: "Analyze the components of the aggregate expenditure model: Y = C + I + G + (X - M).", exp: "Aggregate expenditure sums household consumption (C), gross private investment (I), government expenditure (G), and net exports (X - M), determining national income equilibrium." }
        ]
      },
      {
        title: "Intermediate Microeconomic Theory & Price Mechanism",
        code: "ECO201",
        level: 200,
        qs: [
          { q: "In perfect competition, what is the profit-maximizing output condition for a firm in the short run?", a: "P = ATC", b: "MR = MC (where P = MR)", c: "Total Revenue = Max", d: "AVC = AFC", ans: "B", exp: "Competitive firms are price takers; profit maximization occurs where marginal revenue equals marginal cost." },
          { q: "What theorem demonstrates that economic agents can negotiate costless solutions to externalities without government intervention?", a: "Arrow's Impossibility Theorem", b: "Coase Theorem", c: "Pareto Optimality", d: "Nash Theorem", ans: "B", exp: "Coase theorem proves private bargaining resolves externalities if property rights are defined and transaction costs zero." },
          { q: "What market structure contains a few dominant interdependent firms engaging in strategic game-theoretic competition?", a: "Monopoly", b: "Oligopoly", c: "Monopsony", d: "Pure Competition", ans: "B", exp: "Oligopolies feature strategic pricing, non-price competition, and high entry barriers." },
          { q: "Derive the consumer optimum equilibrium condition using the tangency between an indifference curve and budget line.", exp: "At optimum, MRS_xy (slope of indifference curve MUx/MUy) equals the price ratio Px/Py (slope of budget line), establishing MUx/Px = MUy/Py." }
        ]
      },
      {
        title: "Econometrics & Quantitative Economic Analysis",
        code: "ECO301",
        level: 300,
        qs: [
          { q: "What standard regression estimation method minimizes the sum of squared vertical residuals between data points and the fitted line?", a: "Maximum Likelihood", b: "Ordinary Least Squares (OLS)", c: "Generalized Method of Moments", d: "Ridge Regression", ans: "B", exp: "OLS calculates parameter estimates minimizing sum of squared errors under Gauss-Markov assumptions." },
          { q: "Which regression violation occurs when error terms have non-constant variance across observations?", a: "Multicollinearity", b: "Heteroskedasticity", c: "Autocorrelation", d: "Endogeneity", ans: "B", exp: "Heteroskedasticity biases standard errors, requiring White's robust standard errors or weighted least squares." },
          { q: "What statistical test evaluates whether time-series variables exhibit stationarity or possess a unit root?", a: "Durbin-Watson Test", b: "Augmented Dickey-Fuller (ADF) Test", c: "Breusch-Pagan Test", d: "Chow Test", ans: "B", exp: "ADF tests the null hypothesis that a time series is non-stationary and contains a unit root." },
          { q: "State the Gauss-Markov theorem and list the conditions under which OLS estimators are BLUE.", exp: "Gauss-Markov states OLS estimators are Best Linear Unbiased Estimators (BLUE) if assumptions hold: linearity, zero conditional mean of errors, no perfect multicollinearity, homoskedasticity, and no autocorrelation." }
        ]
      },
      {
        title: "International Trade, Finance & Public Policy",
        code: "ECO401",
        level: 400,
        qs: [
          { q: "Which classical trade theory asserts that nations should specialize in producing commodities where they hold lower relative opportunity cost?", a: "Absolute Advantage", b: "Comparative Advantage", c: "Mercantilism", d: "Heckscher-Ohlin Model", ans: "B", exp: "David Ricardo showed nations gain mutually by trading according to comparative advantage." },
          { q: "What international macroeconomic trilemma posits that a nation cannot simultaneously sustain fixed exchange rates, open capital mobility, and what third policy?", a: "Sovereign Debt", b: "Independent Monetary Policy", c: "Zero Inflation", d: "Balanced Budgets", ans: "B", exp: "The Mundell-Fleming trilemma proves only two of the three goals are achievable simultaneously." },
          { q: "What trade policy imposes percentage taxes upon imported foreign commodities to protect domestic infant industries?", a: "Import Quota", b: "Ad Valorem Tariff", c: "Export Subsidy", d: "Embargo", ans: "B", exp: "Ad valorem tariffs levy a designated percentage tax on invoice values of imported merchandise." },
          { q: "Critically evaluate the economic impact of floating currency regimes versus pegged exchange rate arrangements on the Nigerian economy.", exp: "Floating exchange rates allow automatic balance-of-payments adjustment and preserve monetary independence, but induce foreign exchange volatility and import-driven inflation. Pegged rates provide price stability but exhaust central bank foreign reserves." }
        ]
      }
    ]
  },

  // ==========================================
  // COLLEGE OF APPLIED SOCIAL SCIENCES
  // ==========================================
  {
    dept: "Banking & Finance",
    desc: "Rigorous training in financial intermediation, corporate capital allocation, asset valuation, credit risk analytics, and fintech banking infrastructure at Lagos State University of Science and Technology.",
    faculty: "College of Applied Social Sciences",
    courses: [
      {
        title: "Foundations of Finance & Nigerian Financial Systems",
        code: "BFN101",
        level: 100,
        qs: [
          { q: "What primary regulator oversees deposit money banks and executes monetary policy in Nigeria?", a: "SEC", b: "Central Bank of Nigeria (CBN)", c: "NDIC", d: "NAICOM", ans: "B", exp: "The CBN functions as apex monetary authority and banker to the Federal Government." },
          { q: "What financial market trades long-term debt and equity instruments with maturities exceeding one year?", a: "Money Market", b: "Capital Market", c: "Foreign Exchange Market", d: "Commodities Spot Market", ans: "B", exp: "Capital markets channel household savings into long-term corporate and infrastructural investments." },
          { q: "What statutory corporation insures Nigerian bank depositor funds against institutional insolvency?", a: "CBN", b: "Nigeria Deposit Insurance Corporation (NDIC)", c: "AMCON", d: "FIRS", ans: "B", exp: "NDIC protects small depositors and administers distressed bank resolutions." },
          { q: "Explain the Time Value of Money (TVM) concept and distinguish Compounding from Discounting.", exp: "A sum of money today is worth more than the identical sum received in future due to earning capacity. Compounding calculates future value from present cash flows; discounting computes present value from future expected cash flows." }
        ]
      },
      {
        title: "Commercial Banking Operations & Credit Administration",
        code: "BFN201",
        level: 200,
        qs: [
          { q: "What classic framework assesses creditworthiness via Character, Capacity, Capital, Collateral, and Conditions?", a: "CAMELS Rating", b: "5 Cs of Credit", c: "SWOT Model", d: "Altman Z-Score", ans: "B", exp: "Lenders systematically screen borrower risk using the 5 Cs criteria before loan sanction." },
          { q: "What regulatory ratio defines the minimum liquid reserves a bank must maintain against total depositor liabilities?", a: "Loan-to-Deposit Ratio", b: "Cash Reserve Ratio (CRR)", c: "P/E Ratio", d: "Debt-to-Equity Ratio", ans: "B", exp: "CRR is the mandatory percentage of total customer deposits sterilized with the central bank." },
          { q: "What term denotes loans whose interest and principal payments have defaulted beyond ninety consecutive days?", a: "Subordinated Debt", b: "Non-Performing Loans (NPLs)", c: "Syndicated Facilities", d: "Bridge Loans", ans: "B", exp: "NPLs signal credit impairment and necessitate balance sheet provisioning." },
          { q: "Discuss the CAMELS framework used by regulatory supervisors to evaluate the financial soundness of commercial banks.", exp: "CAMELS examines: Capital adequacy, Asset quality, Management capability, Earnings performance, Liquidity posture, and Sensitivity to market risk." }
        ]
      },
      {
        title: "Corporate Finance, Capital Structure & Working Capital",
        code: "BFN301",
        level: 300,
        qs: [
          { q: "What investment appraisal metric calculates the exact discount rate where Net Present Value (NPV) equals zero?", a: "Payback Period", b: "Internal Rate of Return (IRR)", c: "Profitability Index", d: "Accounting Rate of Return", ans: "B", exp: "IRR represents the hurdle rate where discounted cash inflows equal project capital outlays." },
          { q: "Which theorem famously proved that in perfect capital markets without taxes, firm value is independent of capital structure?", a: "Gordon Growth Model", b: "Modigliani-Miller Proposition I", c: "Black-Scholes Model", d: "Markowitz Theorem", ans: "B", exp: "Modigliani-Miller Proposition I shows leverage does not alter total firm value in frictionless markets." },
          { q: "What financial ratio measures a company's ability to settle short-term obligations using only cash, receivables, and marketable securities?", a: "Current Ratio", b: "Quick (Acid-Test) Ratio", c: "Cash Conversion Cycle", d: "Operating Margin", ans: "B", exp: "The Quick Ratio excludes illiquid inventory from current assets to test immediate solvency." },
          { q: "Evaluate the trade-off theory versus pecking order theory of corporate capital structure.", exp: "Trade-off theory balances tax shield benefits of debt against bankruptcy and financial distress costs. Pecking order asserts firms prioritize internal retained earnings, then debt, issuing equity only as last resort." }
        ]
      },
      {
        title: "Investment Analysis, Asset Pricing & Portfolio Management",
        code: "BFN401",
        level: 400,
        qs: [
          { q: "What core model calculates expected asset return as: Risk-Free Rate + Beta * (Market Return - Risk-Free Rate)?", a: "Arbitrage Pricing Theory", b: "Capital Asset Pricing Model (CAPM)", c: "Dividend Discount Model", d: "Fama-French Three-Factor", ans: "B", exp: "CAPM quantifies required return as compensation for systematic non-diversifiable risk (Beta)." },
          { q: "What risk metric measures sensitivity of an equity asset's returns relative to broader market index swings?", a: "Alpha", b: "Beta", c: "Standard Deviation", d: "Kurtosis", ans: "B", exp: "Beta = 1 moves exactly with market; Beta > 1 signifies amplified systematic volatility." },
          { q: "Which portfolio theory frontier plots portfolios that offer maximum expected return for any given standard deviation of risk?", a: "Security Market Line", b: "Efficient Frontier", c: "Yield Curve", d: "Indifference Frontier", ans: "B", exp: "Harry Markowitz formulated the Efficient Frontier through variance-covariance diversification." },
          { q: "Explain the three forms of the Efficient Market Hypothesis (EMH) and their implications for active fund managers.", exp: "Weak-form asserts historical prices cannot predict returns (technical analysis fails); Semi-strong asserts all public disclosures are priced in (fundamental analysis fails); Strong-form posits even private insider knowledge is reflected in asset prices." }
        ]
      }
    ]
  },

  // ==========================================
  // COLLEGE OF ENVIRONMENTAL DESIGN & TECHNOLOGY
  // ==========================================
  {
    dept: "Urban & Regional Planning",
    desc: "Spatial analysis, land use zoning, environmental impact mitigation, sustainable infrastructure design, and regional urban planning at Lagos State University of Science and Technology.",
    faculty: "College of Environmental Design & Technology",
    courses: [
      {
        title: "Introduction to Spatial Planning & Urban Settlement History",
        code: "URP101",
        level: 100,
        qs: [
          { q: "What planning movement championed by Ebenezer Howard combined town amenities with countryside greenbelts?", a: "City Beautiful Movement", b: "Garden City Movement", c: "Radiant City", d: "New Urbanism", ans: "B", exp: "Howard proposed autonomous circular Garden Cities surrounded by permanent agricultural greenbelts." },
          { q: "What classic concentric ring model developed by Ernest Burgess explains Chicago's spatial zone evolution?", a: "Sector Model", b: "Concentric Zone Model", c: "Multiple Nuclei Model", d: "Central Place Theory", ans: "B", exp: "Burgess modeled urban growth as concentric rings expanding outward from the Central Business District (CBD)." },
          { q: "What regulatory legal tool divides municipal land into designated zones for residential, commercial, and industrial use?", a: "Eminent Domain", b: "Zoning Ordinance", c: "Building Code", d: "Easement", ans: "B", exp: "Zoning regulations segregate incompatible spatial functions and set development densities." },
          { q: "Discuss the socio-spatial factors contributing to rapid urbanization and megacity infrastructure strain in Lagos State.", exp: "Rapid migration, high natural fertility, commercial port dominance, and infrastructure deficits cause transportation congestion, informal slum expansion, and drainage challenges across metropolitan Lagos." }
        ]
      },
      {
        title: "Urban Design, Land Use Planning & Spatial GIS",
        code: "URP201",
        level: 200,
        qs: [
          { q: "What digital technology integrates spatial coordinate mapping with database attribute tables for land use planning?", a: "CAD", b: "Geographic Information Systems (GIS)", c: "BIM", d: "Photogrammetry", ans: "B", exp: "GIS enables spatial querying, layer overlay analysis, and thematic territorial mapping." },
          { q: "In GIS raster data modeling, what elementary grid cell units store numerical spectral or elevation values?", a: "Vectors", b: "Pixels / Voxels", c: "Polylines", d: "TIN nodes", ans: "B", exp: "Raster datasets partition geographic space into regular arrays of pixel cells." },
          { q: "What metric calculates the ratio of a building's total gross floor area to the total ground area of its plot?", a: "Site Coverage Ratio", b: "Floor Area Ratio (FAR)", c: "Setback Allowance", d: "Aspect Ratio", ans: "B", exp: "FAR controls building massing, population density, and municipal utility demands." },
          { q: "Describe the application of multi-criteria spatial GIS suitability analysis in siting a new sanitary landfill.", exp: "Layers representing groundwater depth, soil permeability, slope, proximity to settlements, road access, and environmental reserves are assigned weighted values and intersected to identify optimal low-risk sites." }
        ]
      },
      {
        title: "Environmental Impact Assessment & Infrastructure Planning",
        code: "URP301",
        level: 300,
        qs: [
          { q: "What statutory environmental tool predicts socio-ecological consequences of developmental projects prior to execution?", a: "Cost-Benefit Analysis", b: "Environmental Impact Assessment (EIA)", c: "Life Cycle Costing", d: "Carbon Accounting", ans: "B", exp: "EIA mandates baseline auditing, public consultation, impact prediction, and environmental management plans." },
          { q: "What water runoff management approach utilizes swales, permeable pavers, and retention wetlands in urban settlements?", a: "Channelization", b: "Sustainable Drainage Systems (SuDS)", c: "Culvert Boxing", d: "Deep Wells", ans: "B", exp: "SuDS mimic natural hydrological cycles to mitigate flash flooding and filter urban pollutants." },
          { q: "Which tier in the solid waste management hierarchy holds the highest environmental priority?", a: "Recycling", b: "Source Reduction & Prevention", c: "Incineration", d: "Sanitary Landfilling", ans: "B", exp: "Waste hierarchy prioritizes prevention and reduction before reuse, recycling, and final disposal." },
          { q: "Formulate an integrated urban infrastructure plan addressing chronic stormwater flooding in coastal low-lying communities.", exp: "An integrated framework pairs engineered concrete drainage collectors with restored wetland retention zones, strict development setback enforcement along floodplains, and solid waste clearing from waterways." }
        ]
      },
      {
        title: "Regional Development Strategies & Transportation Planning",
        code: "URP401",
        level: 400,
        qs: [
          { q: "What spatial economic theory developed by Walter Christaller models the hierarchical spacing of settlement market areas?", a: "Growth Pole Theory", b: "Central Place Theory", c: "Core-Periphery Model", d: "Cumulative Causation", ans: "B", exp: "Central Place Theory explains settlement size, spacing, and functional thresholds using hexagonal service ranges." },
          { q: "What transit planning paradigm coordinates high-density mixed-use real estate development around major transit stations?", a: "Urban Sprawl", b: "Transit-Oriented Development (TOD)", c: "Ribbon Development", d: "Leapfrog Growth", ans: "B", exp: "TOD places commercial services and multi-family residential housing within walking distance of high-capacity transit." },
          { q: "What regional planning concept posits that economic growth does not emerge uniformly but concentrates around propulsive core nodes?", a: "Perroux's Growth Pole Theory", b: "Malthusian Model", c: "Concentric Ring Theory", d: "Sector Hypothesis", ans: "B", exp: "Francois Perroux showed leading industrial poles generate forward and backward linkages across peripheral regions." },
          { q: "Critically assess the Bus Rapid Transit (BRT) and rail mass transit investments in alleviating commuter congestion across the Lagos metropolis.", exp: "BRT and urban rail offer high-capacity dedicated rights-of-way that bypass vehicular gridlock, shorten commuting hours, and reduce emissions. Success depends on intermodal fare integration, feeder routes, and sustained rolling stock maintenance." }
        ]
      }
    ]
  },

  // ==========================================
  // COLLEGE OF ENVIRONMENTAL DESIGN & TECHNOLOGY
  // ==========================================
  {
    dept: "Estate Management & Valuation",
    desc: "Professional appraisal of landed property, asset valuation methodologies, commercial real estate management, statutory ratings, and land economics at Lagos State University of Science and Technology.",
    faculty: "College of Environmental Design & Technology",
    courses: [
      {
        title: "Fundamentals of Real Estate, Property & Land Economics",
        code: "ESM101",
        level: 100,
        qs: [
          { q: "What legal doctrine grants individuals rights of possession, use, and transfer over designated real property parcels?", a: "Lien", b: "Property Ownership (Freehold / Leasehold)", c: "Restrictive Covenant", d: "License", ans: "B", exp: "Freehold confers perpetual ownership, whereas leasehold grants contractual possession for fixed tenures." },
          { q: "What legislation vests all land within each Nigerian State in the State Executive Governor in trust for citizens?", a: "Land Registration Act", b: "Land Use Act of 1978", c: "Mortgage Act", d: "Town Planning Law", ans: "B", exp: "The Land Use Act of 1978 nationalized land and instituted the Certificate of Occupancy (C of O) system." },
          { q: "What economic attribute distinguishes real estate land assets from ordinary manufactured consumer goods?", a: "High Mobility", b: "Immobility and Heterogeneity", c: "Short Durability", d: "Instantaneous Supply", ans: "B", exp: "Land is spatially fixed, unique in location, and strictly inelastic in aggregate physical supply." },
          { q: "Explain the role of the Certificate of Occupancy (C of O) and Governor's Consent in Nigerian property transactions.", exp: "A C of O proves title granted by the State Governor for 99 years. Subsequent transfers, assignments, or mortgages require Governor's Consent to remain legally valid and enforceable under the Land Use Act." }
        ]
      },
      {
        title: "Principles & Practice of Property Rating & Valuation",
        code: "ESM201",
        level: 200,
        qs: [
          { q: "Which valuation approach determines property value by capitalizing net annual rental income using Years' Purchase (YP)?", a: "Cost Approach", b: "Investment (Income Capitalization) Method", c: "Comparative Sales Method", d: "Residual Method", ans: "B", exp: "The Investment Method values income-generating properties: Capital Value = Net Rental Income * YP." },
          { q: "What valuation method calculates the market value of raw development land by subtracting construction costs from Gross Development Value?", a: "Profits Method", b: "Residual Valuation Method", c: "Depreciated Replacement Cost", d: "Direct Comparison", ans: "B", exp: "Residual valuation deducts construction costs, developer's profit, and finance charges from the projected completed property value." },
          { q: "What municipal tax is levied periodically on occupation of landed properties to fund local public services?", a: "Capital Gains Tax", b: "Tenement Rate / Property Tax", c: "Stamp Duty", d: "Value Added Tax", ans: "B", exp: "Tenement rates assess rateable values of occupied premises to finance municipal sanitation and roads." },
          { q: "Compare the Depreciated Replacement Cost (DRC) method with the Direct Sales Comparison approach for specialized properties.", exp: "Direct Comparison benchmarks market sales of identical nearby assets. For specialized properties lacking commercial market sales (hospitals, schools), DRC estimates cost of constructing modern equivalent building minus physical/functional depreciation plus land value." }
        ]
      },
      {
        title: "Commercial Property & Facilities Management",
        code: "ESM301",
        level: 300,
        qs: [
          { q: "What commercial lease covenant requires the tenant or landlord to restore the premises to original baseline condition?", a: "Quiet Enjoyment", b: "Dilapidations & Repairing Covenant", c: "Subletting Clause", d: "Arbitration Clause", ans: "B", exp: "Repairing covenants specify maintenance obligations and financial penalties for dilapidation upon lease termination." },
          { q: "What comprehensive professional discipline coordinates physical workplace infrastructure with people and organizational processes?", a: "Quantity Surveying", b: "Facilities Management (FM)", c: "Architecture", d: "Conveyancing", ans: "B", exp: "FM integrates maintenance, building services, security, energy efficiency, and occupant health." },
          { q: "What planned maintenance strategy executes inspections and servicing at scheduled intervals before mechanical failure occurs?", a: "Corrective Maintenance", b: "Preventive (Planned) Maintenance", c: "Breakdown Repair", d: "Reactive Servicing", ans: "B", exp: "Preventive maintenance reduces downtime, extends equipment lifespan, and mitigates catastrophic repair expenses." },
          { q: "Outline a complete facility maintenance management and service-charge administration plan for a multi-tenant commercial high-rise.", exp: "The framework includes: annual operational expenditure budgeting, transparent service-charge apportionment based on leased square meterage, reserve sinking fund allocation, preventative HVAC/elevator contracts, and quarterly audit disclosures." }
        ]
      },
      {
        title: "Real Estate Investment Appraisal & Feasibility Studies",
        code: "ESM401",
        level: 400,
        qs: [
          { q: "What investment metric divides Net Operating Income (NOI) by the current purchase price or asset market value?", a: "Gross Rent Multiplier", b: "Capitalization Rate (Cap Rate)", c: "Loan-to-Value", d: "Debt Service Coverage", ans: "B", exp: "Cap Rate = NOI / Property Value provides the un-levered percentage rate of annual return." },
          { q: "What sensitivity analysis technique systematically assesses project financial outcomes under varying risk scenarios?", a: "Stress Testing & Scenario Analysis", b: "Linear Regression", c: "Double-Entry Accounting", d: "Ratio Analysis", ans: "B", exp: "Scenario modeling evaluates feasibility under best-case, base-case, and worst-case interest rates and vacancy swings." },
          { q: "What real estate investment vehicle pools institutional capital to own, operate, and finance income-producing portfolios?", a: "Hedge Fund", b: "Real Estate Investment Trust (REIT)", c: "Private Equity Syndicate", d: "Venture Capital", ans: "B", exp: "REITs trade publicly like stocks and distribute at least 90% of taxable rental profits to unitholders." },
          { q: "Conduct an end-to-end developmental feasibility appraisal for a proposed student accommodation complex in Ikorodu.", exp: "Appraisal covers: demographic catchment analysis, land acquisition costs, statutory planning approvals, projected construction bill of quantities, debt financing interest, occupancy ramp-up, annual operating margins, NPV, and IRR." }
        ]
      }
    ]
  },

  // ==========================================
  // COLLEGE OF AGRICULTURE
  // ==========================================
  {
    dept: "Crop Production & Horticulture",
    desc: "Science of agronomy, commercial horticulture, plant physiology, breeding genetics, crop protection, and sustainable agricultural management at Lagos State University of Science and Technology.",
    faculty: "College of Agriculture",
    courses: [
      {
        title: "Principles of Agronomy & Crop Physiology",
        code: "CPH101",
        level: 100,
        qs: [
          { q: "What essential biochemical process converts atmospheric carbon dioxide and sunlight into plant carbohydrates?", a: "Respiration", b: "Photosynthesis", c: "Transpiration", d: "Nitrification", ans: "B", exp: "Photosynthesis: 6CO2 + 6H2O + light -> C6H12O6 + 6O2 occurs within plant chloroplasts." },
          { q: "Which macronutrient primary fertilizer element stimulates vigorous vegetative leafy growth and chlorophyll synthesis?", a: "Phosphorus (P)", b: "Nitrogen (N)", c: "Potassium (K)", d: "Calcium (Ca)", ans: "B", exp: "Nitrogen deficiency exhibits general chlorosis and stunted leafy biomass development." },
          { q: "What soil texture classification contains balanced proportions of sand, silt, and clay, ideal for crop cultivation?", a: "Heavy Clay", b: "Loam", c: "Coarse Sand", d: "Silt Rock", ans: "B", exp: "Loam soils provide optimal moisture retention, root aeration, and nutrient cation exchange." },
          { q: "Explain the physiological significance of the transpiration stream in nutrient uptake and cooling in crop canopies.", exp: "Transpiration creates negative xylem water potential that pulls dissolved minerals from root hair zones to leaf sinks, while evaporative water loss cools leaf surfaces against heat stress." }
        ]
      },
      {
        title: "Horticultural Practices & Plant Propagation Techniques",
        code: "CPH201",
        level: 200,
        qs: [
          { q: "Which asexual vegetative propagation method joins a scion twig onto an established rootstock stem?", a: "Air Layering", b: "Grafting", c: "Tissue Micropropagation", d: "Stem Cutting", ans: "B", exp: "Grafting aligns vascular cambium layers between scion and rootstock to unite them into a single plant." },
          { q: "What plant hormone group promotes cell elongation, apical dominance, and adventitious root initiation in cuttings?", a: "Abscisic Acid", b: "Auxins (e.g. Indole-3-butyric acid)", c: "Ethylene", d: "Cytokinins", ans: "B", exp: "Auxin rooting powders stimulate rapid formation of adventitious root primordia on stem cuttings." },
          { q: "What intensive protected cultivation structure controls temperature, humidity, and pest infiltration for exotic crops?", a: "Silo", b: "Greenhouse / Screenhouse", c: "Open Furrow", d: "Windbreak", ans: "B", exp: "Greenhouses optimize microclimate conditions to achieve year-round high-value vegetable yields." },
          { q: "Describe the step-by-step procedure for producing disease-free high-yielding citrus or mango seedlings via budding/grafting.", exp: "Procedure involves: selecting vigorous resistant rootstock, gathering disease-free scion budwood from productive mother trees, executing T-budding or cleft graft, securing union with parafilm tape, and pruning rootstock tops post-bud break." }
        ]
      },
      {
        title: "Crop Protection, Weed Science & Plant Pathology",
        code: "CPH301",
        level: 300,
        qs: [
          { q: "What integrated strategy combines cultural, biological, physical, and chemical controls to manage pests economically?", a: "Chemical Eradication", b: "Integrated Pest Management (IPM)", c: "Monoculture Spraying", d: "Slash-and-Burn", ans: "B", exp: "IPM minimizes ecological disruption and chemical resistance by spraying only when pest populations surpass Economic Injury Levels." },
          { q: "What parasitic weed species devastates cereal crops like maize and sorghum across Sub-Saharan Africa?", a: "Water Hyacinth", b: "Striga (Witchweed)", c: "Nutgrass", d: "Goatweed", ans: "B", exp: "Striga attaches to cereal root systems, siphoning carbohydrates and stunting plant growth." },
          { q: "What class of plant pathogens consists of microscopic single-stranded RNA encapsulated in protein coats lacking cellular organs?", a: "Fungi", b: "Viruses", c: "Nematodes", d: "Bacteria", ans: "B", exp: "Plant viruses (e.g., Cassava Mosaic Virus) replicate obligately inside host plant cells and transmit via insect vectors like whiteflies." },
          { q: "Formulate an Integrated Pest Management (IPM) strategy to control Fall Armyworm (Spodoptera frugiperda) in maize production.", exp: "IPM strategy encompasses: early planting, push-pull intercropping with Desmodium, pheromone monitoring traps, biological parasitoid wasps, biopesticides (Neem / Bacillus thuringiensis), and spot application of synthetic insecticides only at economic damage thresholds." }
        ]
      },
      {
        title: "Post-Harvest Processing & Sustainable Agronomic Systems",
        code: "CPH401",
        level: 400,
        qs: [
          { q: "What gaseous phytohormone accelerates ripening and fruit abscission in climacteric horticultural crops?", a: "Gibberellin", b: "Ethylene", c: "Auxin", d: "Cytokinin", ans: "B", exp: "Ethylene gas triggers starch breakdown into sugars, tissue softening, and aromatic ripening in bananas, tomatoes, and mangoes." },
          { q: "What storage technology slows fruit respiration by lowering oxygen and elevating carbon dioxide levels in airtight chambers?", a: "Sun Drying", b: "Controlled Atmosphere (CA) Storage", c: "Cold Shocking", d: "Bulk Fumigation", ans: "B", exp: "CA storage depresses metabolic respiration rates, extending fresh vegetable shelf life by months." },
          { q: "What conservation agriculture principle minimizes soil disturbance to preserve microbial diversity and prevent erosion?", a: "Deep Inversion Plowing", b: "Zero / Minimum Tillage", c: "Excessive Harrowing", d: "Broadcast Burning", ans: "B", exp: "Zero tillage preserves soil organic matter, retains moisture, and reduces diesel tractor emissions." },
          { q: "Design a cold-chain post-harvest storage and packaging protocol to minimize post-harvest fruit losses in tropical climates.", exp: "Protocol includes: morning harvesting to minimize field heat, rapid forced-air precooling to 10-12 degrees C, sanitizing wash with chlorinated water, ethylene scrubbing, perforated moisture-barrier packaging, and refrigerated transport vehicles to distribution retail centers." }
        ]
      },
      {
        title: "Commercial Crop Breeding, Biometrics & Plantation Management",
        code: "CPH501",
        level: 500,
        qs: [
          { q: "What statistical biometric model calculates narrow-sense heritability (h^2) for quantitative agronomic traits?", a: "ANOVA single factor", b: "Variance Component Ratio (Additive Genetic Variance / Phenotypic Variance)", c: "Chi-Square Independence Test", d: "Pearson Correlation Coefficient", ans: "B", exp: "Narrow-sense heritability quantifies the proportion of phenotypic variation attributable to additive gene effects, guiding breeding selection response." },
          { q: "What breeding technique develops homozygous inbred parent lines from heterozygous open-pollinated crop populations?", a: "Mass Selection", b: "Repeated Self-Pollination (Inbreeding)", c: "Reciprocal Recurrent Selection", d: "Backcrossing", ans: "B", exp: "Continuous self-pollination over 6-7 generations achieves near 99% homozygosity, producing stable parent lines for hybrid seed production." },
          { q: "Which tropical plantation crop requires shade canopy management, specific soil pH (6.0-6.5), and pod borers control in South-Western Nigeria?", a: "Wheat", b: "Theobroma cacao (Cocoa)", c: "Barley", d: "Canola", ans: "B", exp: "Cocoa is a major commercial export cash crop requiring agroforestry canopy shading and mirid pest management." },
          { q: "Explain the exploitation of heterosis (hybrid vigor) in developing F1 commercial hybrid maize varieties.", exp: "Heterosis refers to the superior phenotypic performance (yield, disease tolerance, lodging resistance) of F1 hybrid progeny compared to both inbred homozygous parents, driving commercial high-yield agricultural production." }
        ]
      }
    ]
  }
];
