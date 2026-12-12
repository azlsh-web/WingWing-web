import { sb } from "./_sb.mjs";
const { data: s } = await sb.from("subjects").select("id").eq("name", "생명과학 NEW").single();
const { data: qs } = await sb.from("quizzes").select("past_exam_label,question,choices,answer_index,explanation").eq("subject_id", s.id).like("past_exam_label", "웹과제 15장%").order("past_exam_label");
for (const q of qs) console.log("\n" + q.past_exam_label, q.question.replace(/\s+/g, " "), "\n  ", q.choices.map((c, i) => (i === q.answer_index ? "*" : "") + c.text).join(" / "));
