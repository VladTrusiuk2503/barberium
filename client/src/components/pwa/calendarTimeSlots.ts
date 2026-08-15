const SLOT_STEP_MINUTES = 30;

export const getSlotStepMinutes = () => SLOT_STEP_MINUTES;

export const getPixelPerMinute = () => 40 / SLOT_STEP_MINUTES;

export const timeToMinutes = (time: string): number => {
  const [hours, minutes] = time.split(':').map(Number);
  return hours * 60 + minutes;
};

export const getTimeSlots = (
  daySchedule?: { isWorking: boolean; slots?: { startTime: string; endTime: string }[] }
): number[] => {
  if (!daySchedule?.isWorking || !daySchedule.slots?.length) {
    return [];
  }

  const slots: number[] = [];
  daySchedule.slots.forEach((slot) => {
    const startMinutes = timeToMinutes(slot.startTime);
    const endMinutes = timeToMinutes(slot.endTime);
    for (let time = startMinutes; time < endMinutes; time += SLOT_STEP_MINUTES) {
      slots.push(time);
    }
  });

  return slots.sort((a, b) => a - b);
};

export const formatTimeLabel = (time: number): string => {
  const hours = Math.floor(time / 60);
  const minutes = time % 60;
  const period = hours >= 12 ? 'PM' : 'AM';
  const hours12 = hours % 12 || 12;

  if (minutes === 0) return `${hours12}:00 ${period}`;
  if (minutes === 30) return `${hours12}:30 ${period}`;
  return '';
};

export const isHourSlot = (time: number) => time % 60 === 0;
export const isHalfHourSlot = (time: number) => time % 60 === 30;
