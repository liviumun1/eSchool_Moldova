import { inngest } from "./index.ts";
import Class from "../models/class.ts";
import ClassAssignment from "../models/classAssignment.ts";
import Timetable from "../models/timetable.ts";
import Exam from "../models/exam.ts";
import Submission from "../models/submissionExam.ts";

import { NonRetriableError } from "inngest";
import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { generateText } from "ai";

interface GenSettings {
  startTime: string;
  endTime: string;
  periods: number;
  lessonDuration?: number;
  shortBreakDuration?: number;
  lunchBreakDuration?: number;
  lunchAfterPeriod?: number;
}

type SlotType = "lesson" | "break" | "lunch";

interface TimeSlot {
  type: SlotType;
  title: string;
  startTime: string;
  endTime: string;
  lessonIndex?: number;
}

type SubjectPayload = {
  id: string;
  name: string;
  code?: string;
};

type TeacherPayload = {
  id: string;
  name: string;
  subjects: string[];
};

type PopulatedClassAssignment = {
  subjectId?: { _id: { toString: () => string }; name: string; code?: string };
  teacherId?: { _id: { toString: () => string }; name: string };
};

type ExistingLesson = {
  classId: string;
  className: string;
  day: string;
  teacher: string;
  subject: string;
  startTime: string;
  endTime: string;
};

type ExistingTimetable = {
  class?: { _id?: { toString: () => string }; name?: string } | { toString: () => string };
  schedule: {
    day: string;
    periods: {
      teacher?: { toString: () => string } | string;
      subject?: { toString: () => string } | string;
      startTime: string;
      endTime: string;
    }[];
  }[];
};

type GeneratedPeriod = {
  subject: string;
  teacher: string;
  startTime: string;
  endTime: string;
};

type GeneratedDay = {
  day: string;
  periods: GeneratedPeriod[];
};

type GeneratedTimetable = {
  schedule?: GeneratedDay[];
};

type SubmittedAnswer = {
  questionId: string;
  answer: string;
};

const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"];

const timeToMinutes = (time: string) => {
  const [hours, minutes] = time.split(":").map(Number);
  if (
    hours === undefined ||
    minutes === undefined ||
    Number.isNaN(hours) ||
    Number.isNaN(minutes)
  ) {
    throw new NonRetriableError(`Invalid time value: ${time}`);
  }

  return hours * 60 + minutes;
};

const minutesToTime = (value: number) => {
  const hours = Math.floor(value / 60);
  const minutes = value % 60;
  return `${hours.toString().padStart(2, "0")}:${minutes
    .toString()
    .padStart(2, "0")}`;
};

const getDailySlots = (settings: GenSettings) => {
  const periods = Number(settings.periods || 5);
  const lessonDuration = Number(settings.lessonDuration || 45);
  const shortBreakDuration = Number(settings.shortBreakDuration ?? 10);
  const lunchBreakDuration = Number(settings.lunchBreakDuration ?? 30);
  const lunchAfterPeriod = Number(settings.lunchAfterPeriod || 4);
  const endMinute = timeToMinutes(settings.endTime);

  if (periods < 1 || lessonDuration < 1) {
    throw new NonRetriableError("Periods and lesson duration must be positive");
  }

  if (shortBreakDuration < 1 || lunchBreakDuration < 1) {
    throw new NonRetriableError(
      "A break is required between every academic period"
    );
  }

  let cursor = timeToMinutes(settings.startTime);
  const slots: TimeSlot[] = [];

  for (let index = 1; index <= periods; index += 1) {
    const lessonStart = cursor;
    const lessonEnd = lessonStart + lessonDuration;

    slots.push({
      type: "lesson",
      title: `Lesson ${index}`,
      lessonIndex: index,
      startTime: minutesToTime(lessonStart),
      endTime: minutesToTime(lessonEnd),
    });

    cursor = lessonEnd;
    if (index === periods) break;

    const isLunch = index === lunchAfterPeriod;
    const breakDuration = isLunch ? lunchBreakDuration : shortBreakDuration;

    if (breakDuration > 0) {
      slots.push({
        type: isLunch ? "lunch" : "break",
        title: isLunch ? "Lunch break" : "Break",
        startTime: minutesToTime(cursor),
        endTime: minutesToTime(cursor + breakDuration),
      });
      cursor += breakDuration;
    }
  }

  if (cursor > endMinute) {
    throw new NonRetriableError(
      "Timetable settings do not fit between start time and end time"
    );
  }

  return slots;
};

