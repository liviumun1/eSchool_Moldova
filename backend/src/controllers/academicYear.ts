import { type Request, type Response } from "express";
import AcademicYear from "../models/academidYear.ts";
import type { IAcademicYear } from "../models/academidYear.ts";
import { logActivity } from "../utils/activitieslog.ts";

type AcademicYearSearchQuery = {
  name?: { $regex: string; $options: "i" };
};

type AcademicYearUpdatePayload = Partial<IAcademicYear> & {
  timetableStructure?: IAcademicYear["timetableStructure"];
};

const DEFAULT_TIMETABLE_STRUCTURE = {
  startTime: "08:00",
  endTime: "14:00",
  periods: 5,
  lessonDuration: 45,
  shortBreakDuration: 10,
  lunchBreakDuration: 30,
  lunchAfterPeriod: 4,
};

const getDateOnly = (value: string | Date) => {
  const date = new Date(value);
  date.setHours(0, 0, 0, 0);
  return date;
};

const getAuthUser = (req: Request) => req.user!;

const buildDefaultCalendar = (fromYear: string | Date, toYear: string | Date) => {
  const from = getDateOnly(fromYear);
  const to = getDateOnly(toYear);
  const startYear = from.getFullYear();
  const nextYear = startYear + 1;
  const firstSemesterEnd = new Date(startYear, 11, 24);
  const winterBreakStart = new Date(startYear, 11, 25);
  const winterBreakEnd = new Date(nextYear, 0, 10);
  const secondSemesterStart = new Date(nextYear, 0, 11);

  return {
    terms: [
      {
        name: "Semester 1",
        startDate: from,
        endDate: firstSemesterEnd < to ? firstSemesterEnd : to,
      },
      {
        name: "Semester 2",
        startDate: secondSemesterStart > from ? secondSemesterStart : from,
        endDate: to,
      },
    ],
    holidays: [
      {
        name: "Winter vacation",
        startDate: winterBreakStart,
        endDate: winterBreakEnd,
        type: "vacation" as const,
      },
    ],
  };
};

// @desc    Create a new Academic Year
// @route   POST /api/academic-years
// @access  Private/Admin
export const createAcademicYear = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const {
      name,
      fromYear,
      toYear,
      isCurrent,
      timetableStructure,
      terms,
      holidays,
    } = req.body;
    const defaultCalendar = buildDefaultCalendar(fromYear, toYear);

    const existingYear = await AcademicYear.findOne({ fromYear, toYear });
    if (existingYear) {
      res.status(400).json({ message: "Academic Year already exists" });
      return;
    }
    if (isCurrent) {
      await AcademicYear.updateMany(
        { _id: { $ne: null } },
        { isCurrent: false }
      );
    }
    const academicYear = await AcademicYear.create({
      name,
      fromYear,
      toYear,
      isCurrent: isCurrent || false,
      timetableStructure: {
        ...DEFAULT_TIMETABLE_STRUCTURE,
        ...(timetableStructure || {}),
      },
      terms: Array.isArray(terms) && terms.length > 0 ? terms : defaultCalendar.terms,
      holidays:
        Array.isArray(holidays) && holidays.length > 0
          ? holidays
          : defaultCalendar.holidays,
    });
    await logActivity({
      userId: getAuthUser(req)._id,
      action: `Created academic year ${name}`,
    });
    res.status(201).json(academicYear);
  } catch (error) {
    res.status(500).json({ message: "Server Error", error });
  }
};

// @desc    Get all Academic Years (Paginated & Searchable)
// @route   GET /api/academic-years
// @access  Private/Admin
export const getAllAcademicYears = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const page = parseInt(req.query.page as string) || 1;
    const limit = parseInt(req.query.limit as string) || 10;
    const search = req.query.search as string;

    const query: AcademicYearSearchQuery = {};
    if (search) {
      query.name = { $regex: search, $options: "i" };
    }
    const [total, years] = await Promise.all([
      AcademicYear.countDocuments(query),
      AcademicYear.find(query)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit),
    ]);

    res.json({
      years,
      pagination: {
        total,
        page,
        pages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    res.status(500).json({ message: "Server Error", error });
  }
};

// @desc    Get the current active Academic Year
// @route   GET /api/academic-years/current
// @access  Public or Protected
export const getCurrentAcademicYear = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const currentYear = await AcademicYear.findOne({ isCurrent: true });
    if (!currentYear) {
      res.status(404).json({ message: "No current academic year found" });
      return;
    } else {
      res.status(200).json(currentYear);
    }
  } catch (error) {
    res.status(500).json({ message: "Server Error", error });
  }
};

// @desc    Update Academic Year
// @route   PUT /api/academic-years/:id
// @access  Private/Admin
export const updateAcademicYear = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const { isCurrent, timetableStructure, fromYear, toYear, terms, holidays } =
      req.body;
    if (isCurrent) {
        await AcademicYear.updateMany({}, { isCurrent: false });
    }
    const updatePayload: AcademicYearUpdatePayload = {
      ...req.body,
      ...(timetableStructure
        ? {
            timetableStructure: {
              ...DEFAULT_TIMETABLE_STRUCTURE,
              ...timetableStructure,
            },
          }
        : {}),
    };

    if ((fromYear || toYear) && !terms && !holidays) {
      const current = await AcademicYear.findById(req.params.id);
      const calendar = buildDefaultCalendar(
        fromYear || current?.fromYear || new Date(),
        toYear || current?.toYear || new Date()
      );
      updatePayload.terms = calendar.terms;
      updatePayload.holidays = calendar.holidays;
    }

    const updatedYear = await AcademicYear.findByIdAndUpdate(
      req.params.id,
      updatePayload,
      { returnDocument: "after", runValidators: true }
    );
    if (!updatedYear) {
      res.status(404).json({ message: "Academic Year not found" });
    }
    await logActivity({
      userId: getAuthUser(req)._id,
      action: `Updated academic year ${updatedYear?.name}`,
    });
    res.status(200).json(updatedYear);
  } catch (error) {
    res.status(500).json({ message: "Server Error", error });
  }
};

// @desc    Delete Academic Year
// @route   DELETE /api/academic-years/:id
// @access  Private/Admin

export const deleteAcademicYear = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const year = await AcademicYear.findById(req.params.id);
    if (!year) {
      res.status(404).json({ message: "Academic Year not found" });
      return;
    }
    if (year.isCurrent) {
      res
        .status(400)
        .json({ message: "Cannot delete the current academic year" });
      return;
    }
    await year.deleteOne();

    await logActivity({
      userId: getAuthUser(req)._id,
      action: `Deleted academic year ${year.name}`,
    });
    res.status(200).json({ message: "Academic Year deleted successfully" });
  } catch (error) {
    res.status(500).json({ message: "Server Error", error });
  }
};
