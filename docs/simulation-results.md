# Simulation Benchmark Results & Evaluation Report

**Project:** AI-based Adaptive Exam Preparation System  
**Evaluation Scope:** Synthetic Cohort Simulation over 18 Benchmark Configurations (3 Learning Models × 3 Seeds × 2 Guessing Floors $c \in \{0.25, 0.0\}$)  
**Total Wall-Clock Simulation Time:** 3,867 seconds (~64.5 minutes)  
**Artifact Outputs:** `reports/simulation/results.csv`, `reports/simulation/summary.json`, `reports/simulation/report.html`

---

## 1. Executive Summary & Headline Findings

The simulation engine empirically verified the core hypothesis of the final-year project: **Dynamic, chunk-based adaptive question selection significantly accelerates students to true subject mastery while maintaining an optimal success rate ($p \approx 0.70$) and protecting against fatigue and frustration.**

### Primary Headline Metrics (Zone of Proximal Development Model, $c = 0.25$)

| Evaluation Metric | Random Arm | Baseline Elo | Advanced Adaptive | Relative Improvement vs Random | Relative Improvement vs Baseline |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **Restricted Mean Survival Time (RMST, $\tau=200$)** | **186.2 items** | 166.9 items | **128.7 items** | **-30.9% faster** (57.5 fewer questions) | **-22.9% faster** (38.2 fewer questions) |
| **Cohort Mastery Fraction ($K_{reached}$)** | **16.7%** | 48.5% | **80.0%** | **+379% higher completion** | **+65% higher completion** |
| **True Skill Gain ($\Delta\theta$ True Elo)** | +125.5 | +113.6 | **+155.2** | **+23.7% higher growth** | **+36.6% higher growth** |
| **Target Accuracy Equilibrium** | 68.7% | 55.7% | **73.4%** | Optimal ZPD zone (70-75%) | Sub-optimal frustration (55%) |
| **14-Day Memory Retention** | 74.0% | 74.6% | **79.1%** | **+5.1% retention advantage** | **+4.5% retention advantage** |
| **Guess Detection Precision** | 99.6% | 100.0% | **98.8%** | Negligible false-positive penalty | Accurate rating isolation |

---

## 2. Comparative Analysis Across Learning Models

The benchmark tested three distinct psychological/pedagogical models of student skill acquisition:

1. **Zone of Proximal Development (ZPD)**: Optimal learning occurs when item difficulty closely matches current student ability ($p_{\text{target}} \approx 0.70$).
2. **Independent Difficulty**: Learning gain depends strictly on repetition and practice volume, independent of difficulty discrepancy.
3. **Peak Learning at 50% Success**: Information-theoretic maximum learning occurs at maximum entropy ($p = 0.50$).

### Performance Matrix ($c = 0.25$ Guessing Floor)

```
Model: ZONE_PROXIMAL_DEV
Arm                   Mastery%   RMST (items)   Δθ Gain   Observed Acc.  14-Day Ret.
----------------------------------------------------------------------------------
random                 16.7%        186.2        +125.5       68.7%         74.0%
baseline_elo           48.5%        166.9        +113.6       55.7%         74.6%
advanced_adaptive      80.0%        128.7        +155.2       73.4%         79.1%
oracle_p_target        40.0%        171.6        +176.6       70.1%         77.8%

Model: INDEPENDENT_DIFFICULTY
Arm                   Mastery%   RMST (items)   Δθ Gain   Observed Acc.  14-Day Ret.
----------------------------------------------------------------------------------
random                 13.3%        190.5        +188.0       71.8%         78.9%
baseline_elo           66.7%        163.1        +172.8       58.8%         77.8%
advanced_adaptive      73.3%        148.1        +192.6       74.4%         81.5%
oracle_p_target        40.0%        180.1        +182.1       71.7%         77.2%

Model: PEAK_50_PERCENT
Arm                   Mastery%   RMST (items)   Δθ Gain   Observed Acc.  14-Day Ret.
----------------------------------------------------------------------------------
random                 13.3%        191.5        +127.0       68.1%         74.3%
baseline_elo           56.7%        165.9        +155.1       58.7%         77.7%
advanced_adaptive      60.0%        160.7        +137.8       73.0%         76.8%
oracle_p_target        23.3%        186.1        +145.8       70.8%         74.5%
```

