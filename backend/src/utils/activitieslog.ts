import ActivitiesLog from "../models/activitieslog.ts";

type ActivityInput = {
  userId: string;
  action: string;
  details?: string;
};

export const logActivity = async ({
  userId,
  action,
  details,
}: ActivityInput) => {
  try {
    await ActivitiesLog.create({
      user: userId,
      action,
      details,
    });
  } catch (error) {
    console.error("Activity log write failed", {
      action,
      userId,
      error,
    });
  }
};