const overlaps = (
  firstStart: string,
  firstEnd: string,
  secondStart: string,
  secondEnd: string
) => {
  return (
    timeToMinutes(firstStart) < timeToMinutes(secondEnd) &&
    timeToMinutes(secondStart) < timeToMinutes(firstEnd)
  );
};

// Your new function:
export const generateTimeTable = inngest.createFunction(
  { id: "Generate-Timetable", triggers: [{ event: "generate/timetable" }] },
  async ({ event, step }) => {
    const { classId, academicYearId, settings } = event.data as {
      classId: string;
      academicYearId: string;
      settings: GenSettings;
    };
    const dailySlots = getDailySlots(settings);
    const lessonSlots = dailySlots.filter((slot) => slot.type === "lesson");

    const contextData = await step.run("fetch-class-context", async () => {
      // fetch class
      const classData = await Class.findById(classId);
      if (!classData) throw new NonRetriableError("Class not found");

      const classAssignments = await ClassAssignment.find({ classId })
        .populate("subjectId", "name code")
        .populate("teacherId", "name email teacherSubject");

      const subjectMap = new Map<string, SubjectPayload>();
      const teacherMap = new Map<string, TeacherPayload>();
      const allowedPairs: { subject: string; teacher: string }[] = [];

      (classAssignments as unknown as PopulatedClassAssignment[]).forEach((assignment) => {
        const subject = assignment.subjectId;
        const teacher = assignment.teacherId;

        if (!subject || !teacher) return;

        const subjectId = subject._id.toString();
        const teacherId = teacher._id.toString();

        subjectMap.set(subjectId, {
          id: subjectId,
          name: subject.name,
          code: subject.code,
        });

        const teacherPayload = teacherMap.get(teacherId) || {
          id: teacherId,
          name: teacher.name,
          subjects: [],
        };

        if (!teacherPayload.subjects.includes(subjectId)) {
          teacherPayload.subjects.push(subjectId);
        }

        teacherMap.set(teacherId, teacherPayload);
        allowedPairs.push({ subject: subjectId, teacher: teacherId });
      });

      const subjectsPayload = Array.from(subjectMap.values());
      const qualifiedTeachers = Array.from(teacherMap.values());

      if (subjectsPayload.length === 0 || qualifiedTeachers.length === 0)
        throw new NonRetriableError(
          "No teacher-subject assignments found for this class"
        );

      return {
        className: classData.name,
        subjects: subjectsPayload,
        teachers: qualifiedTeachers,
        allowedPairs,
        dailySlots,
        lessonSlots,
      };
    });

    // generate timetable logic would go here
    const aiSchedule = await step.run("generate-timetable-logic", async () => {
      const apiKey = process.env.GOOGLE_GENERATIVE_AI_API_KEY;
      if (!apiKey) {
        throw new NonRetriableError("GOOGLE_GENERATIVE_AI_API_KEY is missing");
      }

      const allTimetables = await Timetable.find({
        academicYear: academicYearId,
      }).populate("class", "name");

      const existingLessons: ExistingLesson[] = (
        allTimetables as unknown as ExistingTimetable[]
      ).flatMap((timetable) => {
        const timetableClassId =
          "_id" in Object(timetable.class)
            ? (timetable.class as { _id?: { toString: () => string } })._id?.toString() ||
              timetable.class?.toString()
            : timetable.class?.toString();

        if (timetableClassId === classId.toString()) return [];

        return timetable.schedule.flatMap((daySchedule) =>
          daySchedule.periods.flatMap((period) => {
            if (!period.teacher || !period.subject) return [];

            return {
              classId: timetableClassId || "",
              className:
                typeof timetable.class === "object" && "name" in timetable.class
                  ? timetable.class.name || "Class"
                  : "Class",
              day: daySchedule.day,
              teacher: period.teacher.toString(),
              subject: period.subject.toString(),
              startTime: period.startTime,
              endTime: period.endTime,
            };
          })
        );
      });

      const prompt = `
        You are a school scheduler. Generate a weekly timetable (Monday to Friday).

        CONTEXT:
        - Class: ${contextData.className}
        - Hours: ${settings.startTime} to ${settings.endTime}.
        - Teaching periods per day: ${settings.periods}.
        - Fixed day slots, including breaks: ${JSON.stringify(
          contextData.dailySlots
        )}
        - You must schedule lessons ONLY in these lesson slots: ${JSON.stringify(
          contextData.lessonSlots
        )}

        RESOURCES:
        - Subjects: ${JSON.stringify(contextData.subjects)}
        - Teachers: ${JSON.stringify(contextData.teachers)}
        - Allowed subject-teacher pairs: ${JSON.stringify(
          contextData.allowedPairs
        )}
        - Existing lessons for other classes that must not overlap by teacher: ${JSON.stringify(
          existingLessons
        )}

        STRICT RULES:
        1. Assign a Teacher and Subject to every lesson slot.
        2. Use ONLY the allowed subject-teacher pairs. Never invent teachers or subjects.
        3. Create exactly ${lessonSlots.length} lesson periods for each day.
        4. Use exactly the startTime/endTime values from the lesson slots. Do not create, move, or remove breaks.
        5. Avoid clashes with existing lessons: the same teacher cannot teach two classes at overlapping times on the same day.
        6. Output strict JSON only. Include lesson periods only. Schema:
           {
             "schedule": [
               {
                 "day": "Monday",
                 "periods": [
                   { "subject": "SUBJECT_ID", "teacher": "TEACHER_ID", "startTime": "HH:MM", "endTime": "HH:MM" }
                 ]
               }
             ]
           }
      `;

      const google = createGoogleGenerativeAI({
        apiKey,
      });

      // I will show you how to get one if these does not work for you
      const activeModel = google("gemini-3-flash-preview");

      const { text } = await generateText({
        prompt,
        model: activeModel,
      });

      const cleanJSON = text.replace(/```json/g, "").replace(/```/g, "").trim();
      const parsed = JSON.parse(cleanJSON) as GeneratedTimetable;
      const allowedPairSet = new Set(
        contextData.allowedPairs.map(
          (pair) => `${pair.subject}:${pair.teacher}`
        )
      );
      const lessonSlotSet = new Set(
        lessonSlots.map((slot) => `${slot.startTime}-${slot.endTime}`)
      );

      if (!Array.isArray(parsed.schedule)) {
        throw new NonRetriableError("Invalid timetable JSON shape");
      }

      const generatedByDay = new Map<string, GeneratedPeriod[]>();

      parsed.schedule.forEach((day) => {
        if (!Array.isArray(day.periods)) {
          throw new NonRetriableError("Invalid timetable JSON shape");
        }

        if (!DAYS.includes(day.day)) {
          throw new NonRetriableError(`Invalid timetable day: ${day.day}`);
        }

        if (day.periods.length !== lessonSlots.length) {
          throw new NonRetriableError(
            `Invalid lesson count for ${day.day}: expected ${lessonSlots.length}`
          );
        }

        day.periods.forEach((period) => {
          const pairKey = `${period.subject}:${period.teacher}`;
          const slotKey = `${period.startTime}-${period.endTime}`;

          if (!allowedPairSet.has(pairKey)) {
            throw new NonRetriableError(
              `Invalid subject-teacher pair generated: ${pairKey}`
            );
          }

          if (!lessonSlotSet.has(slotKey)) {
            throw new NonRetriableError(
              `Invalid lesson time generated: ${slotKey}`
            );
          }

          const conflict = existingLessons.find(
            (lesson) =>
              lesson.day === day.day &&
              lesson.teacher === period.teacher &&
              overlaps(
                lesson.startTime,
                lesson.endTime,
                period.startTime,
                period.endTime
              )
          );

          if (conflict) {
            throw new NonRetriableError(
              `Teacher conflict: ${period.teacher} is already assigned to ${conflict.className} on ${day.day} ${conflict.startTime}-${conflict.endTime}`
            );
          }
        });

        generatedByDay.set(day.day, day.periods);
      });

      return {
        schedule: DAYS.map((day) => {
          const generatedPeriods = generatedByDay.get(day) || [];

          return {
            day,
            periods: dailySlots.map((slot) => {
              if (slot.type !== "lesson") {
                return slot;
              }

              const lesson = generatedPeriods.find(
                (period) =>
                  period.startTime === slot.startTime &&
                  period.endTime === slot.endTime
              );

              if (!lesson) {
                throw new NonRetriableError(
                  `Missing lesson for ${day} ${slot.startTime}-${slot.endTime}`
                );
              }

              return {
                type: "lesson",
                title: slot.title,
                subject: lesson.subject,
                teacher: lesson.teacher,
                startTime: slot.startTime,
                endTime: slot.endTime,
              };
            }),
          };
        }),
      };
    });
    // now let save
    await step.run("save-timetable", async () => {
      await Timetable.findOneAndDelete({
        class: classId,
        academicYear: academicYearId,
      });
      await Timetable.create({
        class: classId,
        academicYear: academicYearId,
        schedule: aiSchedule.schedule,
      });

      return { success: true, classId };
    });
    return { message: "Timetable generated successfully" };
  }
);