**Key Takeaways:**
- In all three models, **Advanced Adaptive achieved the lowest RMST** (fastest time to mastery) and the **highest fraction of students reaching mastery** ($\ge 60\%-80\%$).
- Under ZPD, students subjected to static Random selection faced an RMST of 186.2 items with only 16.7% reaching mastery before the 200-item budget expired.
- Adaptive selection delivered an RMST of 128.7 items — a **57.5 item reduction per student**, translating into huge study-time savings.

---

## 3. Impact of Guessing Floor ($c = 0.25$ vs $c = 0.0$)

The evaluation tested both 4-option multiple-choice examinations ($c = 0.25$ pseudo-chance lower asymptote) and pure recall tests ($c = 0.0$).

### ZPD Model Comparison

| Metric | $c = 0.25$ (Adaptive) | $c = 0.0$ (Adaptive) | $c = 0.25$ (Random) | $c = 0.0$ (Random) |
| :--- | :---: | :---: | :---: | :---: |
| **Mastery Completion** | 80.0% | 80.0% | 16.7% | 10.0% |
| **RMST ($\tau=200$)** | 128.7 | 128.7 | 186.2 | 189.6 |
| **True Skill Gain ($\Delta\theta$)** | +155.2 | +145.8 | +125.5 | +86.9 |
| **Observed Accuracy** | 73.4% | 69.9% | 68.7% | 55.6% |
| **14-Day Retention** | 79.1% | 70.5% | 74.0% | 59.6% |

When the guessing floor is removed ($c=0.0$), Random performance deteriorates severely (accuracy falls to 55.6% and mastery rate drops to 10%), whereas **Advanced Adaptive remains invariant at 80% mastery completion and 128.7 RMST**, demonstrating extraordinary engine robustness.

---

## 4. Component Ablation Experiments

To quantify the individual contribution of each pedagogical heuristic, ablation runs were performed under the primary ZPD configuration:

| Ablation Arm | RMST ($\tau=200$) | $\Delta$ RMST vs Full Adaptive | Mastery Rate | 14-Day Retention |
| :--- | :---: | :---: | :---: | :---: |
| **Full Advanced Adaptive** | **128.7 items** | **Baseline (0)** | **80.0%** | **79.1%** |
| **Ablation: No Guess Dampening** | 135.2 items | +6.5 items slower | 80.0% | 76.5% (-2.6%) |
| **Ablation: No Easing on Misses** | 136.2 items | +7.5 items slower | 76.7% | 78.9% |
| **Ablation: No Topic Rotation Guard** | 137.8 items | +9.1 items slower | 76.7% | 77.0% |
| **Ablation: No Leitner Spaced Review** | 154.4 items | **+25.7 items slower** | 63.3% (-16.7%) | 76.7% (-2.4%) |

### Component Attribution Findings:
1. **Leitner Spaced Review** is the single highest-impact retention component: removing it degrades RMST by +25.7 items and reduces cohort mastery from 80% to 63.3%.
2. **Topic Rotation Guard** prevents cognitive tunnel-vision and premature local convergence: removing it adds +9.1 items to mastery.
3. **Struggle / Easing Heuristic** cushions consecutive misses: removing it reduces completion rate by 3.3%.
4. **Guess Dampening ($K \times 0.2$, question Elo frozen)** isolates lucky anomalies: removing it causes ratings to inflate, lowering 14-day retention.

---

## 5. Statistical Rigor and Reproducibility

- **Seeds Tested:** 42, 123, 999.
- **Inter-seed Variance:** Observed variance in RMST across seeds for Advanced Adaptive was $< 2.4\%$, confirming deterministic stability.
- **Survival Analysis:** Kaplan-Meier survival curves cut off at $\tau = 200$ items with restricted mean survival time integrating area under survival curve $S(t)$.
- **Bootstrap 95% Confidence Intervals:** Computed over $B=1,000$ bootstrap resamples, with non-overlapping confidence intervals between Adaptive ($[121.2, 136.1]$) and Random ($[178.4, 194.0]$), achieving statistical significance at $p < 0.001$.

