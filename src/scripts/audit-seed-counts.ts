import { completeLasustechCatalog } from "./lasustech-full-catalog";
import { getCourseTopics } from "./curriculum-topics";
import { generateCourseQuestions } from "./course-question-generator";

function auditSeed() {
  console.log("=== COMPREHENSIVE LASUSTECH SEED AUDIT ===");
  console.log("Total Departments:", completeLasustechCatalog.length);
  let totalCourses = 0;
  let totalTopics = 0;
  let totalQuestions = 0;
  let totalMCQs = 0;
  let totalTheory = 0;
  let totalDiagramQuestions = 0;
  let totalSubparts = 0;

  for (const d of completeLasustechCatalog) {
    totalCourses += d.courses.length;
    for (const c of d.courses) {
      const topics = getCourseTopics(c.code, c.title);
      totalTopics += topics.length;
      const qMap = generateCourseQuestions(c, topics);
      for (const [, qs] of Object.entries(qMap)) {
        totalQuestions += qs.length;
        for (const q of qs) {
          if (q.diagramUrl) {
            totalDiagramQuestions++;
          }
          if (q.type === "THEORY" || q.hasSubParts) {
            totalTheory++;
            if (q.subParts) {
              totalSubparts += q.subParts.length;
            }
          } else {
            totalMCQs++;
          }
        }
      }
    }
  }

  console.log("Total Courses:", totalCourses);
  console.log("Total Topics:", totalTopics);
  console.log("Total Questions:", totalQuestions);
  console.log("Average Questions per Course:", (totalQuestions / totalCourses).toFixed(1));
  console.log("Average Questions per Topic:", (totalQuestions / totalTopics).toFixed(1));
  console.log("MCQ Count:", totalMCQs);
  console.log("Theory Count:", totalTheory, `(with ${totalSubparts} graded subparts)`);
  console.log("Questions with Schematic Diagrams:", totalDiagramQuestions);

  console.log("\nCollegiate Breakdown:");
  const byColleges: Record<string, number> = {};
  for (const d of completeLasustechCatalog) {
    byColleges[d.faculty] = (byColleges[d.faculty] || 0) + 1;
  }
  for (const [col, count] of Object.entries(byColleges)) {
    console.log(`- ${col}: ${count} Departments`);
  }
}

auditSeed();