// Your new function:
export const generateExam = inngest.createFunction(
  {
    id: "Generate-Exam",
    triggers: [{ event: "exam/generate" }],
  },
  async ({ event, step }) => {
    const { examId, topic, subjectName, difficulty, count } = event.data;

    // generate timetable logic would go here
    const aiExam = await step.run("generate-exam-logic", async () => {
      const apiKey = process.env.GOOGLE_GENERATIVE_AI_API_KEY;
      if (!apiKey) {
        throw new NonRetriableError("GOOGLE_GENERATIVE_AI_API_KEY is missing");
      }

      const prompt = `
        You are a strict teacher. Create a JSON array of ${count} multiple-choice questions for a high school exam.

        CONTEXT:
        - Subject: ${subjectName}
        - Topic: ${topic}
        - Difficulty: ${difficulty}

        STRICT JSON SCHEMA (Array of Objects):
        [
          {
            "questionText": "Question string",
            "type": "MCQ",
            "options": ["Option A", "Option B", "Option C", "Option D"],
            "correctAnswer": "The exact string of the correct option",
            "points": 1
          }
        ]

        RULES:
        1. Output ONLY raw JSON. No Markdown.
        2. Ensure correct answer matches one of the options exactly.
      `;

      const google = createGoogleGenerativeAI({
        apiKey,
      });

      // I will show you how to get one if these does not work for you
      const activeModel = google("gemini-3-flash-preview");

      const { text } = await generateText({
        prompt,
        model: activeModel,
      });

      // Sanitize JSON
      const cleanJson = text
        .replace(/```json/g, "")
        .replace(/```/g, "")
        .trim();
      return JSON.parse(cleanJson);
    });
    // now let save
    await step.run("save-exam", async () => {
      const exam = await Exam.findById(examId);

      if (!exam) {
        throw new NonRetriableError(`Exam ${examId} not found`);
      }

      // Update the exam with the new questions
      exam.questions = aiExam;
      exam.isActive = false; // Keep it inactive until teacher reviews it

      await exam.save();

      return { success: true, count: aiExam.length };
    });
    return { message: "Exam generated successfully" };
  }
);

