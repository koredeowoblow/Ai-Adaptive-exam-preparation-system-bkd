export interface IClock {
  now(): Date;
}

export class SystemClock implements IClock {
  now(): Date {
    return new Date();
  }
}

export class SimulatedClock implements IClock {
  private currentDate: Date;

  constructor(startDate: Date = new Date()) {
    this.currentDate = new Date(startDate);
  }

  now(): Date {
    return new Date(this.currentDate);
  }

  advanceDays(days: number): void {
    this.currentDate = new Date(this.currentDate.getTime() + days * 24 * 60 * 60 * 1000);
  }

  advanceHours(hours: number): void {
    this.currentDate = new Date(this.currentDate.getTime() + hours * 60 * 60 * 1000);
  }

  advanceSeconds(seconds: number): void {
    this.currentDate = new Date(this.currentDate.getTime() + seconds * 1000);
  }

  setTime(date: Date): void {
    this.currentDate = new Date(date);
  }
}

export const systemClock = new SystemClock();