// handle submission inside inngest
// Important because we don't want the student's submission to be have issues
// with server timeouts or other problems
export const handleExamSubmission = inngest.createFunction(
  {
    id: "Handle-Exam-Submission",
    triggers: [{ event: "exam/submit" }],
  },
  async ({ event, step }) => {
    const { examId, studentId, answers } = event.data;

    await step.run("process-exam-submission", async () => {
      // 1. Check if already submitted
      const existingSubmission = await Submission.findOne({
        exam: examId,
        student: studentId,
      });
      if (existingSubmission) {
        throw new NonRetriableError("Exam already submitted");
      }

      // 2. Fetch full exam (with answers)
      const exam = await Exam.findById(examId).select(
        "+questions.correctAnswer"
      );
      if (!exam) {
        throw new NonRetriableError(`Exam ${examId} not found`);
      }

      // 3. Calculate Score
      let score = 0;
      let totalPoints = 0;

      exam.questions.forEach((question) => {
        totalPoints += question.points;
        const studentAns = (answers as SubmittedAnswer[]).find(
          (answer) => answer.questionId === question._id.toString()
        );
        if (studentAns && studentAns.answer === question.correctAnswer) {
          score += question.points;
        }
      });

      // 4. Save Submission
      await Submission.create({
        exam: examId,
        student: studentId,
        answers,
        score,
      });
    });
    return { message: "Exam submitted successfully" };
  }
);
